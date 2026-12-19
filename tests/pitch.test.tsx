import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { pickFormat, pickCases, clientIntro, clamp, companyOf, validToken, imageUrlFor, imageType, imageSize, safeOrigin, assetName, buildPitch } from '../src/lib/autopilot/pitch';
import { readLeadForm } from '../src/lib/autopilot/defaults';
import { buildMime } from '../src/lib/autopilot/mail';
import { leadEmailText } from '../src/lib/autopilot/apply';
import { PDFDocument } from 'pdf-lib';
import { renderCard, renderOnePagerPng, pngToA4Pdf, withImages } from '../src/lib/autopilot/pitch-render';

const SITE = 'https://thenoskshade.netlify.app';

describe('which format each client gets', () => {
  it('a brief with an email gets the one-pager, without an email the pitch page', () => {
    expect(pickFormat({ kind: 'Brief from your site', contact_method: 'email' })).toMatchObject({ fmt: 0, chosen: false });
    expect(pickFormat({ kind: 'Brief from your site', contact_method: 'manual' })).toMatchObject({ fmt: 1, chosen: false });
  });
  it('founders who just raised, and feed leads, get the card', () => {
    expect(pickFormat({ kind: 'Just raised money' }).fmt).toBe(2);
    expect(pickFormat({ kind: 'Possible client' }).fmt).toBe(2);
    expect(pickFormat({ kind: 'Something new' }).fmt).toBe(2);
  });
  it('every pick comes with a reason, and your own pick wins', () => {
    for (const k of ['Brief from your site', 'Just raised money', 'Possible client', '']) expect(pickFormat({ kind: k }).reason.length).toBeGreaterThan(20);
    expect(pickFormat({ kind: 'Just raised money', fmt: 0 })).toEqual({ fmt: 0, reason: 'You chose this.', chosen: true });
    expect(pickFormat({ kind: 'Just raised money', fmt: 7 }).chosen).toBe(false);
    expect(pickFormat({ kind: 'Just raised money', fmt: null }).chosen).toBe(false);
  });
});

describe('which case studies go on it', () => {
  const cases = [
    { slug: 'hillcross', title: 'HillCross Website', description: 'Admissions for a college', kind: 'Edtech · Website', image: '/assets/a.jpg', url: '' },
    { slug: 'koynx', title: 'KOYNX', description: 'Savings and payments app', kind: 'Fintech · Mobile', image: '/assets/b.jpg', url: '' },
    { slug: 'heat', title: 'HeatBud', description: 'Heat alerts', kind: 'Health · PWA', image: '/assets/c.jpg', url: '' },
  ];
  it('closest by shared words, your linked case study first, ties keep your order', () => {
    expect(pickCases({ name: 'Paylite', why: 'Building a payments and savings app' }, cases, 2).map((c) => c.slug)).toEqual(['koynx', 'hillcross']);
    expect(pickCases({ name: 'Paylite', why: 'payments', case_study_slug: 'heat' }, cases, 1)[0].slug).toBe('heat');
    expect(pickCases({}, cases, 3).map((c) => c.slug)).toEqual(['hillcross', 'koynx', 'heat']);
  });
});

describe('the words on it', () => {
  it('uses the message you approved, not your private notes, and drops "Hi Name,"', () => {
    expect(clientIntro('Hi Ada, congrats on the raise. I design fintech products.\n\nSecond paragraph.', [])).toBe('Congrats on the raise. I design fintech products.');
    expect(clientIntro('', [{ kind: 'Fintech · Mobile' }, { kind: 'Edtech · Web' }])).toBe('I design fintech and edtech products, from the first flows to screens your developers can build.');
  });
  it('fits the layout', () => {
    expect(clamp('one two three four five', 12)).toBe('one two…');
    expect(clamp('short', 12)).toBe('short');
    expect(companyOf('Acme · Seed round')).toBe('Acme');
    expect(companyOf('')).toBe('your team');
  });
  it('builds from your facts only', () => {
    const d = buildPitch({ lead: { name: 'Acme · Seed', msg: 'Hi Acme, I can help with onboarding.' }, cases: [], steps: [{ name: 'Discover', desc: 'Goals' }], who: 'Philip Nosike, Product Designer', site: SITE + '/', email: 'thenoskshade@gmail.com', linkedin: 'https://www.linkedin.com/in/philipnosike/', now: new Date('2026-12-19T10:00:00Z') });
    expect(d).toMatchObject({ company: 'Acme', intro: 'I can help with onboarding.', date: '19 December 2026', contact: { site: 'thenoskshade.netlify.app', linkedin: 'linkedin.com/in/philipnosike' } });
  });
});

describe('pitch links and pictures stay safe', () => {
  it('a link code is exactly 32 URL-safe characters', () => {
    expect(validToken('a'.repeat(32))).toBe(true);
    for (const bad of ['a'.repeat(31), 'a'.repeat(33), "'; drop table x;--aaaaaaaaaaaaaaa", '../'.repeat(11), null, 5]) expect(validToken(bad)).toBe(false);
  });
  it('only your own /assets pictures are read, from your own site, as JPEG or PNG', () => {
    expect(imageUrlFor('/assets/kx-a01.webp', SITE)).toBe(SITE + '/assets/kx-a01.jpg');
    expect(imageUrlFor('https://evil.test/assets/x.jpg', SITE)).toBe(SITE + '/assets/x.jpg'); // the other host is dropped
    for (const bad of ['', '/etc/passwd', '/assets/../secrets.png', '/assets/x.svg', 'http://169.254.169.254/latest']) expect(imageUrlFor(bad, SITE)).toBeNull();
  });
  it('checks the real bytes, not the name', () => {
    const jpg = new Uint8Array(fs.readFileSync(path.join('public/assets/hb-cover.jpg')));
    expect(imageType(jpg)).toBe('image/jpeg');
    expect(imageSize(jpg)?.w).toBeGreaterThan(100);
    expect(imageType(new TextEncoder().encode('<svg onload=alert(1)>'))).toBeNull();
  });
  it('a made-up Host header can never point the server elsewhere', () => {
    expect(safeOrigin('deploy-preview-3--thenoskshade.netlify.app', 'https', SITE)).toBe('https://deploy-preview-3--thenoskshade.netlify.app');
    expect(safeOrigin('thenoskshade.netlify.app.evil.test', 'https', SITE)).toBe(SITE);
    expect(safeOrigin('localhost:3000', 'http', SITE)).toBe(SITE);
    expect(safeOrigin('localhost:3000', 'http', SITE, true)).toBe('http://localhost:3000');
    expect(safeOrigin(null, null, SITE)).toBe(SITE);
  });
  it('file names have no odd characters', () => {
    expect(assetName('Acme "Inc" / ../', 'onepager', 'pdf')).toBe('philip-nosike-one-pager-for-acme-inc.pdf');
  });
});

describe('the client page form only changes its own fields', () => {
  const form = (o: Record<string, string>) => { const m = new Map(Object.entries(o)); return { get: (k: string) => m.get(k), has: (k: string) => m.has(k) }; };
  it('ignores privileged fields sent with the form', () => {
    const extra = { pitch_token: 'A'.repeat(32), pitch_on: 'true', contact: 'attacker@evil.test', contact_method: 'email', send_state: 'sent', status: 'sent', role: 'admin', isAdmin: 'true', id: 'x' };
    expect(readLeadForm('format', form({ fmt: '1', ...extra }))).toEqual({ fmt: 1 });
    expect(readLeadForm('format', form({ fmt: 'auto', ...extra }))).toEqual({ fmt: null });
    expect(readLeadForm('format', form({ fmt: '99' }))).toEqual({ fmt: 2 });
    expect(readLeadForm('save', form({ msg: 'm', notes: 'n', ...extra }))).toEqual({ msg: 'm', notes: 'n' });
    expect(readLeadForm('save', form({ msg: 'x'.repeat(5000), chan: '1' }))).toEqual({ msg: 'x'.repeat(2000), notes: '', chan: 1 });
  });
});

describe('the email', () => {
  it('attaches the card as a PNG and the one-pager as a PDF', () => {
    const png = buildMime({ to: 'ada@acme.test', subject: 's', text: 't', attachment: { name: 'card.png', bytes: new Uint8Array([1, 2]), type: 'image/png' } }, 'B');
    expect(png).toContain('Content-Type: image/png; name="card.png"');
    const pdf = buildMime({ to: 'ada@acme.test', subject: 's', text: 't', attachment: { name: 'x.pdf', bytes: new Uint8Array([1]), type: 'text/html' as never } }, 'B');
    expect(pdf).toContain('Content-Type: application/pdf;');
    expect(pdf).not.toContain('text/html;');
  });
  it('carries the pitch page link when that is the format', () => {
    const t = leadEmailText({ msg: 'Hi', siteUrl: SITE, pitchUrl: SITE + '/p/' + 'a'.repeat(32), signature: 'P', cold: false, postalAddress: '' });
    expect(t).toContain('A page I put together for you: ' + SITE + '/p/');
  });
});

describe('drawing the one-pager and the card', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('draws real photos into a 1080x1350 card, an A4 page and a one-page PDF', async () => {
    // Pictures come from the files in public/, served as the site would.
    vi.stubGlobal('fetch', async (u: string) => {
      const p = path.join('public', new URL(u).pathname);
      return fs.existsSync(p) ? new Response(fs.readFileSync(p)) : new Response('no', { status: 404 });
    });
    const cases = [
      { slug: 'koynx', title: 'KOYNX', description: 'Three surfaces', kind: 'Fintech · Mobile', image: '/assets/koynx-cover-hero.webp', url: SITE },
      { slug: 'missing', title: 'Missing', description: 'No picture', kind: 'X', image: '/assets/nope.webp', url: SITE },
      { slug: 'bb', title: 'BlissBill', description: 'Bills', kind: 'Fintech · Mobile', image: '/assets/bb-cover.webp', url: SITE },
    ];
    const withPics = await withImages(cases, SITE, 3);
    expect(withPics.map((c) => c.slug)).toEqual(['koynx', 'bb']); // the one without a picture is left out
    expect(withPics[0].image.startsWith('data:image/jpeg;base64,')).toBe(true);
    const d = buildPitch({ lead: { name: 'Acme', msg: 'Hi Acme, hello.' }, cases: withPics, steps: [{ name: 'Discover', desc: 'Goals' }], who: 'Philip Nosike, Product Designer', site: SITE, email: 'thenoskshade@gmail.com', linkedin: '' });
    const card = await renderCard(d), page = await renderOnePagerPng(d);
    expect(imageSize(card)).toEqual({ w: 1080, h: 1350 });
    expect(imageSize(page)).toEqual({ w: 1240, h: 1754 });
    const bytes = await pngToA4Pdf(page, 'Product design for Acme');
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(Math.round(doc.getPage(0).getWidth())).toBe(595); // A4
  }, 60_000);
});
