/**
 * src/ui/feedback.ts — bulk-10 item 4: the feedback form behind the «ផ្ដល់មតិ» row in More.
 *
 * Same design as the Pitaka report form (vacana-app myWordsPanel.ts, APP-25): one text box,
 * an optional tab menu, an optional name / monastery, a send button. One GET, no-cors (the
 * reply is opaque and never read), no cookies, no referrer. Sent: report, tab, version, who,
 * app=learn. Nothing else (no device, no history, no location). Empty text sends nothing.
 */
import { FEEDBACK_ENDPOINT } from '../config';
import { t, type StringKey } from '../strings';
import { esc } from '../format';
import type { Lang } from '../lang';

/** Longest accepted text (as APP-25). */
export const FEEDBACK_MAX = 500;
/** Longest accepted name or monastery (as APP-26d). */
export const FEEDBACK_WHO_MAX = 80;
/** Tells the Operations sheet this row came from Learn. */
export const FEEDBACK_APP = 'learn';

const TABS: StringKey[] = ['FB_TAB_HOME', 'FB_TAB_SEARCH', 'FB_TAB_MY', 'FB_TAB_MORE', 'FB_TAB_COURSE'];

/** PURE: the GET address. Each value is cut to its limit and URL-encoded. */
export function buildFeedbackUrl(report: string, tab: string, version: string, who = ''): string {
  return (
    `${FEEDBACK_ENDPOINT}?report=${encodeURIComponent(report.slice(0, FEEDBACK_MAX))}` +
    `&tab=${encodeURIComponent(tab)}&version=${encodeURIComponent(version)}` +
    `&who=${encodeURIComponent(who.slice(0, FEEDBACK_WHO_MAX))}&app=${FEEDBACK_APP}`
  );
}

/** One GET, no-cors. true = the request left the device (an opaque reply is not read). */
export async function sendFeedback(url: string, fetchFn: typeof fetch = fetch): Promise<boolean> {
  try {
    await fetchFn(url, { method: 'GET', mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
    return true;
  } catch {
    return false;
  }
}

/** The «ផ្ដល់មតិ» row and its form (closed). Labels are visible placeholders and aria-labels. */
export function feedbackHtml(lang: Lang, open = false): string {
  const opts = TABS.map((k) => `<option value="${esc(t(k, lang))}">${esc(t(k, lang))}</option>`).join('');
  return `<section><div class="list"><button type="button" data-feedback-toggle aria-expanded="${open}" aria-controls="feedback-form"><span>${t('FEEDBACK', lang)}</span><span data-arrow aria-hidden="true">${open ? '▾' : '▸'}</span></button></div>
  <form id="feedback-form" class="fb stack" data-form="feedback" novalidate${open ? '' : ' hidden'}>
  <textarea name="report" rows="4" maxlength="${FEEDBACK_MAX}" aria-label="${esc(t('FB_TEXT', lang))}" placeholder="${esc(t('FB_TEXT', lang))}"></textarea>
  <select name="tab" aria-label="${esc(t('FB_TAB', lang))}"><option value="">${esc(t('FB_TAB', lang))}</option>${opts}</select>
  <input type="text" name="who" maxlength="${FEEDBACK_WHO_MAX}" autocomplete="off" aria-label="${esc(t('FB_WHO', lang))}" placeholder="${esc(t('FB_WHO', lang))}">
  <button type="submit" class="btn">${t('FB_SEND', lang)}</button>
  <p class="fb-status" role="status" aria-live="polite" hidden></p>
  </form></section>`;
}

/**
 * Submit handler. Empty (or blank) text: focus the box and send nothing. Otherwise one GET;
 * the thank-you replaces the fields, a failure keeps them so the person can try again.
 */
export async function submitFeedback(form: HTMLFormElement, lang: Lang, version: string, fetchFn: typeof fetch = fetch): Promise<void> {
  if (form.dataset.sending === '1') return;
  const text = form.querySelector<HTMLTextAreaElement>('textarea[name="report"]')!;
  const tab = form.querySelector<HTMLSelectElement>('select[name="tab"]')!;
  const who = form.querySelector<HTMLInputElement>('input[name="who"]')!;
  const send = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const status = form.querySelector<HTMLElement>('.fb-status')!;
  const report = text.value.slice(0, FEEDBACK_MAX);
  if (report.trim() === '') {
    text.focus();
    return;
  }
  form.dataset.sending = '1';
  send.disabled = true;
  const ok = await sendFeedback(buildFeedbackUrl(report, tab.value, version, who.value), fetchFn);
  delete form.dataset.sending;
  status.hidden = false;
  status.dataset.state = ok ? 'ok' : 'error';
  status.textContent = t(ok ? 'FB_THANKS' : 'FB_ERROR', lang);
  if (ok) {
    text.hidden = true;
    tab.hidden = true;
    who.hidden = true;
    send.hidden = true;
  } else {
    send.disabled = false;
  }
}
