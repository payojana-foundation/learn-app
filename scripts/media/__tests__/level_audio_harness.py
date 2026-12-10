#!/usr/bin/env python3
"""Test harness for scripts/media/level_audio.py (driven by level-audio.test.mjs).

No Drive, no network, no secrets. Prints one JSON object per subcommand.

  python level_audio_harness.py levels   synthetic tones through the real ffmpeg chain
  python level_audio_harness.py retry    upload retry logic with stubs
"""
import json
import os
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import level_audio as la  # noqa: E402

LIMIT_DB = 20 * __import__('math').log10(0.891)  # alimiter ceiling, about -1.0 dBFS


def make_tone(path, expr, seconds=20):
    """Stereo 44.1 kHz MP3 from a lavfi source expression."""
    cmd = ['ffmpeg', '-hide_banner', '-nostats', '-y', '-f', 'lavfi',
           '-i', expr.format(d=seconds), '-ac', '2', '-ar', '44100',
           '-b:a', '128k', path]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr[-400:])


CASES = {
    # lavfi sine has peak 0.125 (-18 dBFS), then a linear factor; stereo, identical channels
    'very_quiet': 'sine=frequency=440:duration={d}:sample_rate=44100,volume=0.02',
    'normal': 'sine=frequency=440:duration={d}:sample_rate=44100,volume=0.4',
    'very_loud': 'sine=frequency=440:duration={d}:sample_rate=44100,volume=7.9',
    # exploratory, not asserted: 50 ms bursts near full scale every 2 s over a bed 34 dB lower
    'very_dynamic': ("sine=frequency=440:duration={d}:sample_rate=44100,"
                     "volume='if(lt(mod(t,2),0.05),7.9,0.16)':eval=frame"),
    # exploratory, not asserted: 5 ms bursts every 3 s over a bed 58 dB lower (peak-to-loudness above 17 dB)
    'extreme_dynamic': ("sine=frequency=440:duration={d}:sample_rate=44100,"
                        "volume='if(lt(mod(t,3),0.005),7.9,0.01)':eval=frame"),
    # exploratory, not asserted: 0.2 ms clicks at 0.9 over a sine bed at 0.003 (-50 dBFS), so the
    # gain needed for -18 LUFS pushes the clicks far past the limiter ceiling
    'extreme_dynamic_quiet': ("aevalsrc='if(lt(mod(t,3),0.0002),0.9,0.003*sin(2*PI*440*t))'"
                              ":s=44100:d={d}"),
}


def run_levels():
    out = {}
    with tempfile.TemporaryDirectory() as tmp:
        for name, expr in CASES.items():
            src = os.path.join(tmp, f'{name}.mp3')
            dst = os.path.join(tmp, f'{name}-out.mp3')
            make_tone(src, expr)
            res = la.level_file(src, dst)
            first = res['first_gain']
            projected = None
            if res['src_peak'] is not None and first is not None:
                # peak after the first gain, before the limiter; the mono sum adds up to +6 dB
                projected = res['src_peak'] + first
            res['limiter_ceiling_db'] = round(LIMIT_DB, 2)
            res['pre_limiter_peak_pass1_db'] = None if projected is None else round(projected, 2)
            res['headroom_pass1_db'] = None if projected is None else round(LIMIT_DB - projected, 2)
            probe = subprocess.run(
                ['ffprobe', '-v', 'error', '-show_entries',
                 'stream=codec_name,channels,sample_rate,bit_rate',
                 '-of', 'json', dst], capture_output=True, text=True)
            res['out_stream'] = json.loads(probe.stdout)['streams'][0] if res['passes'] else None
            out[name] = res
    return out


class Boom(Exception):
    def __init__(self, status):
        super().__init__(f'http {status}')
        self.resp = type('R', (), {'status': status})()


class FakeRequest:
    def __init__(self, service, failures):
        self.service = service
        self.failures = failures

    def next_chunk(self):
        if self.failures:
            raise self.failures.pop(0)
        self.service.created += 1
        return None, {'id': 'x', 'size': str(self.service.size), 'md5Checksum': self.service.md5}


class FakeFiles:
    def __init__(self, service):
        self.service = service

    def create(self, **kw):
        s = self.service
        s.create_calls += 1
        return FakeRequest(s, s.failure_script.pop(0) if s.failure_script else [])

    def list(self, **kw):
        s = self.service
        s.list_calls += 1
        files = [{'id': 'y', 'size': str(s.size), 'md5Checksum': s.md5}] if s.committed_but_lost else []
        return type('E', (), {'execute': lambda self_, files=files: {'files': files}})()


class FakeService:
    """Drive stub. failure_script: per create() call, the list of exceptions next_chunk raises."""

    def __init__(self, path, failure_script, committed_but_lost=False):
        self.size = os.path.getsize(path)
        self.md5 = la.md5_of(path)
        self.failure_script = failure_script
        self.committed_but_lost = committed_but_lost
        self.created = 0
        self.create_calls = 0
        self.list_calls = 0

    def files(self):
        return FakeFiles(self)


def run_retry():
    out = {}
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, 'a.mp3')
        with open(path, 'wb') as fh:
            fh.write(b'0123456789' * 100)

        def attempt(script, **kw):
            sleeps = []
            svc = FakeService(path, script, **kw)
            stats = {}
            err = None
            res = None
            try:
                res = la.upload_file(svc, path, 'a.mp3', 'FOLDER', media_factory=lambda p: None,
                                     sleep=sleeps.append, stats=stats)
            except Exception as exc:  # noqa: BLE001
                err = type(exc).__name__
            return {'ok': res is not None, 'error': err, 'sleeps': sleeps,
                    'create_calls': svc.create_calls, 'list_calls': svc.list_calls,
                    'files_created': svc.created, 'retries': stats.get('upload_retries', 0)}

        # fails twice (broken pipe, then 503) then works
        out['fail_twice'] = attempt([[BrokenPipeError()], [Boom(503)], []])
        out['reset_then_ok'] = attempt([[ConnectionResetError()], []])
        # all five attempts fail
        out['exhausted'] = attempt([[BrokenPipeError()] for _ in range(5)])
        # 403 is not transient: one attempt
        out['not_retryable'] = attempt([[Boom(403)]])
        # server finished the file but the answer was lost: the retry must not create a second copy
        out['committed_but_lost'] = attempt([[ConnectionResetError()]], committed_but_lost=True)

        # generic with_retry stub: fails twice, third call succeeds
        calls = []

        def flaky(i):
            calls.append(i)
            if len(calls) <= 2:
                raise BrokenPipeError()
            return 'done'
        sleeps = []
        out['with_retry_stub'] = {'result': la.with_retry(flaky, sleep=sleeps.append),
                                  'calls': len(calls), 'sleeps': sleeps}

    # skip-by-name only for finished files
    out['finished_names'] = sorted(la.finished_names([
        {'name': 'full.mp3', 'size': '100'},
        {'name': 'empty.mp3', 'size': '0'},
        {'name': 'nosize.mp3'},
        {'name': 'note.txt', 'size': '9'},
    ]))
    out['retryable'] = {
        'BrokenPipeError': la.is_retryable(BrokenPipeError()),
        'ConnectionResetError': la.is_retryable(ConnectionResetError()),
        '500': la.is_retryable(Boom(500)), '503': la.is_retryable(Boom(503)),
        '403': la.is_retryable(Boom(403)), '404': la.is_retryable(Boom(404)),
        'ValueError': la.is_retryable(ValueError()),
    }
    return out


def run_fail():
    """Never converges: FAIL after 4 passes, gain adjusted each pass, nothing in range."""
    encodes = []

    def fake_encode(src, dst, gain):
        encodes.append(round(gain, 2))

    def fake_measure(path):
        return (-30.0, -20.0) if path == 'src' else (-25.0, -10.0)

    res = la.level_file('src', 'dst', encode_fn=fake_encode, measure_fn=fake_measure)
    # silent source: not measurable, no encode at all
    silent = la.level_file('src', 'dst', encode_fn=fake_encode, measure_fn=lambda p: (-70.0, -90.0))
    return {'result': res, 'gains': encodes, 'silent': silent,
            'line': la.report_line('n.mp3', res)}


def run_main():
    """main() with Drive stubbed: uploads only OK files, counts, exit code."""
    import io
    import types
    from contextlib import redirect_stdout

    for mod in ('google', 'google.auth', 'googleapiclient', 'googleapiclient.discovery'):
        sys.modules[mod] = types.ModuleType(mod)
    sys.modules['google'].auth = sys.modules['google.auth']
    sys.modules['google.auth'].default = lambda scopes=None: (object(), None)
    sys.modules['googleapiclient'].discovery = sys.modules['googleapiclient.discovery']
    sys.modules['googleapiclient.discovery'].build = lambda *a, **k: object()

    def scenario(files, done, results, upload_errors):
        uploaded = []

        def fake_list(service, query, fields='id, name'):
            return done if "name contains '.mp3'" in query else files

        def fake_level(src, dst):
            return results[fake_level.current]

        def fake_upload(service, path, name, folder, stats=None, **kw):
            if name in upload_errors:
                stats['upload_retries'] = stats.get('upload_retries', 0) + 4
                raise upload_errors[name]
            uploaded.append(name)

        orig = (la.list_files, la.download, la.level_file, la.upload_file)
        la.list_files = fake_list
        la.download = lambda service, fid, dest: setattr(fake_level, 'current', fid)
        la.level_file = fake_level
        la.upload_file = fake_upload
        buf = io.StringIO()
        try:
            with redirect_stdout(buf):
                code = la.main(['x', 'SRC_DUMMY', 'OUT_DUMMY'])
        finally:
            la.list_files, la.download, la.level_file, la.upload_file = orig
        return {'code': code, 'uploaded': uploaded, 'out': buf.getvalue().splitlines()}

    def ok(g=1.0):
        return {'ok': True, 'reason': '', 'src_lufs': -30.0, 'src_peak': -20.0, 'gain': g,
                'first_gain': g, 'passes': 1, 'final_lufs': -18.0, 'final_peak': -10.0}

    bad = dict(ok(), ok=False, final_lufs=-12.0, passes=4, reason='outside after 4 passes')
    files = [{'id': n, 'name': n} for n in ('a.mp3', 'b.mp3', 'c.mp3', 'd.mp3', 'e.mp3', 'e.mp3')]
    done = [{'name': 'c.mp3', 'size': '10'}, {'name': 'zero.mp3', 'size': '0'}]
    results = {'a.mp3': ok(), 'b.mp3': bad, 'd.mp3': ok(), 'e.mp3': ok()}
    mixed = scenario(files, done, results, {'d.mp3': BrokenPipeError()})
    clean = scenario([{'id': 'a.mp3', 'name': 'a.mp3'}], [], {'a.mp3': ok()}, {})
    # non-transient upload error stops the run
    stop = scenario(files, [], results, {'a.mp3': Boom(403)})
    return {'mixed': mixed, 'clean': clean, 'stop': stop}


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'levels':
        print(json.dumps(run_levels()))
    elif cmd == 'retry':
        print(json.dumps(run_retry()))
    elif cmd == 'fail':
        print(json.dumps(run_fail()))
    elif cmd == 'main':
        print(json.dumps(run_main()))
    else:
        print('usage: levels | retry', file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
