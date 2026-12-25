// Checks for Autopilot's job search: which titles count, who can apply, scoring, careers-page links,
// and that the Jobs settings form ignores fields it doesn't own.
import { describe, it, expect } from 'vitest';
import { rolesOf, levelOf, openToNigeria, companyBoard, companyJobOpen, scoreJob, type FoundJob } from '../src/lib/autopilot/jobsearch';
import { readJobsForm, mergeSettings } from '../src/lib/autopilot/defaults';

describe('which job titles count', () => {
  it('keeps the four design role groups', () => {
    expect(rolesOf('Senior Product Designer')).toContain('product');
    expect(rolesOf('UI/UX Designer (Remote)')).toContain('product');
    expect(rolesOf('Design Engineer')).toContain('engineer');
    expect(rolesOf('Frontend Engineer, Design Systems')).toContain('engineer');
    expect(rolesOf('Brand Designer')).toContain('brand');
    expect(rolesOf('Web Designer – Webflow')).toEqual(expect.arrayContaining(['brand', 'engineer']));
    expect(rolesOf('Design Systems Designer')).toContain('systems');
    expect(rolesOf('Lead Product Designer')).toEqual(expect.arrayContaining(['product', 'systems']));
  });
  it('drops designer jobs that are not his field, and non-design jobs', () => {
    for (const t of ['Interior Designer', 'Instructional Designer', 'Game Designer', 'Fashion Designer', 'Backend Engineer', 'Account Executive', 'Hardware Design Engineer', 'Lead Sales Compensation Design Manager', 'Solutions Design Lead'])
      expect(rolesOf(t)).toEqual([]);
  });
  it('reads the level from the title', () => {
    expect(levelOf('Junior UI Designer')).toBe('junior');
    expect(levelOf('Product Design Intern')).toBe('junior');
    expect(levelOf('Product Designer')).toBe('mid');
    expect(levelOf('Sr. UX Designer')).toBe('senior');
    expect(levelOf('Staff Product Designer')).toBe('lead');
  });
});

describe('who can apply', () => {
  it('keeps worldwide, Africa, Nigeria and EMEA jobs', () => {
    for (const l of ['Worldwide', 'Anywhere in the World', 'Africa', 'Nigeria, Ghana, Kenya', 'EMEA', 'Global']) expect(openToNigeria(l)).toBe(true);
  });
  it('drops region-locked or unknown jobs', () => {
    for (const l of ['USA', 'US Only', 'Europe', 'United Kingdom', 'LATAM', '']) expect(openToNigeria(l)).toBe(false);
  });
  it('company careers pages: plain "Remote" counts, "Remote - US" does not', () => {
    expect(companyJobOpen('Remote')).toBe(true);
    expect(companyJobOpen('Remote · Remote')).toBe(true);
    expect(companyJobOpen('Remote - United States')).toBe(false);
    expect(companyJobOpen('London')).toBe(false);
  });
});

describe('scoring', () => {
  const base: FoundJob = { title: 'Product Designer', company: 'Acme', url: 'https://x.test/1', board: 'Test', location: 'Worldwide', level: 'mid', roles: ['product'], type: '', salary: '', posted: 0, text: '' };
  it('a product role starts at 72 and skills add to it, up to 98', () => {
    expect(scoreJob(base, [])).toBe(72);
    expect(scoreJob({ ...base, text: 'figma design system fintech mobile app ui/ux' }, ['figma', 'design system', 'fintech', 'mobile app', 'ui/ux'])).toBeGreaterThan(85);
    expect(scoreJob({ ...base, text: 'figma '.repeat(50) + ' nigeria fintech', location: 'Nigeria' }, Array(30).fill('figma'))).toBeLessThanOrEqual(98);
  });
  it('a job with no matching role scores 0', () => { expect(scoreJob({ ...base, roles: [] }, ['figma'])).toBe(0); });
});

describe('careers page links', () => {
  it('turns Greenhouse, Lever and Ashby pages into their public job APIs', () => {
    expect(companyBoard('https://job-boards.greenhouse.io/acme')?.api).toBe('https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true');
    expect(companyBoard('https://boards.greenhouse.io/acme/jobs/123')?.api).toBe('https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true');
    expect(companyBoard('https://jobs.lever.co/acme')?.api).toBe('https://api.lever.co/v0/postings/acme?mode=json');
    expect(companyBoard('https://jobs.ashbyhq.com/acme')?.kind).toBe('ashby');
  });
  it('refuses anything else', () => {
    expect(companyBoard('https://evil.test/greenhouse.io/acme')).toBeNull();
    expect(companyBoard('https://greenhouse.io.evil.test/acme')).toBeNull();
    expect(companyBoard('not a url')).toBeNull();
    expect(companyBoard('https://jobs.lever.co/%2e%2e%2fadmin')).toBeNull();
  });
});

describe('Jobs settings form only accepts its own fields', () => {
  it('ignores extra privileged fields sent with the form', () => {
    const f = new FormData();
    f.set('skills', 'figma, fintech'); f.set('minMatch', '999'); f.set('role_product', 'on'); f.set('lvl_mid', 'on'); f.set('board_himalayas', 'on');
    f.set('boardRuns', '{"himalayas":"2099-01-01"}'); f.set('role', 'admin'); f.set('isAdmin', 'true'); f.set('role_hacker', 'on'); f.set('board_evil', 'on');
    const out = readJobsForm(f) as Record<string, unknown>;
    expect(Object.keys(out).sort()).toEqual(['aiTools', 'availability', 'background', 'boards', 'cvName', 'learn', 'levels', 'linkedin', 'minMatch', 'notice', 'openUnknown', 'postalAddress', 'roles', 'salary', 'signature', 'skills']);
    expect(out.minMatch).toBe(95);
    expect(Object.keys(out.roles as object)).toEqual(['product', 'engineer', 'brand', 'systems', 'visual']);
    expect(Object.keys(out.boards as object)).not.toContain('evil');
    const merged = mergeSettings({ ...out } as never);
    expect(merged.boardRuns).toEqual({});
    expect((merged as unknown as Record<string, unknown>).role).toBeUndefined();
  });
});

// The boards' replies, shaped as their public docs describe, to check each one is read correctly.
import { vi } from 'vitest';
import { READERS } from '../src/lib/autopilot/jobsearch';
describe('reading each job board', () => {
  const reply = (url: string) => {
    if (url.includes('himalayas.app')) return { jobs: [{ title: 'Product Designer', companyName: 'Acme', companySlug: 'acme', applicationLink: 'https://himalayas.app/companies/acme/jobs/pd', locationRestrictions: [], employmentType: 'Full Time', minSalary: 50000, maxSalary: 70000, currency: 'USD', salaryPeriod: 'year', pubDate: 1765000000, excerpt: 'Figma, design systems' }] };
    if (url.includes('jobicy.com')) return { jobs: [{ jobTitle: 'UX Designer', companyName: 'Beta', url: 'https://jobicy.com/jobs/1', jobGeo: 'Anywhere', jobType: ['full-time'], pubDate: '2026-12-10 10:00:00', jobExcerpt: 'Mobile app' }] };
    if (url.includes('remoteok.com')) return [{ legal: 'notice' }, { id: 9, position: 'Brand Designer', company: 'Gamma', url: 'https://remoteok.com/remote-jobs/9', location: 'Worldwide', epoch: 1765000000, description: '<p>Brand</p>' }];
    if (url.includes('remotive.com')) return { jobs: [{ title: 'Senior UI Designer', company_name: 'Delta', url: 'https://remotive.com/remote-jobs/design/1', candidate_required_location: 'USA', job_type: 'full_time', publication_date: '2026-12-10T10:00:00', description: 'x' }] };
    if (url.includes('dribbble.com')) return `<rss><channel><item><title>Zeta Labs is hiring for a position of Senior Product Designer in Remote</title><dc:creator>Zeta Labs</dc:creator><pubDate>Wed, 16 Dec 2026 10:00:00 -0500</pubDate><link>https://dribbble.com/jobs/1-Senior-Product-Designer?source=feed</link><description><![CDATA[]]></description></item></channel></rss>`;
    if (url.includes('jobspresso.co')) return `<rss><channel><item><title>Lead Brand Designer</title><link>https://jobspresso.co/job/lead-brand-designer-eta/</link><pubDate>Fri, 18 Dec 2026 14:30:10 +0000</pubDate><job_listing:location><![CDATA[Anywhere]]></job_listing:location><job_listing:job_category><![CDATA[Full Time]]></job_listing:job_category><job_listing:company><![CDATA[Eta]]></job_listing:company><description><![CDATA[<p>Brand</p>]]></description></item></channel></rss>`;
    return `<rss><channel><item><title>Epsilon: Design Engineer</title><link>https://weworkremotely.com/remote-jobs/epsilon-design-engineer</link><region>Anywhere in the World</region><pubDate>Wed, 10 Dec 2026 10:00:00 +0000</pubDate><description>&lt;p&gt;React and Figma&lt;/p&gt;</description></item></channel></rss>`;
  };
  vi.stubGlobal('fetch', async (u: string) => { const r = reply(String(u)); return new Response(typeof r === 'string' ? r : JSON.stringify(r), { status: 200 }); });
  it('Himalayas', async () => { const [j] = await READERS.himalayas(['product']); expect(j).toMatchObject({ title: 'Product Designer', company: 'Acme', location: 'Worldwide', roles: ['product'], posted: 1765000000 }); expect(j.salary).toContain('50,000'); });
  it('Jobicy', async () => { const [j] = await READERS.jobicy(['product']); expect(j).toMatchObject({ title: 'UX Designer', location: 'Anywhere', url: 'https://jobicy.com/jobs/1' }); });
  it('Remote OK skips its legal notice', async () => { const l = await READERS.remoteok(['brand']); expect(l).toHaveLength(1); expect(l[0]).toMatchObject({ title: 'Brand Designer', roles: ['brand'], text: 'Brand' }); });
  it('Remotive', async () => { const [j] = await READERS.remotive(['product']); expect(j).toMatchObject({ company: 'Delta', location: 'USA', level: 'senior', type: 'full time' }); });
  it('Dribbble splits company, title and place', async () => { const [j] = await READERS.dribbble(['product']); expect(j).toMatchObject({ company: 'Zeta Labs', title: 'Senior Product Designer', location: 'Remote', level: 'senior', roles: ['product'] }); });
  it('Jobspresso reads company and location', async () => { const l = await READERS.jobspresso(['brand']); expect(l[0]).toMatchObject({ company: 'Eta', title: 'Lead Brand Designer', location: 'Anywhere', type: 'Full Time', level: 'lead' }); expect(l.length).toBeGreaterThan(0); });
  it('We Work Remotely splits company and title', async () => { const [j] = await READERS.wwr(['engineer']); expect(j).toMatchObject({ company: 'Epsilon', title: 'Design Engineer', location: 'Anywhere in the World', roles: ['engineer'] }); });
});
