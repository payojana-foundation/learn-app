# Kiro bulk-10 report (before the 27 Dec monk visit)

Branch `bulk-10`, rebuilt from `origin/main` at `1db4f65a` (19 Dec 2026). Not merged.
The old 9 Dec `bulk-10` (= `c9e49a83`) had no commits of its own; its one uncommitted change
(item 1) was re-applied on the fresh branch.

## Commits

| Item | Commit | Result |
|---|---|---|
| 1 Partner cards label | `06c2880e` | done |
| 2 Course card tags | `515b4c65` | done |
| 3 Hand-off links (Pitaka, Library flag) | none | **STOPPED: touches P-16** |
| 4 Feedback form in ផ្សេងៗ | `14eaf3cd` | done |
| 5 Screenshots 390 px Khmer | `6687b089` | done |
| Report | this commit | |

## 1. Partner cards

- `src/strings.ts`: `PARTNER_CLASSES` km `'ថ្នាក់'` (was the DRAFT placeholder). The card reads
  «<count> ថ្នាក់»; the count comes from the data (e.g. «៧ ថ្នាក់» in screenshot 02).
- Contract test `partner-ui.contract.test.ts`: the km partner page shows `STRINGS.PARTNER_CLASSES.km`
  and no "DRAFT".

## 2. Course card tags

- `courseCard` (`src/ui/views.ts`): the "R2" tag is gone; "♪ audio" is now `♪ ${t('AUDIO')}`.
- New string `AUDIO` km `'សំឡេង'`, en `'audio'`. Video and ongoing tags unchanged.
- New test `src/ui/course-card.test.ts`: red first (2 of 3 failed), then green.

## 3. Hand-off links: STOPPED (P-16)

P-16 reads: "No result → hand-off links to Vacanā and Library." Renaming Vacanā to
«បិដក ឌីជីថល» and hiding Library behind `LIBRARY_PUBLIC` both change that line. Nothing in item 3
was changed. To go ahead, send `change protected: P-16`. That commit will also update
`protected.md` and add a P-16 contract test.

Cloudflare variables: **yes, they must change** once item 3 lands. The build reads
`VITE_VACANA_BASE_URL` today. After the change:
- add `VITE_PITAKA_BASE_URL` = `https://pitaka.84000.digital`;
- add `VITE_LIBRARY_PUBLIC` = `true` only when Library should show (plus `VITE_LIBRARY_BASE_URL`);
- remove `VITE_VACANA_BASE_URL`.
Variables are read at build time, so a redeploy is needed after setting them.

## 4. Feedback form

- The «ផ្ដល់មតិ» row (existing `FEEDBACK` string) in ផ្សេងៗ opens the form in place
  (`aria-expanded`, ▸/▾). Fields: text box (max 500), tab menu (optional, 5 tabs), name or
  monastery (optional, max 80), send. All km labels copied from the prompt and marked `[VERIFY]`
  (the marker is stripped for display). en versions are written for this form:
  Problem or suggestion · Tab (optional) · Home / Search / My Learning / More / Course/lesson ·
  Name or monastery (optional) · Send · Thank you! We have received your feedback. ·
  Could not send. Please try again later.
- Send: one GET, `mode: 'no-cors'`, `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, to the
  endpoint (`FEEDBACK_ENDPOINT`, `src/config.ts`) with exactly `report, tab, version, who, app=learn`.
  `version` is the build label (`v<hash> · <date>`). Empty or blank text sends nothing. The
  thank-you replaces the fields; on a network error the failure line shows and the fields stay.
- `tab` is sent as the label shown (Khmer in km, English in en), as the Pitaka form does.
- CSP: `public/_headers` has no `connect-src`, so the GET is allowed; the service worker does not
  cache it (its runtime rules match only `/data/*.json` and media files).
- Files: `src/ui/feedback.ts`, `src/ui/views.ts` (moreView), `src/app.ts` (toggle + submit),
  `src/style.css` (`.fb`), `src/strings.ts`, `src/config.ts`.
- Tests: `src/ui/feedback.test.ts` (URL shape and limits, empty text, one no-cors GET,
  failure). `e2e/feedback.e2e.mjs` at 320 and 360 px, light and dark, km and en, with the endpoint
  mocked (never the real one): opens, fits, no horizontal scroll, controls >= 44 px, focus
  visible, empty sends nothing, one GET with only the five params, thank-you shows.

**Does the endpoint store unknown parameters (`who`, `app`)? Unknown.** The Apps Script source is
not in learn-app or vacana-app, and a no-cors reply is opaque, so the app cannot see what was
stored. I did not send a test request to the real endpoint (it would add a row to the
Operations sheet). Pitaka has sent `who` and `app=pitaka` since APP-26d. If the Operations
sheet has `who` and `app` columns filled for Pitaka rows, Learn rows will be stored the same way.
The Operations script was not changed.

### Matrix (e2e `feedback.e2e.mjs`)

| width | light km | light en | dark km | dark en |
|---|---|---|---|---|
| 360 px | pass | pass | pass | pass |
| 320 px | pass | pass | pass | pass |

## 5. Screenshots (390 px, Khmer, light, real served data)

`docs/screenshots/bulk-10/`:
- `01-home-km-390.png`: Home with course cards (♪ សំឡេង, no R2) and the partner row
- `02-partner-cards-km-390.png`: partner cards («៧ ថ្នាក់» …)
- `03-search-no-result-km-390.png`: search with no result (still Vacana / Library: item 3 is stopped)
- `04-more-feedback-open-km-390.png`: ផ្សេងៗ with the form open

## Tests (last run, on `14eaf3cd` + screenshots)

- `tsc --noEmit`: clean.
- `npm test`: `Test Files 1 failed | 103 passed (104)`, `Tests 895 passed | 25 skipped (920)`.
  The one failure is `scripts/media/__tests__/level-audio.test.mjs` (added on main in `02ed0c9e`).
  It needs `python` and `ffmpeg` on PATH and fails on purpose when they are missing; this machine
  has neither. It fails the same way on clean `main`. Not related to bulk-10; not changed.
- `npm run e2e`: 13 scripts, all PASS (a11y, audio, bio, buds, companion, embed, feedback, fonts,
  layout, learn, offline, partners, video) on the item 4 code (`14eaf3cd`); 12/12 PASS before
  items 1 and 2 were committed.
- Re-runs after the docs-only commits (screenshots, this report; no code changed):
  - run A: 12 PASS, `offline.e2e` 1 check failed ("My Learning blank/failed offline"). The same
    check passed in the three runs before and in run B.
  - run B: `offline` PASS, then `partners` and `video` FAIL with ECONNREFUSED: the preview server
    on 4321 went away mid-run. A separate vacana-app e2e run (`run-e2e-alt.mjs`, preview on
    port 4377, started 06:58) was running on this machine at the same time. I did not touch it.
  - Treat `offline.e2e` as possibly flaky; re-run `npm run e2e` when no other e2e is running.
- `npx wrangler deploy --dry-run`: ok.

## Skipped / open questions

1. Item 3 needs `change protected: P-16`.
2. `level-audio.test.mjs` needs python + ffmpeg on this machine (or a decision on where it runs).
3. Check in the Operations sheet whether `who` and `app` are stored (see item 4).
4. All new km strings for the form are `[VERIFY]`; a reviewer should approve them.
5. To free port 4321 for e2e I stopped a vacana-app `vite preview` (PID 13384, started 16 Dec).
   Restart it with `npm run preview` in vacana-app if you still need it.
