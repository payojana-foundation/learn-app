/**
 * src/fontsize.ts — reader font size (Run F part 3).
 *
 * Four levels on <html data-fontsize="1|2|3|4">; src/style.css maps each to a
 * root font-size (18/20/22/24px) and everything else scales in rem. The choice
 * is saved in localStorage under 'fontsize'. Level 1 is the default.
 */

export const FONT_SIZES = ['1', '2', '3', '4'] as const;
export type FontSize = (typeof FONT_SIZES)[number];

const KEY = 'fontsize';
const DEFAULT: FontSize = '1';

function isFontSize(v: unknown): v is FontSize {
  return typeof v === 'string' && (FONT_SIZES as readonly string[]).includes(v);
}

function readStored(storage: Storage | undefined): FontSize {
  try {
    const v = storage?.getItem(KEY);
    return isFontSize(v) ? v : DEFAULT;
  } catch {
    return DEFAULT; // storage blocked (private mode, policy)
  }
}

/** Read the saved size (default "1") and apply it to <html>. Call before first render. */
export function initFontSize(
  doc: Document = document,
  storage: Storage | undefined = globalThis.localStorage
): FontSize {
  const size = readStored(storage);
  doc.documentElement.dataset.fontsize = size;
  return size;
}

/** The size currently applied to <html>. */
export function currentFontSize(doc: Document = document): FontSize {
  const v = doc.documentElement.dataset.fontsize;
  return isFontSize(v) ? v : DEFAULT;
}

/** Apply and persist a size. Invalid input falls back to the default. */
export function setFontSize(
  size: string,
  doc: Document = document,
  storage: Storage | undefined = globalThis.localStorage
): FontSize {
  const s = isFontSize(size) ? size : DEFAULT;
  doc.documentElement.dataset.fontsize = s;
  try {
    storage?.setItem(KEY, s);
  } catch {
    /* storage blocked: size still applies for this session */
  }
  return s;
}
