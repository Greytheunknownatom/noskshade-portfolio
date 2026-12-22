import { describe, it, expect } from 'vitest';
import services from '../content/services.json';
import { SEQ, raiseUsd, companySize, moneyLabel, nextStep, dueAfter, siteFindings, websiteFromArticle, offerFor, stepTemplate, cleanDrafts, cleanWebsite, readStepForm } from '../src/lib/autopilot/sequence';
import { contactInPost, peopleSearches, followUpNote } from '../src/lib/autopilot/contacts';
import { parseHnPost } from '../src/lib/autopilot/jobsearch';
import { findApplyEmail, unfitReason } from '../src/lib/autopilot/apply';
import { openToNigeria } from '../src/lib/autopilot/jobsearch';

const SITE = 'https://thenoskshade.netlify.app';
const day = 86400_000;

describe('small or big company', () => {
  it('reads the raise from the news line', () => {
    expect(raiseUsd('Freebuff raises $15M for free AI tools')).toBe(15_000_000);
    expect(raiseUsd('raised $24.5 million')).toBe(24_500_000);
    expect(raiseUsd('ClickHouse valued at $25B')).toBe(25_000_000_000);
    expect(raiseUsd('no money here')).toBeNull();
    expect(moneyLabel(24_500_000)).toBe('$24.5M');
  });
  it('$50M or more is a bigger company; unknown counts as smaller', () => {
    expect(companySize({ signal: 'raises $15M' })).toBe('small');
    expect(companySize({ signal: 'raises $50M' })).toBe('big');
    expect(companySize({ signal: 'new office' })).toBe('small');
  });
});

describe('the four steps, in order and spaced out', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  it('starts at step 1, now', () => expect(nextStep({ seq_step: 0 }, now)).toMatchObject({ n: 1, ready: true }));
  it('waits until the next step is due', () => {
    const x = nextStep({ seq_step: 1, seq_next_at: new Date(now.getTime() + 2 * day).toISOString() }, now);
    expect(x).toMatchObject({ n: 2, ready: false });
  });
  it('stops after a reply, an opt-out (skipped) or step 4', () => {
    expect(nextStep({ seq_step: 1, seq_stopped: 'They replied' }, now).n).toBeNull();
    expect(nextStep({ seq_step: 1, status: 'skipped' }, now).n).toBeNull();
    expect(nextStep({ seq_step: 4 }, now).n).toBeNull();
    expect(nextStep({ seq_step: 99 }, now).n).toBeNull();
  });
  it('days 3, 7 and 14 from the first step, never closer than 2 days', () => {
    expect(dueAfter(1, now, now)!.getTime()).toBe(now.getTime() + 3 * day);
    expect(dueAfter(2, now, now)!.getTime()).toBe(now.getTime() + 7 * day);
    expect(dueAfter(3, now, now)!.getTime()).toBe(now.getTime() + 14 * day);
    expect(dueAfter(4, now, now)).toBeNull();
    const late = new Date(now.getTime() + 13 * day); // step 3 sent late: step 4 still waits 2 days
    expect(dueAfter(3, now, late)!.getTime()).toBe(late.getTime() + 2 * day);
    expect(SEQ.map((s) => s.n)).toEqual([1, 2, 3, 4]);
  });
});

describe('what each step says', () => {
  const ctx = { name: 'Freebuff', signal: 'Freebuff raises $15M for free AI tools paid by ads', size: 'small' as const, website: 'https://freebuff.example', findings: ['The home page has no mobile viewport setting.'], caseTitle: 'KOYNX', caseUrl: SITE + '/work/koynx', firstName: 'Philip', siteUrl: SITE, offer: offerFor('small', services as never) };
  it('uses only facts given: their news, their site, your case study and your Services offers', () => {
    const all = [1, 2, 3, 4].map((n) => stepTemplate(n, ctx));
    expect(all[0].email).toContain('Freebuff raises $15M');
    expect(all[0].email).not.toMatch(/case study|\$\d+ (fee|price)/i); // step 1 doesn't pitch
    expect(all[1].email).toContain('no mobile viewport');
    expect(all[2].email).toContain('intro card');
    expect(all[2].email).toContain(SITE + '/work/koynx');
    expect(all[2].email).toContain('Spark');
    expect(stepTemplate(3, { ...ctx, size: 'big', offer: offerFor('big', services as never) }).email).toContain('one-pager');
    expect(stepTemplate(3, { ...ctx, size: 'big', offer: offerFor('big', services as never) }).email).toContain('Design review + fixes');
    for (const d of all) {
      expect(d.dm.length).toBeLessThan(400);
      expect(d.email + d.dm).not.toMatch(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i); // never an email address
    }
  });
  it('step 2 without a website promises no notes it does not have', () => {
    const d = stepTemplate(2, { ...ctx, website: undefined, findings: [] });
    expect(d.email).not.toContain('stood out');
  });
});

describe('notes on their website are measured, not guessed', () => {
  it('finds missing basics', () => {
    const f = siteFindings('<html><head><title>Acme</title></head><body><img src=a><img src=b><a href="/x">More</a></body></html>', 500, 2000);
    expect(f.length).toBe(3);
    expect(f[0]).toMatch(/viewport/);
  });
  it('says nothing about a page that has them all', () => {
    const ok = '<html><head><title>Acme</title><meta name="viewport" content="width=device-width"><meta name="description" content="Acme helps teams ship faster and better."><meta property="og:image" content="x"></head><body><img alt="Logo" src=a><a href="/s">Get started</a></body></html>';
    expect(siteFindings(ok, 400, 3000)).toEqual([]);
  });
  it('finds their site in the news article, not the news site or social links', () => {
    const html = '<a href="https://techcrunch.com/x">TC</a><a href="https://twitter.com/freebuff">X</a><a href="https://www.freebuff.ai/?utm=tc">Freebuff</a>';
    expect(websiteFromArticle(html, 'Freebuff')).toBe('https://www.freebuff.ai');
    expect(websiteFromArticle(html, 'Zz')).toBeNull();
  });
});

describe('forms only change their own fields', () => {
  const form = (o: Record<string, string>) => ({ get: (k: string) => o[k] });
  it('a step draft keeps the step number and three text fields only', () => {
    const r = readStepForm(form({ n: '2', subject: 'Hi\r\nBcc: evil@x.test', email: 'e', dm: 'd', seq_step: '4', role: 'admin', contact: 'attacker@evil.test' }));
    expect(r).toEqual({ n: 2, draft: { subject: 'Hi Bcc: evil@x.test', email: 'e', dm: 'd' } });
    expect(readStepForm(form({ n: '5', email: 'x' }))).toBeNull();
    expect(readStepForm(form({ n: '1.5' }))).toBeNull();
  });
  it('saved drafts are only steps 1 to 4 with three fields each', () => {
    expect(cleanDrafts({ 1: { subject: 'a', email: 'b', dm: 'c', role: 'admin' }, 9: { email: 'x' }, __proto__: { x: 1 } })).toEqual({ 1: { subject: 'a', email: 'b', dm: 'c' } });
    expect(cleanDrafts('nope')).toEqual({});
    expect(cleanDrafts([1, 2])).toEqual({});
  });
  it('a website must be https on a public address', () => {
    expect(cleanWebsite('freebuff.ai')).toBe('https://freebuff.ai');
    expect(cleanWebsite('https://Freebuff.ai/')).toBe('https://freebuff.ai');
    for (const bad of ['http://freebuff.ai', 'https://localhost', 'https://127.0.0.1', 'https://169.254.169.254/latest', 'javascript:alert(1)', 'https://user:pw@x.com', 'https://x.com:8443', 'ftp://x.com']) expect(cleanWebsite(bad)).toBeNull();
  });
});

describe('a person to follow up with after you apply', () => {
  it('finds a named person in the job post', () => {
    expect(contactInPost('You will report to Ada Obi, our Head of Design, and work with engineers.')).toMatchObject({ name: 'Ada Obi', title: 'Head of Design' });
    expect(contactInPost('Our Head of Design, Tunde Bakare leads the team.')).toMatchObject({ name: 'Tunde Bakare', title: 'Head of Design' });
    expect(contactInPost('You will work closely with Mei Lin (Design Lead) on our app.')).toMatchObject({ name: 'Mei Lin', title: 'Design Lead' });
  });
  it('names nobody when the post names nobody', () => {
    expect(contactInPost('You will report to the Head of Design and join a remote team.')).toBeNull();
    expect(contactInPost('')).toBeNull();
  });
  it('gives searches, never a guessed email', () => {
    const s = peopleSearches('Acme <script>', 'job');
    expect(s[0].url).toMatch(/^https:\/\/www\.linkedin\.com\/search\/results\/people\/\?keywords=/);
    expect(s.map((x) => x.url).join(' ')).not.toMatch(/[<>@]|%3C|%3E|%40/i);
    expect(peopleSearches('', 'founder')).toEqual([]);
  });
  it('the note is 3 lines with the role and your closest work', () => {
    const n = followUpNote({ title: 'Product Designer', company: 'Acme', contactName: 'Ada Obi', caseTitle: 'KOYNX', caseUrl: SITE + '/work/koynx', siteUrl: SITE, firstName: 'Philip' });
    expect(n.split('\n')).toHaveLength(3);
    expect(n).toMatch(/^Hi Ada,/);
    expect(n).toContain('Product Designer role at Acme');
    expect(n).toContain(SITE + '/work/koynx');
  });
});

describe('Hacker News hiring posts', () => {
  const post = (text: string) => ({ id: 42, created_at_i: 1766000000, text });
  it('keeps a remote, worldwide design role and its apply email', () => {
    const j = parseHnPost(post('Acme | Senior Product Designer | REMOTE (Worldwide) | Full-time<p>We build payments for Africa.<p>Apply: email jobs&#x40;acme.io with your portfolio'))!;
    expect(j).toMatchObject({ company: 'Acme', title: 'Senior Product Designer', board: 'Hacker News', url: 'https://news.ycombinator.com/item?id=42' });
    expect(openToNigeria(j.location)).toBe(true);
    expect(unfitReason({ title: j.title, location: j.location, type: j.type, text: j.text })).toBeFalsy();
    expect(findApplyEmail(j.text)).toBe('jobs@acme.io');
  });
  it('drops engineering-only, on-site and US-only posts', () => {
    expect(parseHnPost(post('Acme | Backend Engineer | REMOTE | Full-time<p>Go and Postgres'))).toBeNull();
    expect(parseHnPost(post('Acme | Product Designer | San Francisco, ONSITE<p>x'))).toBeNull();
    const us = parseHnPost(post('Acme | Product Designer | REMOTE (US only)<p>x'))!;
    expect(!openToNigeria(us.location) || !!unfitReason({ title: us.title, location: us.location, type: us.type, text: us.text })).toBe(true);
  });
});
