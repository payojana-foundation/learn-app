import { describe, it, expect } from 'vitest';
import { courseCard } from './views';
import { STRINGS } from '../strings';
import type { CatalogCourse } from '../data/catalog';

// bulk-10 item 2: the course card shows no "R2" tag, and the audio tag is a translated string.
const cc = (over: Partial<CatalogCourse> = {}): CatalogCourse => ({
  id: 'c001', provisional: false, title_km: 'x', title_en: null, teacher: 't', teacher_slug: 't',
  topics: [], lesson_count: 1, media_kinds: ['r2'], ...over,
});

describe('course card tags (bulk-10 item 2)', () => {
  it('no R2 tag in either language', () => {
    expect(courseCard(cc(), undefined, {}, 'km')).not.toContain('<span>R2</span>');
    expect(courseCard(cc(), undefined, {}, 'en')).not.toContain('<span>R2</span>');
  });
  it('audio tag uses the AUDIO string: km and en', () => {
    expect(courseCard(cc(), undefined, {}, 'km')).toContain(`<span>♪ ${STRINGS.AUDIO.km}</span>`);
    expect(courseCard(cc(), undefined, {}, 'en')).toContain('<span>♪ audio</span>');
    expect(courseCard(cc(), undefined, {}, 'km')).not.toContain('♪ audio');
  });
  it('no audio tag without r2 media; video and ongoing tags unchanged', () => {
    expect(courseCard(cc({ media_kinds: [] }), undefined, {}, 'km')).not.toContain('♪');
    const v = courseCard(cc({ has_video: true, ongoing: true }), undefined, {}, 'en');
    expect(v).toContain('<span class="vmark">▶ video</span>');
    expect(v).toContain('<span class="ongoing">Ongoing</span>');
  });
});
