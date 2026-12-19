// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { buildFeedbackUrl, feedbackHtml, submitFeedback, FEEDBACK_MAX, FEEDBACK_WHO_MAX } from './feedback';
import { moreView } from './views';
import { FEEDBACK_ENDPOINT } from '../config';
import { STRINGS, displayString } from '../strings';

// bulk-10 item 4: feedback form in More (same design as Pitaka APP-25). Placeholder text only.
function mount(lang: 'km' | 'en' = 'km'): HTMLFormElement {
  document.body.innerHTML = feedbackHtml(lang);
  return document.querySelector<HTMLFormElement>('form[data-form="feedback"]')!;
}
const fill = (form: HTMLFormElement, report: string, tab = '', who = '') => {
  form.querySelector<HTMLTextAreaElement>('textarea')!.value = report;
  form.querySelector<HTMLSelectElement>('select')!.value = tab;
  form.querySelector<HTMLInputElement>('input[name="who"]')!.value = who;
};

describe('feedback URL', () => {
  it('one address: endpoint + report, tab, version, who, app=learn, nothing else', () => {
    const u = new URL(buildFeedbackUrl('text a&b', 'tab x', 'vabc · 2026-12-20', 'who y'));
    expect(u.origin + u.pathname).toBe(FEEDBACK_ENDPOINT);
    expect([...u.searchParams.keys()]).toEqual(['report', 'tab', 'version', 'who', 'app']);
    expect(u.searchParams.get('report')).toBe('text a&b');
    expect(u.searchParams.get('tab')).toBe('tab x');
    expect(u.searchParams.get('version')).toBe('vabc · 2026-12-20');
    expect(u.searchParams.get('who')).toBe('who y');
    expect(u.searchParams.get('app')).toBe('learn');
  });
  it('report cut to 500 chars, who to 80', () => {
    const u = new URL(buildFeedbackUrl('r'.repeat(600), '', 'v', 'w'.repeat(100)));
    expect(u.searchParams.get('report')).toHaveLength(FEEDBACK_MAX);
    expect(u.searchParams.get('who')).toHaveLength(FEEDBACK_WHO_MAX);
  });
});

describe('feedback form', () => {
  it('More has the FEEDBACK row; the form starts closed', () => {
    const html = moreView('km');
    expect(html).toContain(`<span>${STRINGS.FEEDBACK.km}</span>`);
    document.body.innerHTML = html;
    expect(document.querySelector('[data-feedback-toggle]')!.getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelector<HTMLFormElement>('#feedback-form')!.hidden).toBe(true);
  });
  it('labels in both languages ([VERIFY] stripped); tab menu has none + 5 tabs', () => {
    for (const lang of ['km', 'en'] as const) {
      const form = mount(lang);
      expect(form.innerHTML).not.toContain('[VERIFY]');
      expect(form.querySelector('textarea')!.getAttribute('placeholder')).toBe(displayString(STRINGS.FB_TEXT[lang]));
      expect(form.querySelector('textarea')!.maxLength).toBe(500);
      expect(form.querySelector<HTMLInputElement>('input[name="who"]')!.maxLength).toBe(80);
      const opts = [...form.querySelectorAll('option')].map((o) => o.value);
      expect(opts).toHaveLength(6);
      expect(opts[0]).toBe('');
      expect(form.querySelector('button[type="submit"]')!.textContent).toBe(displayString(STRINGS.FB_SEND[lang]));
    }
  });
  it('empty or blank text sends nothing', async () => {
    const form = mount();
    const f = vi.fn(async () => new Response());
    fill(form, '   ');
    await submitFeedback(form, 'km', 'v', f as never);
    fill(form, '');
    await submitFeedback(form, 'km', 'v', f as never);
    expect(f).not.toHaveBeenCalled();
    expect(form.querySelector<HTMLElement>('.fb-status')!.hidden).toBe(true);
  });
  it('one GET, no-cors, no cookies, no referrer; thanks replaces the fields', async () => {
    const form = mount('en');
    const f = vi.fn(async (..._a: unknown[]) => new Response());
    fill(form, 'placeholder report', displayString(STRINGS.FB_TAB_MY.en), 'placeholder who');
    await submitFeedback(form, 'en', 'vtest', f as never);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(init).toEqual({ method: 'GET', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
    const u = new URL(url);
    expect(u.searchParams.get('tab')).toBe('My Learning');
    expect(u.searchParams.get('version')).toBe('vtest');
    const status = form.querySelector<HTMLElement>('.fb-status')!;
    expect(status.hidden).toBe(false);
    expect(status.textContent).toBe(STRINGS.FB_THANKS.en);
    expect(form.querySelector<HTMLTextAreaElement>('textarea')!.hidden).toBe(true);
    expect(form.querySelector<HTMLButtonElement>('button[type="submit"]')!.hidden).toBe(true);
  });
  it('a network error shows the failure line and keeps the fields to try again', async () => {
    const form = mount('km');
    const f = vi.fn(async () => { throw new TypeError('offline'); });
    fill(form, 'placeholder report');
    await submitFeedback(form, 'km', 'v', f as never);
    const status = form.querySelector<HTMLElement>('.fb-status')!;
    expect(status.textContent).toBe(displayString(STRINGS.FB_ERROR.km));
    expect(status.dataset.state).toBe('error');
    expect(form.querySelector<HTMLTextAreaElement>('textarea')!.hidden).toBe(false);
    expect(form.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
  });
});
