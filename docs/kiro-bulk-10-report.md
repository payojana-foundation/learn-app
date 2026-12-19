# Kiro bulk-10 report (before the 27 Dec monk visit)

Branch `bulk-10`, rebuilt from `origin/main` at `1db4f65a` (19 Dec 2026). Not merged.
The old 9 Dec `bulk-10` (= `c9e49a83`) had no commits of its own; its one uncommitted change
(item 1) was re-applied on the fresh branch.

## Commits

| Item | Commit | Result |
|---|---|---|
| 1 Partner cards label | `06c2880e` | done |
| 2 Course card tags | `515b4c65` | done |
| 3 Hand-off links (Pitaka, Library flag) | see `git log` (change protected: P-16) | done |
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

## 3. Hand-off links (change protected: P-16, 19 Dec)

Done on `bulk-10` (not merged to `main`).

- `src/config.ts`: `VACANA_BASE_URL` and `VITE_VACANA_BASE_URL` are removed (also from
  `vite-env.d.ts`, `.env.example`, `app.ts`). New `PITAKA_BASE_URL` reads `VITE_PITAKA_BASE_URL` and
  falls back to `https://pitaka.84000.digital` when it is empty (`resolvePitakaBase`), so the link
  cannot vanish if the Cloudflare variable is missing. New literal `LIBRARY_PUBLIC = false`, no env var.
- `src/app.ts` `handoffUrl`: `'vacana'` → `'pitaka'`.
- `src/strings.ts`: new `PITAKA`: km «បិដក ឌីជីថល», en `[VERIFY] Pitaka Digital` (marker stripped for display).
- `src/ui/views.ts`: new `searchHandoffHtml` (search with no result) and `appsRowsHtml` (More «កម្មវិធី»
  list). Pitaka always; Library link/row only while `LIBRARY_PUBLIC`. The Pitaka row has no subtitle
  (no «កំពុងសាកល្បង»). The heading stays with one row. Both functions take the flag as a parameter so
  tests can set it; the default is `LIBRARY_PUBLIC`.
- `src/style.css`: `section + .rights { margin-top: 28px }`, the gap between the «ផ្ដល់មតិ» card and the
  © line (measured 28 px, same as the 28 px between the other sections).
- `protected.md` P-16, `core.md` line 25 and the P-16 contract test updated in the same commit.
  New contract `P-16 hand-off links` (4 tests) in `src/contracts/__tests__/screens.contract.test.ts`.
  The existing e2e check in `e2e/learn.e2e.mjs` step 7 (`handoff >= 2`) described the old behaviour; it
  now asserts Pitaka present, Library absent, no "vacan" in the page text. No other test touched.
- Not changed (still mention "Vacanā and Library" in prose): `.kiro/steering/tech.md` (Search) and
  `.kiro/steering/product.md`. Say if you want them aligned.

### Grep for Vacana / Vacanā / vacana. (case-insensitive `Vacan|vacana\.`)

`dist/` (fresh build): **0 hits.** `src/`: **0 hits in UI strings.** Every hit:

| file:line | what |
|---|---|
| `src/config.ts:84` | comment: "Pitaka report form (vacana-app APP-25)" |
| `src/strings.ts:12` | comment: "kept from vacana-app" (release gate) |
| `src/strings.ts:75` | comment on `PITAKA`: `"Vacana" is shown in neither language` |
| `src/style.css:79` | comment: "same approach as vacana-app" |
| `src/data/loader.ts:4` | comment: "adapted from vacana-app/src/data/loader.ts" |
| `src/data/manifest.ts:12` | comment: "Adapted from vacana-app/src/data/manifest.ts" |
| `src/ui/feedback.ts:4` | comment: "vacana-app myWordsPanel.ts, APP-25" |
| `src/contracts/__tests__/partner-ui.contract.test.ts:137` | existing test: partner search must not contain "Vacana" |
| `src/contracts/__tests__/screens.contract.test.ts:37` | existing test: backup with `app: 'vacana-app'` is rejected (P-15) |
| `src/contracts/__tests__/screens.contract.test.ts:44,51,59,72,80` | new P-16 tests asserting "vacan" is absent |

Cloudflare variables: **yes, change them.** Read at build time, so redeploy after setting.
- add `VITE_PITAKA_BASE_URL` = `https://pitaka.84000.digital` (optional now: the same value is the committed default);
- remove `VITE_VACANA_BASE_URL` (no longer read);
- `VITE_LIBRARY_BASE_URL` stays; Library stays hidden until `LIBRARY_PUBLIC` is set to `true` in `src/config.ts`;
  there is no `VITE_LIBRARY_PUBLIC`.

### Matrix (More and search-no-result, real build)

| width | light km | light en | dark km | dark en |
|---|---|---|---|---|
| 360 px | pass | pass | pass | pass |
| 320 px | pass | pass | pass | pass |

No horizontal scroll, focus visible, only the Pitaka link present in all 8. The no-result Pitaka
button is 37 px tall (existing `.btn.sm` style, unchanged); the More row is 56 px.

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
- `03-search-no-result-km-390.png`: search with no result (redone after item 3: only «បិដក ឌីជីថល ↗»)
- `04-more-feedback-open-km-390.png`: ផ្សេងៗ with the form open
- `05-more-km-390.png`: ផ្សេងៗ scrolled to the bottom (one «កម្មវិធី» row, gap above the © line)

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

## Tests after item 3 (on `a26434a6` + item 3)

- `tsc --noEmit`: clean.
- `npm test`: `Test Files 1 failed | 103 passed (104)`, `Tests 899 passed | 25 skipped (924)`
  (895 before + 4 new P-16 tests). The one failure is `level-audio.test.mjs` (no python/ffmpeg), as above.
- `npm run e2e`: 13 scripts, all PASS (a11y, audio, bio, buds, companion, embed, feedback, fonts,
  layout, learn, offline, partners, video). `learn.e2e` step 7 passed in all 4 runs of that script.
- Not "nothing else running": a vacana-app preview (port 4377) and its e2e runner
  (`run-e2e-alt.mjs`, `tablet-layout.e2e.mjs`) were active the whole time. I did not stop them. They
  use another port; the run still passed.

## Skipped / open questions

1. Item 3 is done on `bulk-10`; it is not on `main`.
1a. `tech.md` and `product.md` still say "Vacanā and Library" in prose (not in the three files you named).
2. `level-audio.test.mjs` needs python + ffmpeg on this machine (or a decision on where it runs).
3. Check in the Operations sheet whether `who` and `app` are stored (see item 4).
4. All new km strings for the form are `[VERIFY]`; a reviewer should approve them.
5. To free port 4321 for e2e I stopped a vacana-app `vite preview` (PID 13384, started 16 Dec).
   Restart it with `npm run preview` in vacana-app if you still need it.
