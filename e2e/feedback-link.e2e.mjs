/**
 * e2e/feedback-link.e2e.mjs — LEARN-FB-1: /feedback opens More with the feedback form open.
 *
 * Cold load of /feedback: address stays /feedback, form open and fully in view (above the tab
 * bar), text box NOT focused, More tab active. Cold load of /more: form still collapsed.
 * Optional: SHOT=<path> writes a 390x844 screenshot of /feedback. Service worker blocked.
 */

import { chromium, devices } from 'playwright';

const PORT = process.env.E2E_PORT || '4321';
const BASE = `http://localhost:${PORT}`;
let failures = 0;
const ok = (m) => console.log('  ✓ ' + m);
const fail = (m) => {
  console.error('  ✗ ' + m);
  failures++;
};
const check = (cond, msg) => (cond ? ok(msg) : fail(msg));

async function run() {
  const browser = await chromium.launch();
  for (const [width, height] of [[390, 844], [360, 780], [320, 640]]) {
    for (const lang of ['km', 'en']) {
      console.log(`[${width}x${height} ${lang}]`);
      const context = await browser.newContext({ ...devices['Pixel 5'], viewport: { width, height }, serviceWorkers: 'block' });
      const page = await context.newPage();

      await page.goto(`${BASE}/feedback?lang=${lang}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#feedback-form');
      await page.waitForTimeout(300);
      check(new URL(page.url()).pathname === '/feedback', 'address bar keeps /feedback');
      check(await page.locator('#feedback-form').isVisible(), 'form open and visible');
      check((await page.getAttribute('[data-feedback-toggle]', 'aria-expanded')) === 'true', 'toggle aria-expanded=true');
      const pos = await page.evaluate(() => {
        const f = document.getElementById('feedback-form').getBoundingClientRect();
        const tb = (document.querySelector('.dock') ?? document.getElementById('tabbar')).getBoundingClientRect();
        const hd = document.getElementById('app-header')?.getBoundingClientRect().bottom ?? 0;
        return { top: f.top, bottom: f.bottom, tabTop: tb.top, headBottom: hd, vh: window.innerHeight };
      });
      check(pos.top >= pos.headBottom - 1 && pos.bottom <= pos.tabTop + 1 && pos.bottom <= pos.vh,
        `form fully in view between header and tab bar (top ${Math.round(pos.top)} >= ${Math.round(pos.headBottom)}, bottom ${Math.round(pos.bottom)} <= ${Math.round(pos.tabTop)})`);
      check(await page.evaluate(() => !['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement?.tagName)), 'text box not focused');
      check((await page.getAttribute('#tabbar [data-nav="more"]', 'aria-current')) === 'page', 'More tab is active');
      check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'no horizontal page scroll');
      if (process.env.SHOT && width === 390 && lang === 'km') await page.screenshot({ path: process.env.SHOT });

      await page.goto(`${BASE}/more?lang=${lang}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-feedback-toggle]');
      check(new URL(page.url()).pathname === '/more', '/more address unchanged');
      check(await page.locator('#feedback-form').isHidden(), '/more: form collapsed');
      check((await page.getAttribute('[data-feedback-toggle]', 'aria-expanded')) === 'false', '/more: aria-expanded=false');
      check((await page.getAttribute('#tabbar [data-nav="more"]', 'aria-current')) === 'page', '/more: More tab active');
      await context.close();
    }
  }
  await browser.close();
  if (failures) {
    console.error(`\n[feedback-link.e2e] ${failures} check(s) FAILED`);
    process.exit(1);
  }
  console.log('\n[feedback-link.e2e] all checks passed');
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
