import { describe, it, expect } from 'vitest';
import { parseRoute, routePath } from '../../router';
import { cleanForSearch } from '../../format';
import { importBackup, resetDbForTests, exportBackup, type Backup } from '../../db';
import * as config from '../../config';
import { LIBRARY_PUBLIC, PITAKA_BASE_URL, DEFAULT_PITAKA_BASE_URL, resolvePitakaBase } from '../../config';
import { moreView, searchHandoffHtml } from '../../ui/views';
import { t } from '../../strings';

// P-07 / P-08 — routing over real paths; lesson URL uses the lesson id.
describe('P-07/P-08 routing', () => {
  it('lesson route round-trips on the lesson id', () => {
    const r = parseRoute('/courses/c007/c007-l013b', '');
    expect(r).toEqual({ name: 'lesson', id: 'c007', lessonId: 'c007-l013b' });
    expect(routePath(r)).toBe('/courses/c007/c007-l013b');
  });
  it('legacy /courses/ params still work', () => {
    expect(parseRoute('/courses/', '?q=x')).toEqual({ name: 'search', q: 'x' });
    expect(parseRoute('/courses/', '?teacher=yon-yi')).toEqual({ name: 'teacher', slug: 'yon-yi' });
  });
});

// P-16 — search cleans U+200B and lowercases; display text is never mutated here.
describe('P-16 search cleaning', () => {
  it('removes U+200B and lowercases for comparison', () => {
    expect(cleanForSearch('A\u200BB c')).toBe('ab c');
  });
});

// P-15 — backup import rejects a backup from another app.
describe('P-15 backup app guard', () => {
  it('round-trips a learn-app backup and rejects a foreign one', async () => {
    resetDbForTests();
    const empty = await exportBackup();
    expect(empty.app).toBe('learn-app');
    await importBackup(empty); // own backup imports fine
    await expect(importBackup({ ...(empty as Backup), app: 'vacana-app' as never })).rejects.toThrow(/learn-app/);
  });
});

// P-16 — no result → hand-off link to Pitaka; Library only while LIBRARY_PUBLIC is true.
// (change protected: P-16, 19 Dec). The Pitaka row in More follows the same rule.
describe('P-16 hand-off links', () => {
  it('config: Library is not public, Pitaka has a committed default, Vacana is gone', () => {
    expect(LIBRARY_PUBLIC).toBe(false);
    expect(DEFAULT_PITAKA_BASE_URL).toBe('https://pitaka.84000.digital');
    expect(resolvePitakaBase('')).toBe(DEFAULT_PITAKA_BASE_URL);
    expect(resolvePitakaBase(undefined)).toBe(DEFAULT_PITAKA_BASE_URL);
    expect(resolvePitakaBase(' https://example.test/ ')).toBe('https://example.test');
    expect(PITAKA_BASE_URL).not.toBe('');
    expect(Object.keys(config).some((k) => /vacana/i.test(k))).toBe(false);
  });
  it('search with no result: Pitaka link only; Library link only when public', () => {
    for (const lang of ['km', 'en'] as const) {
      const off = searchHandoffHtml(lang, false);
      expect(off).toContain('data-handoff="pitaka"');
      expect(off).toContain(`${t('PITAKA', lang)} ↗`);
      expect(off).not.toContain('data-handoff="library"');
      expect(off).not.toMatch(/vacan/i);
      const on = searchHandoffHtml(lang, true);
      expect(on).toContain('data-handoff="pitaka"');
      expect(on).toContain('data-handoff="library"');
    }
  });
  it('More «កម្មវិធី» list: Pitaka row without subtitle; Library row only when public', () => {
    for (const lang of ['km', 'en'] as const) {
      const off = moreView(lang, '1', false);
      expect(off).toContain(`<span>${t('PITAKA', lang)}</span><span class="muted small">↗</span>`);
      expect(off).not.toContain('data-handoff="library"');
      expect(off).not.toContain('កំពុងសាកល្បង');
      expect(off).not.toContain('In testing');
      expect(off).not.toMatch(/vacan/i);
      expect(moreView(lang, '1', true)).toContain('data-handoff="library"');
    }
    // the section heading stays when the list is a single row
    expect(moreView('km', '1', false)).toContain(`<h2>${t('APPS', 'km')}</h2>`);
    // the default follows the flag
    expect(moreView('km')).toBe(moreView('km', '1', LIBRARY_PUBLIC));
  });
  it('the app names: km is «បិដក ឌីជីថល», en is Pitaka Digital, neither says Vacana', () => {
    expect(t('PITAKA', 'km')).toBe('បិដក ឌីជីថល');
    expect(t('PITAKA', 'en')).toBe('Pitaka Digital');
  });
});
