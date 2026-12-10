#!/usr/bin/env python3
"""Level MP3s from a Drive folder (B3 chain) and upload them to another folder.

Standard (fixed): mono pan -> volume -> aresample 44100 -> alimiter -> MP3 64 kbps CBR.
Target: -18 +/- 0.5 LUFS measured on the ENCODED MP3.

Per file:
  1. measure the source integrated loudness (ffmpeg ebur128);
  2. first gain = TARGET - source loudness (applied in the `volume` stage);
  3. encode the full chain, measure the encoded MP3;
  4. outside the range -> gain += TARGET - measured, encode again (max 4 passes);
  5. upload ONLY a file inside the range; otherwise log FAIL and do not upload.

Usage: python level_audio.py SOURCE_FOLDER_ID OUTPUT_FOLDER_ID
"""
import hashlib
import io
import os
import re
import subprocess
import sys
import tempfile
import time

SCOPES = ['https://www.googleapis.com/auth/drive']

TARGET_LUFS = -18.0
TOLERANCE = 0.5
LUFS_MIN = TARGET_LUFS - TOLERANCE  # -18.5
LUFS_MAX = TARGET_LUFS + TOLERANCE  # -17.5
MAX_PASSES = 4
SILENCE_FLOOR = -70.0  # ebur128 reports -70 LUFS for digital silence

UPLOAD_ATTEMPTS = 5
UPLOAD_BASE_DELAY = 2.0  # seconds; doubles each retry (2, 4, 8, 16)
UPLOAD_CHUNK = 8 * 1024 * 1024

# The chain after the volume stage. Do not change these settings.
LIMITER = 'alimiter=level_in=1:level_out=1:limit=0.891:attack=5:release=50:asc=1'

SUMMARY_I_RE = re.compile(r'^\s*I:\s*(-?\d+(?:\.\d+)?)\s*LUFS', re.MULTILINE)
SUMMARY_PEAK_RE = re.compile(r'^\s*Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS', re.MULTILINE)


def esc(value):
    return value.replace('\\', '\\\\').replace("'", "\\'")


def in_range(lufs):
    return lufs is not None and LUFS_MIN <= lufs <= LUFS_MAX


def filter_chain(gain_db):
    """pan -> volume (per-file gain in dB) -> aresample -> alimiter."""
    return (
        f'pan=mono|c0=c0+c1,volume={gain_db:.2f}dB,aresample=44100,{LIMITER}'
    )


# ---------------------------------------------------------------- measuring

def parse_ebur128(text):
    """Return (integrated LUFS, true peak dBFS) from an ebur128 log, else None values.

    Only the final "Summary:" block is read, so running frame lines are ignored.
    A value that is not a number (for example "-inf") gives None.
    """
    marker = text.rfind('Summary:')
    if marker < 0:
        return None, None
    summary = text[marker:]
    m_i = SUMMARY_I_RE.search(summary)
    m_p = SUMMARY_PEAK_RE.search(summary)
    lufs = float(m_i.group(1)) if m_i else None
    peak = float(m_p.group(1)) if m_p else None
    return lufs, peak


def measure(path):
    """Integrated loudness (LUFS) and true peak (dBFS) of an audio file."""
    proc = subprocess.run(
        ['ffmpeg', '-hide_banner', '-nostats', '-i', path,
         '-af', 'ebur128=peak=true', '-f', 'null', '-'],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        encoding='utf-8', errors='replace',
    )
    return parse_ebur128(proc.stdout)


def encode(src, dst, gain_db):
    """Run the full chain and write the 64 kbps CBR mono MP3."""
    cmd = [
        'ffmpeg', '-hide_banner', '-nostats', '-y', '-i', src,
        '-af', filter_chain(gain_db),
        '-b:a', '64k', '-ar', '44100', '-ac', '1',
        dst,
    ]
    proc = subprocess.run(
        cmd, capture_output=True, text=True, encoding='utf-8', errors='replace',
    )
    if proc.returncode != 0:
        raise RuntimeError('ffmpeg failed: ' + proc.stderr[-500:])


def level_file(src, dst, *, encode_fn=encode, measure_fn=measure):
    """Level one file into dst. Returns a result dict; never raises on loudness.

    keys: ok, reason, src_lufs, src_peak, gain, passes, final_lufs, final_peak,
          first_gain
    """
    res = {
        'ok': False, 'reason': '', 'src_lufs': None, 'src_peak': None,
        'gain': None, 'first_gain': None, 'passes': 0,
        'final_lufs': None, 'final_peak': None,
    }
    src_lufs, src_peak = measure_fn(src)
    res['src_lufs'], res['src_peak'] = src_lufs, src_peak
    if src_lufs is None or src_lufs <= SILENCE_FLOOR:
        res['reason'] = 'source loudness not measurable (silent or unreadable)'
        return res

    gain = TARGET_LUFS - src_lufs
    res['first_gain'] = gain
    for n in range(1, MAX_PASSES + 1):
        encode_fn(src, dst, gain)
        res['passes'] = n
        res['gain'] = gain
        final, peak = measure_fn(dst)
        res['final_lufs'], res['final_peak'] = final, peak
        if final is None or final <= SILENCE_FLOOR:
            res['reason'] = 'encoded loudness not measurable'
            return res
        if in_range(final):
            res['ok'] = True
            return res
        gain += TARGET_LUFS - final
    res['reason'] = f'outside {LUFS_MIN} to {LUFS_MAX} LUFS after {MAX_PASSES} passes'
    return res


def fmt_lufs(value):
    return 'n/a' if value is None else f'{value:.1f}'


def fmt_gain(value):
    return 'n/a' if value is None else f'{value:+.2f} dB'


def report_line(name, res, status=None):
    status = status or ('OK' if res['ok'] else 'FAIL')
    return (
        f"{status} | {name} | source {fmt_lufs(res['src_lufs'])} LUFS | "
        f"gain {fmt_gain(res['gain'])} | passes {res['passes']} | "
        f"final {fmt_lufs(res['final_lufs'])} LUFS"
    )


# ------------------------------------------------------------------- upload

def is_retryable(exc):
    """BrokenPipe, connection reset (all ConnectionError) and HTTP 5xx."""
    if isinstance(exc, ConnectionError):
        return True
    status = getattr(getattr(exc, 'resp', None), 'status', None)
    try:
        return status is not None and int(status) >= 500
    except (TypeError, ValueError):
        return False


def with_retry(fn, *, attempts=UPLOAD_ATTEMPTS, base_delay=UPLOAD_BASE_DELAY,
               sleep=time.sleep, on_retry=None):
    """Call fn(attempt_index) up to `attempts` times with exponential backoff."""
    for i in range(attempts):
        try:
            return fn(i)
        except Exception as exc:  # noqa: BLE001 - decided by is_retryable
            if i == attempts - 1 or not is_retryable(exc):
                raise
            delay = base_delay * (2 ** i)
            if on_retry:
                on_retry(i + 1, exc, delay)
            sleep(delay)


class UploadVerifyError(Exception):
    """The file Drive reports does not match the local file. Not retried."""


def md5_of(path):
    h = hashlib.md5()
    with open(path, 'rb') as fh:
        for block in iter(lambda: fh.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def find_complete(service, folder_id, name, size, md5):
    """An existing file in the folder with this name AND the same size and md5.

    Used before a retry: the server may have finished the previous attempt even
    though the connection broke. Same content found -> no second copy is made.
    """
    resp = service.files().list(
        q=f"'{esc(folder_id)}' in parents and trashed=false and name='{esc(name)}'",
        fields='files(id, size, md5Checksum)',
        supportsAllDrives=True,
        includeItemsFromAllDrives=True,
    ).execute()
    for f in resp.get('files', []):
        if int(f.get('size') or -1) == size and f.get('md5Checksum') in (None, md5):
            return f
    return None


def make_media(path):
    from googleapiclient.http import MediaFileUpload
    return MediaFileUpload(
        path, mimetype='audio/mpeg', resumable=True, chunksize=UPLOAD_CHUNK,
    )


def upload_file(service, path, name, folder_id, *, media_factory=make_media,
                sleep=time.sleep, stats=None, attempts=UPLOAD_ATTEMPTS,
                base_delay=UPLOAD_BASE_DELAY):
    """Resumable upload with retry. Returns the Drive file dict, verified.

    A file counts as uploaded only when Drive reports the same size (and md5)
    as the local file. A resumable session creates no file until it completes,
    so a failed attempt leaves nothing behind that skip-by-name could mistake
    for a finished upload.
    """
    stats = stats if stats is not None else {}
    size = os.path.getsize(path)
    md5 = md5_of(path)

    def on_retry(n, exc, delay):
        stats['upload_retries'] = stats.get('upload_retries', 0) + 1
        print(f'RETRY upload {n}/{attempts - 1} after {type(exc).__name__}; '
              f'wait {delay:g}s | {name}')

    def attempt(i):
        if i > 0:
            existing = find_complete(service, folder_id, name, size, md5)
            if existing:
                return existing
        request = service.files().create(
            body={'name': name, 'parents': [folder_id]},
            media_body=media_factory(path),
            fields='id, size, md5Checksum',
            supportsAllDrives=True,
        )
        resp = None
        while resp is None:
            _, resp = request.next_chunk()
        return resp

    done = with_retry(attempt, attempts=attempts, base_delay=base_delay,
                      sleep=sleep, on_retry=on_retry)
    if int(done.get('size') or -1) != size:
        raise UploadVerifyError(
            f"size mismatch: Drive {done.get('size')} vs local {size}")
    if done.get('md5Checksum') not in (None, md5):
        raise UploadVerifyError('md5 mismatch between Drive and local file')
    return done


# -------------------------------------------------------------------- Drive

def list_files(service, query, fields='id, name'):
    files = []
    token = None
    while True:
        resp = service.files().list(
            q=query,
            fields=f'nextPageToken, files({fields})',
            pageSize=1000,
            pageToken=token,
            orderBy='name',
            supportsAllDrives=True,
            includeItemsFromAllDrives=True,
        ).execute()
        files.extend(resp.get('files', []))
        token = resp.get('nextPageToken')
        if not token:
            return files


def finished_names(files):
    """Names that count as fully uploaded: an .mp3 with a size above zero."""
    return {
        f['name'] for f in files
        if f['name'].lower().endswith('.mp3') and int(f.get('size') or 0) > 0
    }


def download(service, file_id, dest):
    from googleapiclient.http import MediaIoBaseDownload
    request = service.files().get_media(fileId=file_id, supportsAllDrives=True)
    with io.FileIO(dest, 'wb') as fh:
        downloader = MediaIoBaseDownload(fh, request)
        done = False
        while not done:
            _, done = downloader.next_chunk()


def main(argv):
    if len(argv) != 3:
        print('Usage: python level_audio.py SOURCE_FOLDER_ID OUTPUT_FOLDER_ID')
        return 2
    source_id, output_id = argv[1], argv[2]

    import google.auth
    from googleapiclient.discovery import build

    creds, _ = google.auth.default(scopes=SCOPES)
    service = build('drive', 'v3', credentials=creds, cache_discovery=False)

    done_files = list_files(
        service,
        f"'{esc(output_id)}' in parents and trashed=false and name contains '.mp3'",
        fields='id, name, size',
    )
    done_names = finished_names(done_files)

    sources = list_files(
        service,
        f"'{esc(source_id)}' in parents and trashed=false and mimeType='audio/mpeg'",
    )

    stats = {'upload_retries': 0}
    ok = fail = skipped = 0
    for f in sources:
        name = f['name']
        if name in done_names:
            print(f'SKIP {name}')
            skipped += 1
            continue

        with tempfile.TemporaryDirectory() as tmp:
            src = os.path.join(tmp, 'in.mp3')
            dst = os.path.join(tmp, 'out.mp3')
            try:
                download(service, f['id'], src)
                res = level_file(src, dst)
            except Exception as exc:  # noqa: BLE001 - one bad file must not stop the run
                print(f'FAIL | {name} | {type(exc).__name__}: {exc}')
                fail += 1
                continue

            if not res['ok']:
                print(report_line(name, res))
                print(f"FAIL: {name} not uploaded | final {fmt_lufs(res['final_lufs'])} LUFS | "
                      f"gain used {fmt_gain(res['gain'])} | {res['reason']}")
                fail += 1
                continue

            try:
                upload_file(service, dst, name, output_id, stats=stats)
            except Exception as exc:  # noqa: BLE001
                print(report_line(name, res, 'FAIL'))
                print(f'FAIL: {name} upload failed | {type(exc).__name__}: {exc}')
                fail += 1
                if not is_retryable(exc):
                    print('Stopping: the upload error is not a transient one.')
                    break
                continue
            print(report_line(name, res))
            ok += 1
            done_names.add(name)  # a second source file with the same name is not uploaded twice

    print(f"Totals: {ok + fail} processed, {ok} OK, {fail} FAIL, {skipped} skipped, "
          f"{stats['upload_retries']} upload retries")
    return 1 if fail else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
