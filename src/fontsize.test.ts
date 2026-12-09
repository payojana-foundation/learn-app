import { describe, it, expect } from 'vitest';
import { initFontSize, setFontSize, currentFontSize } from './fontsize';
import { moreView } from './ui/views';

function fakeDoc(): Document {
  return { documentElement: { dataset: {} as DOMStringMap } } as unknown as Document;
}
function fakeStorage(init: Record<string, string> = {}): Storage {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  } as unknown as Storage;
}

describe('font size (Run F part 3)', () => {
  it('defaults to "1" when nothing is saved', () => {
    const doc = fakeDoc();
    expect(initFontSize(doc, fakeStorage())).toBe('1');
    expect(doc.documentElement.dataset.fontsize).toBe('1');
  });

  it('applies a saved size from localStorage "fontsize"', () => {
    const doc = fakeDoc();
    expect(initFontSize(doc, fakeStorage({ fontsize: '3' }))).toBe('3');
    expect(currentFontSize(doc)).toBe('3');
  });

  it('ignores an invalid saved value', () => {
    const doc = fakeDoc();
    expect(initFontSize(doc, fakeStorage({ fontsize: '9' }))).toBe('1');
  });

  it('survives blocked storage', () => {
    const doc = fakeDoc();
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } } as unknown as Storage;
    expect(initFontSize(doc, blocked)).toBe('1');
    expect(setFontSize('4', doc, blocked)).toBe('4');
    expect(doc.documentElement.dataset.fontsize).toBe('4');
  });

  it('setFontSize applies and saves', () => {
    const doc = fakeDoc();
    const st = fakeStorage();
    setFontSize('2', doc, st);
    expect(doc.documentElement.dataset.fontsize).toBe('2');
    expect(st.getItem('fontsize')).toBe('2');
  });

  it('settings shows four size buttons with the active one pressed', () => {
    const html = moreView('en', '3');
    const btns = html.match(/data-setfontsize="[1-4]" aria-pressed="(true|false)"/g) ?? [];
    expect(btns).toHaveLength(4);
    expect(html).toContain('data-setfontsize="3" aria-pressed="true"');
    expect(html.match(/aria-pressed="true"[^>]*>A</g)).toHaveLength(1);
  });
});
