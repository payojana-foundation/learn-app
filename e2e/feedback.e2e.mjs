/**
 * e2e/feedback.e2e.mjs — the «ផ្ដល់មតិ» feedback form in More (bulk-10 item 4).
 *
 * At 320 and 360 px x light and dark x km and en:
 *   - the FEEDBACK row opens the form (aria-expanded), fields inside the screen, no
 *     horizontal page scroll, focus visible on the text box;
 *   - Send with empty text makes NO request;
 *   - Send with text makes ONE GET to the Operations endpoint (mocked here, never the real
 *     one) with report, tab, version, who, app=learn and nothing else; the thank-you shows.
 * Placeholder text only. Service worker blocked.
 */

import { chromium, devices } from 'playwright';

const PORT = process.env.E2E_PORT || '4321';
const BASE = `http://localhost:${PORT}`;
const ENDPOINT = 'https://script.google.com/macros/s/';
let failures = 0;
const ok = (m) => console.log('  ✓ ' + m);
const fail = (m) => {
  console.error('  ✗ ' + m);
  failures++;
};
const check = (cond, msg) => (cond ? ok(msg) : fail(msg));

async function run() {
  const browser = await chromium.launch();
  for (const width of [360, 320]) {
    for (const scheme of ['light', 'dark']) {
      for (const lang of ['km', 'en']) {
        console.log(`[${width}px ${scheme} ${lang}]`);
        const context = await browser.newContext({ ...devices['Pixel 5'], viewport: { width, height: 780 }, colorScheme: scheme, serviceWorkers: 'block' });
        const sent = [];
        await context.route(`${ENDPOINT}**`, (route) => {
          sent.push(route.request());
          return route.fulfill({ status: 200, body: 'ok' });
        });
        const page = await context.newPage();
        await page.goto(`${BASE}/more?lang=${lang}`, { waitUntil: 'networkidle' });
        await page.waitForSelector('[data-feedback-toggle]');
        check(await page.locator('#feedback-form').isHidden(), 'form starts closed');
        await page.click('[data-feedback-toggle]');
        check((await page.getAttribute('[data-feedback-toggle]', 'aria-expanded')) === 'true', 'row opens the form (aria-expanded=true)');
        check(await page.locator('#feedback-form').isVisible(), 'form visible');
        const boxes = await page.$$eval('#feedback-form textarea, #feedback-form select, #feedback-form input, #feedback-form button', (els) =>
          els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, h: r.height }; })
        );
        check(boxes.length === 4 && boxes.every((b) => b.l >= -1 && b.r <= width + 1), 'all four controls inside the screen');
        check(boxes.every((b) => b.h >= 44), 'every control at least 44 px tall');
        check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'no horizontal page scroll');
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        const focus = await page.evaluate(() => { const a = document.activeElement; return a?.tagName === 'TEXTAREA' && getComputedStyle(a).outlineStyle !== 'none'; });
        check(focus, 'focus visible on the text box');

        await page.click('#feedback-form button[type="submit"]');
        await page.waitForTimeout(300);
        check(sent.length === 0, 'empty text: no request');

        await page.fill('#feedback-form textarea', 'e2e placeholder report');
        await page.selectOption('#feedback-form select', { index: 3 });
        await page.fill('#feedback-form input[name="who"]', 'e2e placeholder who');
        await page.click('#feedback-form button[type="submit"]');
        await page.waitForSelector('.fb-status:not([hidden])');
        check(sent.length === 1, 'text: exactly one request');
        if (sent[0]) {
          const u = new URL(sent[0].url());
          check(sent[0].method() === 'GET', 'request is a GET');
          check([...u.searchParams.keys()].join(',') === 'report,tab,version,who,app', 'params: report, tab, version, who, app only');
          check(u.searchParams.get('report') === 'e2e placeholder report' && u.searchParams.get('who') === 'e2e placeholder who', 'report and who sent as typed');
          check(u.searchParams.get('app') === 'learn' && (u.searchParams.get('tab') ?? '').length > 0 && /^v/.test(u.searchParams.get('version') ?? ''), 'app=learn, tab chosen, version label');
        }
        check(await page.locator('#feedback-form textarea').isHidden(), 'thank-you replaces the fields');
        check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'after send: no horizontal page scroll');
        await context.close();
      }
    }
  }
  await browser.close();
  if (failures) {
    console.error(`\n[feedback.e2e] ${failures} check(s) FAILED`);
    process.exit(1);
  }
  console.log('\n[feedback.e2e] all checks passed');
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
