// LEARN (lesson 13): unit tests check one small piece of logic at a time. Run them with: npm test
import { describe, it, expect } from 'vitest';
import services from '../content/services.json';
import { estimate, type ServicesData } from '../src/lib/services';
import { pickCase, safeUrl, safeNext } from '../src/lib/admin/sanitize';
import { split, storyFor } from '../src/components/story/hall.js';

const d = services as unknown as ServicesData;

describe('price estimate', () => {
  it('gives a range and a timeline for a website', () => {
    const e = estimate(d, { type: 'website', size: 's', extras: [], process: '', team: '' })!;
    expect(e.totalWeeks).toBeGreaterThan(0);
    expect(e.high.NGN).toBeGreaterThan(e.low.NGN);
    expect(e.high.USD).toBeGreaterThan(e.low.USD);
  });
  it('costs more when the project is bigger', () => {
    const small = estimate(d, { type: 'webapp', size: 's', extras: [], process: '', team: '' })!;
    const large = estimate(d, { type: 'webapp', size: 'l', extras: [], process: '', team: '' })!;
    expect(large.low.NGN).toBeGreaterThan(small.low.NGN);
  });
  it('returns nothing until a project type is picked', () => {
    expect(estimate(d, { type: '', size: 'm', extras: [], process: '', team: '' })).toBeNull();
  });
});

describe('allow-list for case study saves (mass assignment)', () => {
  it('drops fields the editor is not allowed to set', () => {
    const c = pickCase({ slug: 'x', title: 'T', role: 'admin', isAdmin: true, user_id: 'abc', card: { custom: true, evil: 1 }, brief: { problem: 'p', plan: 'pro' } }) as any;
    expect(c.role).toBeUndefined();
    expect(c.isAdmin).toBeUndefined();
    expect(c.user_id).toBeUndefined();
    expect(c.card.evil).toBeUndefined();
    expect(c.brief.plan).toBeUndefined();
    expect(c.brief.problem).toBe('p');
  });
  it('only accepts real image links', () => {
    expect(safeUrl('https://x.supabase.co/a.webp')).toBe('https://x.supabase.co/a.webp');
    expect(safeUrl('/assets/a.webp')).toBe('/assets/a.webp');
    expect(safeUrl('javascript:alert(1)')).toBe('');
    expect(safeUrl('"><script>')).toBe('');
  });
  it('limits text length and forces a valid status', () => {
    const c = pickCase({ title: 'a'.repeat(5000), status: 'hacked' });
    expect(c.title.length).toBe(160);
    expect(c.status).toBe('draft');
  });
});

describe('story mode', () => {
  it('splits a sentence into a headline and the rest', () => {
    expect(split('Short headline. And the rest.')).toEqual(['Short headline.', 'And the rest.']);
  });
  it('builds a story for any case study', () => {
    const s = storyFor({ name: 'Test App', kind: 'Fintech', href: '/work/t', screens: [{ src: '/a.webp', t: 'Home' }], problem: 'A problem. More.', result: 'It worked.' });
    expect(s.CH.length).toBeGreaterThanOrEqual(3);
    expect(s.CH.at(-1)?.x).toContain('/work/t');
  });
});

describe('redirects only go to our own admin pages (open redirect)', () => {
  it('keeps admin paths', () => {
    expect(safeNext('/admin')).toBe('/admin');
    expect(safeNext('/admin/cases/heatsafe?saved=1')).toBe('/admin/cases/heatsafe?saved=1');
  });
  it('refuses everything else', () => {
    for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', '/admin//evil.com', '/administrator', '/admin/../x', 'javascript:alert(1)', '/', '', null, 42])
      expect(safeNext(bad)).toBe('/admin');
  });
});

describe('case study live link', () => {
  it('keeps only full https links and drops privileged extras', async () => {
    const { pickCase } = await import('../src/lib/admin/sanitize');
    expect(pickCase({ card: { live: 'https://web.eatfootball.club' } }).card.live).toBe('https://web.eatfootball.club');
    for (const bad of ['javascript:alert(1)', '/work/x', 'http://insecure.test', '//evil.test', 'https://a.test/"onload="x'])
      expect(pickCase({ card: { live: bad } }).card.live).toBeUndefined();
    const c = pickCase({ role: 'admin', isAdmin: true, owner_id: 'x', card: { live: 'https://ok.test', role: 'admin' } }) as unknown as Record<string, any>;
    expect(c.role).toBeUndefined(); expect(c.isAdmin).toBeUndefined(); expect(c.owner_id).toBeUndefined(); expect(c.card.role).toBeUndefined();
  });
});
