# Kiro report: Run F

## Commits (all pushed to origin/main)

| Part | Commit | Message |
|---|---|---|
| 1 | `941440d1` | Run F part 1: header flat-text wordmark |
| 2 | (none) | skipped, see below |
| 3 | `55a0e993` | Run F part 3: consistent font size with 4-level selector |

## Checks

- **`tsc --noEmit`:** clean (exit 0) after Part 1 and after Part 3.
- **`npm test` after Part 3:** 883 passed, 2 failed, 4 skipped (889 tests, 101 files). The 6 new tests are in `src/fontsize.test.ts`.
- **`npm test` after Part 1:** 876 passed, 3 failed, 4 skipped. The third failure was `scripts/media/__tests__/b3-loop.test.mjs`, which hit its 5 s timeout. It passed on the next full run, so it looks like a slow-machine flake and not a code problem.
- **`npm run build`:** succeeded, 25 entries precached.

### The 2 failing tests were failing before Run F

- `src/contracts/__tests__/master-build.contract.test.mjs`: "P-14: public/_headers frames and scripts only KillerPlayer"
- `src/contracts/__tests__/video-build.contract.test.mjs`: "public/_headers frames no host but KillerPlayer (change protected: P-14)"

Commit `b1902a4c "Update _headers"` (made before Run F, through the GitHub web editor) added `https://static.cloudflareinsights.com` to `script-src` in `public/_headers`. Both P-14 contract tests require the CSP to allow only KillerPlayer. Run F did not touch `public/_headers`.

**Not fixed, on purpose:** these tests guard a change-protected rule (P-14). Fixing them means either removing Cloudflare Insights from the CSP or changing the contract to allow it. That is an owner decision, not a cleanup task.

## Part 1: header wordmark

- In `src/app.ts` `updateHeader()`, the `<img class="app-logo" …khleangdhamma-logo-full.png…>` is replaced by `<span class="app-wordmark">…</span>`.
- The text was copied by script from the `APP_NAME.km` value in `src/strings.ts`, not retyped. UTF-8 bytes: `e19e83e19f92e19e9be19eb6e19f86e19e84e19e92e19e98e19f8c20e19e8ce19eb8e19e87e19eb8e19e90e19e9b`.
- In `src/style.css`, `.app-wordmark` uses the existing `.brand` font (Moul display font) at `1.15rem` with a `36px` line-height, matching the old logo height. Long text is cut with an ellipsis on one line.
- `public/brand/khleangdhamma-logo-full.png` is kept on disk.

## Part 2: app icons (SKIPPED)

The source folder `design/brand-2026-11-29/` does not exist on this laptop. `design/` contains only `learn-mockup.html`. A search of `C:\Users\buphk` found no `khleangdhamma-icon-maskable-*` files.

I made no changes. Pointing `index.html` and the `vite.config.ts` manifest at files that don't exist would break the favicon, the touch icon and the PWA install icons.

These references still point at the leaf-mark files:
- `index.html:7`: `/brand/leaf-mark-32.png` (favicon)
- `index.html:8`: `/brand/leaf-mark-180.png` (apple-touch-icon)
- `vite.config.ts:104-105`: `brand/leaf-mark-180.png` and `brand/leaf-mark-512.png`

`docs/archive/.../website-handoff.md` also mentions leaf-mark, but it is an archived doc, not config.

To finish Part 2, put the two PNGs in `design/brand-2026-11-29/` and re-run it.

## Part 3: font size system

- **Starting point:** there was no font-size on `html` or `:root`, so the root was the browser default of 16px. `body` had `font-size: 16px`.
- **New scale:** set on `html` through `data-fontsize`, in equal 2px steps up to the 24px cap:

  | Size | Root font-size |
  |---|---|
  | 1 (default, no attribute) | 18px |
  | 2 | 20px |
  | 3 | 22px |
  | 4 | 24px |

- **px to rem:** `body` `16px` became `1rem`, and `.tick` `11px` became `0.6875rem`. All other component font sizes were already rem. Padding and margin are unchanged.
- **Persistence:** the new `src/fontsize.ts` reads localStorage `fontsize` and sets `<html data-fontsize>`. A missing or invalid value falls back to `"1"`. Blocked storage is handled. `initFontSize()` runs at the top of `src/main.ts`, before `startApp()` renders.
- **Selector placement:** the app has no theme toggle. Dark mode follows the system setting, and the `src/style.css` comment says "explicit data-theme later". So the 4-button "Text size" row (`ទំហំអក្សរ` in Khmer) is in the settings list on the More screen, right below the Language toggle. It uses the same pill style as the Language toggle.
- **Buttons:** four "A" labels that grow in size (0.8, 0.95, 1.1 and 1.25 em). The active button uses `aria-pressed="true"` and the existing filled style. A press calls `setFontSize()`, which updates `data-fontsize`, saves to localStorage and re-renders.
- **New string:** `FONT_SIZE` in `src/strings.ts` (km and en).

## Environment changes on this laptop

- **Node.js LTS:** installed with `winget install OpenJS.NodeJS.LTS`, then `npm ci`.
- **Git identity:** set for this repo only (`git config user.name "Payojana"`, `user.email "sansombucks@gmail.com"`), copied from the Run E commits. Commits failed before this was set, and global git config was not changed.
- **PATH:** Git (`C:\Program Files\Git\cmd`) and Node are not on PATH in the agent shell. Each command added them for that session only.
