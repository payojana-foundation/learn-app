/**
 * Contract (LEARN-FB-1): P-07 /feedback route, P-09 More tab for it.
 * /feedback = the More screen with the feedback form already open; /more stays collapsed.
 */
import { describe, it, expect } from 'vitest';
import { parseRoute, routePath, tabForRoute } from '../../router';
import { moreView } from '../../ui/views';

describe('P-07 /feedback route', () => {
  it('parses and round-trips', () => {
    expect(parseRoute('/feedback', '')).toEqual({ name: 'feedback' });
    expect(parseRoute('/feedback/', '')).toEqual({ name: 'feedback' });
    expect(routePath({ name: 'feedback' })).toBe('/feedback');
    expect(parseRoute('/feedback/x', '')).toEqual({ name: 'notfound' });
  });

  it('/more is unchanged', () => {
    expect(parseRoute('/more', '')).toEqual({ name: 'more' });
    expect(routePath({ name: 'more' })).toBe('/more');
  });

  it('P-09: /feedback shows the More tab active', () => {
    expect(tabForRoute({ name: 'feedback' })).toBe('more');
    expect(tabForRoute({ name: 'more' })).toBe('more');
  });
});

describe('feedback form state in the More view', () => {
  for (const lang of ['km', 'en'] as const) {
    it(`/more collapsed, /feedback open (${lang})`, () => {
      const closed = moreView(lang);
      expect(closed).toContain('aria-expanded="false"');
      expect(closed).toMatch(/id="feedback-form"[^>]*\shidden>/);
      const open = moreView(lang, '1', undefined, true);
      expect(open).toContain('aria-expanded="true"');
      expect(open).not.toMatch(/id="feedback-form"[^>]*\shidden>/);
      expect(open).not.toContain('autofocus');
    });
  }
});
