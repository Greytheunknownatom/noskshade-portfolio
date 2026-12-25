// Round 4 checks: better fit (no graphic or engineering-design roles), the new boards, Opportunities,
// the client brief, and that forms and settings still ignore fields they don't own.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { rolesOf, scoreJob, splitTitle, isLearnRole, learnScore, READERS, LEARN_READERS, BOARDS, PROGRAMS, type FoundJob } from '../src/lib/autopilot/jobsearch';
import { leadBrief, leadState, MIN_LEAD_FIT } from '../src/lib/autopilot/leadbrief';
import { readJobsForm, mergeSettings, DEFAULT_SETTINGS, BOARD_IDS } from '../src/lib/autopilot/defaults';

describe('fit: the jobs Philip saw that he does not apply for', () => {
  it('graphic, motion and social roles count only as Graphic / motion (off by default)', () => {
    for (const t of ['Graphic Designer', 'Senior Graphic Designer (Freelance – Landing Pages & Web)', 'Ecommerce Graphic Designer', 'Visual and Motion Designer', 'Social & Motion Brand Designer', 'Staff Motion Designer, Design Innovation', 'Creative Strategist & Graphic Designer (DTC /CPG) - Eastern Europe', 'Digital Designer'])
      expect(rolesOf(t)).toEqual(['visual']);
    expect(DEFAULT_SETTINGS.roles.visual).toBe(false);
  });
  it('engineering "design" roles are dropped entirely', () => {
    for (const t of ['Aerospace Design Lead - Machined Parts and GD&T', 'Automotive Design Lead, Machined Parts and GD&T', '2D UI Motion Designer / Spine Animator'])
      expect(rolesOf(t)).toEqual([]);
  });
  it('his real roles still count', () => {
    expect(rolesOf('Product Designer, AI Automations and Events')).toContain('product');
    expect(rolesOf('UI/UX Designer, wealth dashboard')).toContain('product');
    expect(rolesOf('Senior Brand Designer')).toContain('brand');
    expect(rolesOf('Brand Identity Designer')).toContain('brand');
    expect(rolesOf('Website Designer (Nigeria)')).toContain('brand');
    expect(rolesOf('UX Designer - Design systems')).toEqual(expect.arrayContaining(['product', 'systems']));
    expect(rolesOf('Motion UI/UX Designer')).toContain('product'); // names UX work, so it keeps its product match
  });
  it('scores product above brand above graphic, and fintech/dashboard work higher', () => {
    const j = (title: string, roles: FoundJob['roles'], text = ''): FoundJob => ({ title, company: 'X', url: 'https://x.test', board: 'T', location: 'Worldwide', level: 'mid', roles, type: '', salary: '', posted: 0, text });
    const sk = DEFAULT_SETTINGS.skills;
    const product = scoreJob(j('Product Designer', ['product']), sk), brand = scoreJob(j('Brand Designer', ['brand']), sk), graphic = scoreJob(j('Graphic Designer', ['visual']), sk);
    expect(product).toBeGreaterThan(brand); expect(brand).toBeGreaterThan(graphic);
    expect(scoreJob(j('Product Designer', ['product'], 'fintech admin dashboard'), sk)).toBeGreaterThan(product);
    expect(scoreJob(j('Staff Product Designer', ['product', 'systems']), sk)).toBeLessThan(product);
  });
});

describe('board list', () => {
  it('We Work Remotely is off by default (paid plan to apply); the new boards are on', () => {
    expect(DEFAULT_SETTINGS.boards.wwr).toBe(false);
    for (const b of ['rwfa', 'workingnomads', 'jooble'] as const) expect(DEFAULT_SETTINGS.boards[b]).toBe(true);
    expect(BOARDS.map((b) => b.id).sort()).toEqual([...BOARD_IDS].sort());
  });
  it('a saved setting keeps its value; new boards come in switched on', () => {
    const m = mergeSettings({ boards: { wwr: false, himalayas: true } } as never);
    expect(m.boards.rwfa).toBe(true); expect(m.boards.wwr).toBe(false); expect(m.learn).toBe(true);
  });
});

describe('new boards are read correctly', () => {
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.JOOBLE_API_KEY; });
  it('splits "Title at Company"', () => {
    expect(splitTitle('Product Designer at SafetyWing')).toEqual({ title: 'Product Designer', company: 'SafetyWing' });
    expect(splitTitle('Acme: UX Designer')).toEqual({ title: 'UX Designer', company: 'Acme' });
    expect(splitTitle('UX Designer', 'Beta')).toEqual({ title: 'UX Designer', company: 'Beta' });
  });
  it('Real Work From Anywhere and Working Nomads', async () => {
    vi.stubGlobal('fetch', async (u: string) => {
      if (String(u).includes('realworkfromanywhere')) return new Response(`<rss><channel><item><title>Product Designer at SafetyWing</title><link>https://realworkfromanywhere.com/jobs/product-designer-safetywing-2481</link><pubDate>Mon, 21 Dec 2026 10:00:00 +0000</pubDate><description><![CDATA[<p>Figma</p>]]></description></item></channel></rss>`);
      return new Response(JSON.stringify([{ url: 'https://www.workingnomads.com/jobs/ux', title: 'UX Designer', description: 'x', company_name: 'Nomad Co', category_name: 'Design', tags: ['figma'], location: 'Anywhere', pub_date: '2026-12-20T10:00:00' }, { url: 'https://www.workingnomads.com/jobs/acct', title: 'Accountant', category_name: 'Finance', location: 'Anywhere' }]));
    });
    const r = await READERS.rwfa(['product']);
    expect(r[0]).toMatchObject({ title: 'Product Designer', company: 'SafetyWing', board: 'Real Work From Anywhere', roles: ['product'] });
    const w = await READERS.workingnomads(['product']);
    expect(w).toHaveLength(1); expect(w[0]).toMatchObject({ company: 'Nomad Co', location: 'Anywhere' });
  });
  it('Jooble is skipped without a key and keeps only remote jobs with one; the key never shows in an error', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ jobs: [{ title: 'Product Designer', location: 'Remote', snippet: 'Figma', link: 'https://jooble.org/desc/1', company: 'J', updated: '2026-12-20T10:00:00' }, { title: 'UI Designer', location: 'Lagos', snippet: 'on-site', link: 'https://jooble.org/desc/2' }] })));
    vi.stubGlobal('fetch', f);
    expect(await READERS.jooble(['product'])).toEqual([]); expect(f).not.toHaveBeenCalled();
    process.env.JOOBLE_API_KEY = 'secret-key-123';
    const l = await READERS.jooble(['product']);
    expect(l.length).toBeGreaterThan(0); expect(l.length).toBeLessThanOrEqual(6); // at most 6 searches a run
    expect(l.every((x) => x.title === 'Product Designer')).toBe(true);
    expect(l.every((x) => x.url === 'https://jooble.org/desc/1')).toBe(true);
    vi.stubGlobal('fetch', async () => new Response('no', { status: 403 }));
    await expect(READERS.jooble(['product'])).rejects.toThrow(/^jooble 403$/);
  });
});

describe('Opportunities', () => {
  it('keeps beginner software roles and drops the rest', () => {
    for (const t of ['Software Engineering Intern', 'Junior Frontend Developer', 'Graduate Software Engineer', 'Apprentice Software Developer', 'Backend Engineering Internship (Remote)'])
      expect(isLearnRole(t)).toBe(true);
    for (const t of ['Senior Software Engineer', 'Sales Development Intern', 'Product Design Intern', 'Junior Accountant', 'Marketing Intern'])
      expect(isLearnRole(t)).toBe(false);
  });
  it('drops unpaid roles', () => {
    expect(isLearnRole('Software Engineering Intern', 'This is an unpaid internship')).toBe(false);
    expect(isLearnRole('Junior Developer', 'Volunteer role, no compensation')).toBe(false);
  });
  it('ranks paid, worldwide front-end roles first', () => {
    const j = (title: string, text: string, location = 'Worldwide'): FoundJob => ({ title, company: 'X', url: 'u', board: 'T', location, level: 'junior', roles: [], type: '', salary: '', posted: 0, text });
    expect(learnScore(j('Frontend Developer Intern', 'Paid internship, React, mentorship'))).toBeGreaterThan(learnScore(j('Junior Backend Engineer', 'Go', 'Europe')));
  });
  it('has readers and verified programs with official https links', () => {
    expect(LEARN_READERS.map((r) => r.id)).toEqual(expect.arrayContaining(['himalayas', 'remotive', 'rwfa', 'workingnomads']));
    for (const p of PROGRAMS) expect(p.url).toMatch(/^https:\/\//);
  });
});

describe('client brief', () => {
  it('explains the ex-special-forces lead and scores it low, not like a fintech', () => {
    const b = leadBrief({ name: 'Ex-special forces founders', kind: 'Just raised money', signal: 'Ex-special forces founders raise $24.5M to bring military tactics to disasters' });
    expect(b.sector).toBe('public');
    expect(b.need).toMatch(/operations dashboard/);
    expect(b.skipIf).toMatch(/weapons|hardware/);
    expect(b.fit).toBeLessThan(65);
    const f = leadBrief({ name: 'Paystackish', signal: 'Paystackish raises $3M to build payments for Nigerian merchants' });
    expect(f.sector).toBe('fintech'); expect(f.fit).toBeGreaterThan(90);
  });
  it('hardware-only news falls below the bar and is not added', () => {
    expect(leadBrief({ signal: 'Kara raises $8.2M to cool AI chips with lab-grown diamonds' }).fit).toBeLessThan(MIN_LEAD_FIT);
  });
  it('very large rounds get a different pitch (they likely have designers)', () => {
    const b = leadBrief({ signal: 'AI search startup Exa raises $500M at $7B valuation' });
    expect(b.why).toMatch(/design team/); expect(b.stage).toMatch(/Large/);
  });
  it('"pay" in a headline is not mistaken for fintech', () => {
    expect(leadBrief({ signal: 'Freebuff raises $15M as it bets ads can pay for free AI tools' }).sector).toBe('saas');
  });
  it('reaching out: email when there is one, LinkedIn steps when not', () => {
    expect(leadBrief({ signal: 'x', contact_method: 'email' }).reach[0]).toMatch(/Email/);
    expect(leadBrief({ signal: 'x', contact_method: 'manual' }).reach[0]).toMatch(/LinkedIn/);
  });
  it('state follows what you did', () => {
    expect(leadState({}).label).toBe('New');
    expect(leadState({ website: 'https://a.test' }).label).toBe('Researched');
    expect(leadState({ seq_step: 1 }).label).toBe('Reached out');
    expect(leadState({ seq_step: 2 }).label).toBe('Following up');
    expect(leadState({ seq_step: 2, seq_stopped: 'They replied' }).label).toBe('They replied');
    expect(leadState({ status: 'skipped' }).label).toBe('Skipped');
  });
});

describe('settings form still ignores privileged fields', () => {
  it('learn is a plain on/off; boardStats, role and isAdmin from a form are dropped', () => {
    const f = new FormData();
    f.set('learn', 'on'); f.set('role_visual', 'on'); f.set('boardStats', '{"himalayas":{"read":9999}}'); f.set('role', 'admin'); f.set('isAdmin', 'true'); f.set('plan', 'pro');
    const out = readJobsForm(f) as Record<string, unknown>;
    expect(out.learn).toBe(true); expect((out.roles as Record<string, boolean>).visual).toBe(true);
    for (const k of ['boardStats', 'boardRuns', 'role', 'isAdmin', 'plan']) expect(out).not.toHaveProperty(k);
    expect(mergeSettings(out as never).boardStats).toEqual({});
  });
});

import { locationNotStated, boardsIn, rotate } from '../src/lib/autopilot/jobsearch';
describe('wider reach, round 4b', () => {
  it('"Remote" alone counts as not stated; a named region does not', () => {
    for (const l of ['', 'Remote', 'remote · Remote', 'Fully remote', '100% Remote', 'Work from home']) expect(locationNotStated(l)).toBe(true);
    for (const l of ['Remote - US', 'Remote (Europe)', 'USA', 'London', 'Remote, Canada']) expect(locationNotStated(l)).toBe(false);
    expect(DEFAULT_SETTINGS.openUnknown).toBe(true);
  });
  it('finds careers pages in job text, only ones with a public API', () => {
    const t = 'Apply at https://boards.greenhouse.io/acme/jobs/123 or https://jobs.lever.co/beta-co and not https://evil.test/greenhouse.io/x or https://jobs.ashbyhq.com/Gamma/';
    expect(boardsIn(t)).toEqual(['https://boards.greenhouse.io/acme', 'https://jobs.lever.co/beta-co', 'https://jobs.ashbyhq.com/gamma']);
    expect(boardsIn('')).toEqual([]);
  });
  it('rotates searches so every phrase gets used across runs', () => {
    const qs = Array.from({ length: 20 }, (_, i) => 'q' + i);
    const seen = new Set<string>();
    for (let h = 0; h < 5; h++) rotate(qs, 8, h * 3_600_000).forEach((q) => seen.add(q));
    expect(seen.size).toBe(20);
    expect(rotate(['a', 'b'], 8)).toEqual(['a', 'b']);
  });
  it('Himalayas reads a second page and stops at an empty one', async () => {
    const pages: number[] = [];
    vi.stubGlobal('fetch', async (u: string) => { const p = Number(new URL(String(u)).searchParams.get('page')); pages.push(p);
      return new Response(JSON.stringify({ jobs: p === 1 ? [{ title: 'Product Designer', companyName: 'A', applicationLink: 'https://himalayas.app/x/' + p + Math.random(), pubDate: 1765000000 }] : [] })); });
    const l = await READERS.himalayas(['engineer']);
    expect(l.length).toBeGreaterThan(0); expect(pages).toContain(2); expect(pages).not.toContain(3);
    vi.unstubAllGlobals();
  });
  it('settings form: openUnknown is a plain on/off; discovered boards can never come from a form', () => {
    const f = new FormData(); f.set('openUnknown', 'on'); f.set('companyBoards', '["https://evil.test"]'); f.set('companyRuns', '{}');
    const out = readJobsForm(f) as Record<string, unknown>;
    expect(out.openUnknown).toBe(true); expect(out).not.toHaveProperty('companyBoards'); expect(out).not.toHaveProperty('companyRuns');
    expect(mergeSettings({ companyBoards: [1, 'https://jobs.lever.co/a'] } as never).companyBoards).toEqual(['https://jobs.lever.co/a']);
  });
});

describe('built-in careers boards', () => {
  it('Jobgether is read through its public Lever page with a limit, and plain "Remote" counts there', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => { urls.push(String(u));
      return new Response(JSON.stringify([{ text: 'Senior UI/UX Designer', hostedUrl: 'https://jobs.lever.co/jobgether/abc', workplaceType: 'remote', categories: { location: 'Africa', commitment: 'Full-time' }, createdAt: 1765000000000, descriptionPlain: 'Figma' }])); });
    const l = await READERS.jobgether(['product']);
    expect(urls[0]).toBe('https://api.lever.co/v0/postings/jobgether?mode=json&limit=250');
    expect(l[0]).toMatchObject({ title: 'Senior UI/UX Designer', board: 'Jobgether', roles: ['product'] });
    vi.unstubAllGlobals();
  });
  it('the board list has 14 sources and only We Work Remotely is off by default', () => {
    expect(BOARD_IDS).toHaveLength(14);
    expect(Object.entries(DEFAULT_SETTINGS.boards).filter(([, on]) => !on).map(([k]) => k)).toEqual(['wwr']);
  });
});
