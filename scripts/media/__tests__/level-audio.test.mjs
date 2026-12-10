/**
 * level_audio.py: every MP3 must land in -18 +/- 0.5 LUFS, measured on the ENCODED file.
 * Synthetic tones through the real ffmpeg chain, upload retry with stubs, no Drive, no network.
 * Needs python and ffmpeg on PATH (a missing tool fails the test, it is not skipped).
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const HARNESS = join(here, 'level_audio_harness.py');
const SCRIPT = join(here, '..', 'level_audio.py');
const WORKFLOW = join(here, '..', '..', '..', '.github', 'workflows', 'level-audio.yml');

function pickPython() {
  // On Windows `python3` is a Microsoft Store stub, so use `python` there.
  const names = process.platform === 'win32' ? ['python'] : ['python3', 'python'];
  for (const cmd of names) {
    const r = spawnSync(cmd, ['--version'], { encoding: 'utf-8', timeout: 10_000 });
    if (r.status === 0) return cmd;
  }
  throw new Error('python (python3 or python) is required on PATH for level-audio tests');
}

let PY;
function harness(sub) {
  const r = spawnSync(PY, [HARNESS, sub], { encoding: 'utf-8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`harness ${sub} failed: ${r.stderr || r.stdout}`);
  const lines = r.stdout.trim().split(/\r?\n/);
  return JSON.parse(lines[lines.length - 1]); // retry log lines come first, JSON is last
}

beforeAll(() => {
  PY = pickPython();
  const ff = spawnSync('ffmpeg', ['-version'], { encoding: 'utf-8' });
  if (ff.status !== 0) throw new Error('ffmpeg is required on PATH for level-audio tests');
});

const inRange = (v) => v >= -18.5 && v <= -17.5;

describe('level_audio.py chain and standard', () => {
  const src = readFileSync(SCRIPT, 'utf-8');

  it('keeps the fixed chain order and limiter settings, with a per-file gain in dB', () => {
    expect(src).toContain("pan=mono|c0=c0+c1,volume={gain_db:.2f}dB,aresample=44100,{LIMITER}");
    expect(src).toContain("alimiter=level_in=1:level_out=1:limit=0.891:attack=5:release=50:asc=1");
    expect(src).not.toMatch(/volume=1\.0/);
  });
  it('encodes 64 kbps mono 44.1 kHz and never uses loudnorm', () => {
    expect(src).toContain("'-b:a', '64k', '-ar', '44100', '-ac', '1'");
    expect(src).not.toMatch(/loudnorm/);
  });
  it('target is -18 +/- 0.5 and at most 4 passes', () => {
    expect(src).toContain('TARGET_LUFS = -18.0');
    expect(src).toContain('TOLERANCE = 0.5');
    expect(src).toContain('MAX_PASSES = 4');
  });
  it('holds no folder id, e-mail address or secret', () => {
    const files = [src, readFileSync(HARNESS, 'utf-8'), readFileSync(WORKFLOW, 'utf-8')];
    for (const text of files) {
      expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/); // e-mail
      expect(text).not.toMatch(/\b1[A-Za-z0-9_-]{32}\b/); // Drive folder id shape
      expect(text).not.toMatch(/BEGIN (RSA )?PRIVATE KEY/);
    }
  });
});

describe('level_audio.py loudness on synthetic tones', () => {
  let levels;
  beforeAll(() => {
    levels = harness('levels');
  }, 240_000);

  for (const name of ['very_quiet', 'normal', 'very_loud']) {
    it(`${name}: final LUFS inside -18 +/- 0.5, mono 64 kbps MP3`, () => {
      const r = levels[name];
      expect(r.ok, JSON.stringify(r)).toBe(true);
      expect(inRange(r.final_lufs)).toBe(true);
      expect(r.passes).toBeGreaterThanOrEqual(1);
      expect(r.passes).toBeLessThanOrEqual(4);
      expect(r.out_stream).toMatchObject({ codec_name: 'mp3', channels: 1, sample_rate: '44100', bit_rate: '64000' });
    }, 60_000);
  }

  it('source levels really differ (quiet < normal < loud)', () => {
    expect(levels.very_quiet.src_lufs).toBeLessThan(levels.normal.src_lufs);
    expect(levels.normal.src_lufs).toBeLessThan(levels.very_loud.src_lufs);
  });

  it('first gain is -18 minus the source loudness', () => {
    for (const name of ['very_quiet', 'normal', 'very_loud']) {
      const r = levels[name];
      expect(r.first_gain).toBeCloseTo(-18 - r.src_lufs, 5);
    }
  });

  it('dynamic files: result is either inside the range or a reported FAIL, never silently wrong', () => {
    for (const name of ['very_dynamic', 'extreme_dynamic', 'extreme_dynamic_quiet']) {
      const r = levels[name];
      expect(r.passes).toBeLessThanOrEqual(4);
      if (r.ok) expect(inRange(r.final_lufs)).toBe(true);
      else expect(r.reason).not.toBe('');
    }
  });
});

describe('level_audio.py FAIL path', () => {
  it('stops after 4 passes, adjusts the gain by the difference each time, and reports FAIL', () => {
    const r = harness('fail');
    expect(r.result.ok).toBe(false);
    expect(r.result.passes).toBe(4);
    expect(r.gains).toEqual([12, 19, 26, 33]); // -18 - (-30) = 12, then +7 each pass (-18 - (-25))
    expect(r.line).toBe('FAIL | n.mp3 | source -30.0 LUFS | gain +33.00 dB | passes 4 | final -25.0 LUFS');
  });
  it('a silent source is a FAIL with no encode', () => {
    const r = harness('fail');
    expect(r.silent.ok).toBe(false);
    expect(r.silent.passes).toBe(0);
  });
});

describe('level_audio.py upload retry', () => {
  let r;
  beforeAll(() => {
    r = harness('retry');
  }, 60_000);

  it('retries a stub that fails twice (BrokenPipe, then 503) and then succeeds', () => {
    expect(r.fail_twice).toMatchObject({ ok: true, create_calls: 3, retries: 2, sleeps: [2, 4], files_created: 1 });
    expect(r.with_retry_stub).toEqual({ result: 'done', calls: 3, sleeps: [2, 4] });
    expect(r.reset_then_ok).toMatchObject({ ok: true, retries: 1 });
  });
  it('gives up after 5 attempts with backoff 2, 4, 8, 16 and uploads nothing', () => {
    expect(r.exhausted).toMatchObject({ ok: false, error: 'BrokenPipeError', create_calls: 5, sleeps: [2, 4, 8, 16], files_created: 0 });
  });
  it('does not retry a 403', () => {
    expect(r.not_retryable).toMatchObject({ ok: false, create_calls: 1, sleeps: [] });
  });
  it('a retry never makes a second copy when the server already finished the first', () => {
    expect(r.committed_but_lost).toMatchObject({ ok: true, files_created: 0, create_calls: 1 });
  });
  it('retries BrokenPipe, connection reset and 5xx only', () => {
    expect(r.retryable).toEqual({
      BrokenPipeError: true, ConnectionResetError: true, '500': true, '503': true,
      '403': false, '404': false, ValueError: false,
    });
  });
  it('skip-by-name counts only finished .mp3 files', () => {
    expect(r.finished_names).toEqual(['full.mp3']);
  });
});

describe('level_audio.py main flow (Drive stubbed)', () => {
  let r;
  beforeAll(() => {
    r = harness('main');
  }, 60_000);

  it('uploads only OK files, skips finished names, counts totals, exits non-zero on FAIL', () => {
    expect(r.mixed.uploaded).toEqual(['a.mp3', 'e.mp3']);
    expect(r.mixed.code).toBe(1);
    expect(r.mixed.out.at(-1)).toBe('Totals: 4 processed, 2 OK, 2 FAIL, 2 skipped, 4 upload retries');
    expect(r.mixed.out).toContain('SKIP c.mp3');
    expect(r.mixed.out.some((l) => l.startsWith('FAIL: b.mp3 not uploaded') && l.includes('final -12.0 LUFS') && l.includes('gain used +1.00 dB'))).toBe(true);
  });
  it('exits 0 when every file is OK', () => {
    expect(r.clean.code).toBe(0);
    expect(r.clean.out.at(-1)).toBe('Totals: 1 processed, 1 OK, 0 FAIL, 0 skipped, 0 upload retries');
  });
  it('stops the run on a non-transient upload error', () => {
    expect(r.stop.code).toBe(1);
    expect(r.stop.uploaded).toEqual([]);
    expect(r.stop.out).toContain('Stopping: the upload error is not a transient one.');
  });
});
