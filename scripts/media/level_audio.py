#!/usr/bin/env python3
"""Level MP3s from a Drive folder (B3 chain) and upload them to another folder.

Usage: python level_audio.py SOURCE_FOLDER_ID OUTPUT_FOLDER_ID
"""
import io
import os
import re
import subprocess
import sys
import tempfile

import google.auth
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload, MediaIoBaseDownload

SCOPES = ['https://www.googleapis.com/auth/drive']
FILTER = (
    'pan=mono|c0=c0+c1,volume=1.0,aresample=44100,'
    'alimiter=level_in=1:level_out=1:limit=0.891:attack=5:release=50:asc=1'
)
LUFS_MIN = -18.5
LUFS_MAX = -17.5
LUFS_RE = re.compile(r'I:\s*(-?\d+(?:\.\d+)?)\s*LUFS')


def esc(value):
    return value.replace('\\', '\\\\').replace("'", "\\'")


def list_files(service, query):
    files = []
    token = None
    while True:
        resp = service.files().list(
            q=query,
            fields='nextPageToken, files(id, name)',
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


def download(service, file_id, dest):
    request = service.files().get_media(fileId=file_id, supportsAllDrives=True)
    with io.FileIO(dest, 'wb') as fh:
        downloader = MediaIoBaseDownload(fh, request)
        done = False
        while not done:
            _, done = downloader.next_chunk()


def level(src, dst):
    cmd = [
        'ffmpeg', '-y', '-i', src,
        '-af', FILTER,
        '-b:a', '64k', '-ar', '44100', '-ac', '1',
        dst,
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        print(proc.stderr[-500:])
        sys.exit(1)


def measure_lufs(path):
    proc = subprocess.run(
        ['ffmpeg', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
    )
    value = None
    for line in proc.stdout.splitlines():
        m = LUFS_RE.search(line)
        if m:
            value = float(m.group(1))
    return value


def main(argv):
    if len(argv) != 3:
        print('Usage: python level_audio.py SOURCE_FOLDER_ID OUTPUT_FOLDER_ID')
        return 2
    source_id, output_id = argv[1], argv[2]

    creds, _ = google.auth.default(scopes=SCOPES)
    service = build('drive', 'v3', credentials=creds, cache_discovery=False)

    done_files = list_files(
        service,
        f"'{esc(output_id)}' in parents and trashed=false and name contains '.mp3'",
    )
    done_names = {f['name'] for f in done_files if f['name'].lower().endswith('.mp3')}

    sources = list_files(
        service,
        f"'{esc(source_id)}' in parents and trashed=false and mimeType='audio/mpeg'",
    )

    processed = skipped = warnings = 0
    for f in sources:
        name = f['name']
        if name in done_names:
            print(f'SKIP {name}')
            skipped += 1
            continue

        with tempfile.TemporaryDirectory() as tmp:
            src = os.path.join(tmp, 'in.mp3')
            dst = os.path.join(tmp, 'out.mp3')
            download(service, f['id'], src)
            level(src, dst)

            lufs = measure_lufs(dst)
            print(f'LUFS {lufs} — {name}')
            if lufs is None or not (LUFS_MIN <= lufs <= LUFS_MAX):
                print(f'WARN: LUFS out of range for {name}')
                warnings += 1

            service.files().create(
                body={'name': name, 'parents': [output_id]},
                media_body=MediaFileUpload(dst, mimetype='audio/mpeg'),
                fields='id',
                supportsAllDrives=True,
            ).execute()
            processed += 1
        # temp files are removed when the directory context exits

    print(f'{processed} processed, {skipped} skipped, {warnings} LUFS warnings')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
