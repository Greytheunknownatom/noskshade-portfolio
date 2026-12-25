import 'server-only';
// LEARN (Autopilot jobs): the job search. It reads public job boards through the APIs and feeds their owners
// publish for this (no scraping, no logins), keeps only design roles you can do, and only remote jobs that
// are open to someone in Nigeria (worldwide, Africa or EMEA). Every job keeps its link back to the board,
// which is what the boards ask for in return.

export const ROLE_GROUPS = [
  { id: 'product', label: 'Product / UI/UX designer', hint: 'Product, UI/UX, UX, UI and interaction designer roles.' },
  { id: 'engineer', label: 'Product design engineer', hint: 'Design engineer, UX engineer, front-end with design, Webflow/Framer.' },
  { id: 'brand', label: 'Brand identity / web designer', hint: 'Brand identity, web and website designer roles.' },
  { id: 'systems', label: 'Design systems / lead', hint: 'Design systems, lead, staff and principal designer roles.' },
  { id: 'visual', label: 'Graphic / motion / visual designer', hint: 'Graphic, motion, social, illustration and marketing design. Off unless you turn it on.' },
] as const;
export type RoleId = (typeof ROLE_GROUPS)[number]['id'];

export const LEVEL_IDS = ['junior', 'mid', 'senior', 'lead'] as const;
export type LevelId = (typeof LEVEL_IDS)[number];
export const LEVEL_LABEL: Record<LevelId, string> = { junior: 'Junior / intern', mid: 'Mid-level', senior: 'Senior', lead: 'Lead / staff / principal' };

// LEARN (pay to apply): We Work Remotely now asks for an account and a paid Pro plan ($14.95 a month) to apply to
// more than a few jobs, so it starts switched off. Every other board here is free to read and free to apply.
// Jooble is a big aggregator (it collects listings from many sites) and needs a free key from jooble.org/api/about.
export const BOARDS = [
  { id: 'himalayas', label: 'Himalayas', note: 'Searched for jobs open to Nigeria.', site: 'https://himalayas.app' },
  { id: 'rwfa', label: 'Real Work From Anywhere', note: 'Only jobs you can do from any country. Design and product feeds.', site: 'https://www.realworkfromanywhere.com' },
  { id: 'workingnomads', label: 'Working Nomads', note: 'Collects remote jobs from many company sites.', site: 'https://www.workingnomads.com' },
  { id: 'jooble', label: 'Jooble', note: 'Collects jobs from thousands of sites. Needs a free key (JOOBLE_API_KEY).', site: 'https://jooble.org' },
  { id: 'jobicy', label: 'Jobicy', note: 'Remote design jobs, worldwide ones kept.', site: 'https://jobicy.com' },
  { id: 'remoteok', label: 'Remote OK', note: 'Remote design jobs, worldwide ones kept.', site: 'https://remoteok.com' },
  { id: 'jobgether', label: 'Jobgether', note: 'Remote jobs it posts for many companies, many open to Africa. Read through its public Lever careers page.', site: 'https://jobgether.com' },
  { id: 'remotecom', label: 'Remote.com careers', note: 'Remote.com hires in many countries, Nigeria included. Its public Greenhouse careers page.', site: 'https://remote.com' },
  { id: 'gitlab', label: 'GitLab careers', note: 'An all-remote company with regular product design roles. Its public Greenhouse careers page.', site: 'https://about.gitlab.com/jobs' },
  { id: 'wwr', label: 'We Work Remotely', note: 'Off by default: applying to more than a few jobs needs its paid Pro plan.', site: 'https://weworkremotely.com' },
  { id: 'dribbble', label: 'Dribbble', note: 'Dribbble’s design job board feed.', site: 'https://dribbble.com/jobs' },
  { id: 'jobspresso', label: 'Jobspresso', note: 'Searched for each of your roles.', site: 'https://jobspresso.co' },
  { id: 'remotive', label: 'Remotive', note: 'Read at most every 6 hours, as Remotive asks. Jobs appear 24 hours late.', site: 'https://remotive.com' },
  { id: 'hn', label: 'Hacker News: Who is hiring', note: 'The monthly hiring thread. Many posts give an email to apply, so they go out from your Gmail on Approve.', site: 'https://news.ycombinator.com' },
] as const;
export type BoardId = (typeof BOARDS)[number]['id'];

export interface FoundJob {
  title: string; company: string; url: string; board: string; location: string; level: LevelId; roles: RoleId[];
  type: string; salary: string; posted: number; text: string;
}

// ---------- Reading titles ----------
const NOT_DESIGN = /\b(interior|instructional|fashion|landscape|mechanical|electrical|kitchen|floral|game|level|circuit|hardware|chip|asic|fpga|lighting|sound|costume|textile|jewel|architect(ural)?|civil|structural|pcb|analog|rf|packaging|curriculum|learning experience|compensation|benefits|rewards?|incentive|sales|pricing|tax|clinical|trial|network|database|solutions?|process|organi[sz]ational|survey|research and development|aerospace|automotive|machin(ed|ing)|gd&t|cad|manufactur\w*|industrial|vehicle|tooling|spine|casino|slot|tattoo|cake|nail|hair|wedding)\b/i;
const ROLE_RX: Record<RoleId, RegExp> = {
  product: /\b(product|ux|ui|user experience|user interface|interaction|experience|app|mobile|saas)\b[\w\s/&,-]{0,20}\bdesign(er)?\b|\bux\s*\/\s*ui\b|\bui\s*\/\s*ux\b|\bux designer\b|\bui designer\b|\bux\b.*\bresearch(er)?\b/i,
  engineer: /\b(design|ux|ui|creative) (engineer|technologist|developer)\b|\b(front[- ]?end|frontend)\b.*\b(design|ui)\b|\bwebflow\b|\bframer\b/i,
  brand: /\b(brand|brand identity|identity|web|website|landing page)\b[\w\s/&,-]{0,12}\bdesign(er)?\b/i,
  systems: /\bdesign systems?\b|\b(lead|staff|principal|head of|manager,?|director,?)\b.*\b(product|ux|ui|brand|design systems?)\b.*\bdesign(er)?\b|\b(product|ux|ui) design (lead|manager|director)\b|\bdesign (lead|manager|director)\b/i,
  visual: /\b(graphic|visual|motion|creative|marketing|communications?|digital|social|content|video|3d|print|packaging|presentation|illustrat\w*)\b[\w\s/&,-]{0,14}\bdesign(er)?\b|\bart director\b|\billustrator\b|\banimator\b/i,
};
// LEARN (fit): a title that is mainly graphic or motion work counts only as Graphic / motion, even when it also says
// "brand" or "web" ("Social & Motion Brand Designer", "Graphic Designer – Landing Pages & Web"). With that group off,
// those jobs are not added. A title that also names product, UX or UI work keeps its product match.
const VISUAL_FIRST = /\b(graphic|motion|animat\w*|illustrat\w*|video|social media|3d|print|packaging|presentation)\b/i;
export function rolesOf(title: string): RoleId[] {
  if (NOT_DESIGN.test(title)) return [];
  const all = (Object.keys(ROLE_RX) as RoleId[]).filter((r) => ROLE_RX[r].test(title));
  if (VISUAL_FIRST.test(title) && !/\b(product|ux|ui|user experience|interaction)\b/i.test(title)) return all.length ? ['visual'] : [];
  return all;
}
export function levelOf(title: string): LevelId {
  if (/\b(intern|internship|junior|jr\.?|entry[- ]level|graduate|trainee|apprentice)\b/i.test(title)) return 'junior';
  if (/\b(lead|staff|principal|head|director|manager|vp)\b/i.test(title)) return 'lead';
  if (/\b(senior|sr\.?)\b/i.test(title)) return 'senior';
  return 'mid';
}

// ---------- Who can apply ----------
// Open to someone in Nigeria: worldwide, anywhere, Africa, Nigeria or EMEA. Anything else (US only, Europe only…) is dropped.
const OPEN = /\b(worldwide|world ?wide|anywhere|global(ly)?|international|africa|nigeria|emea|remote,? ?(any|all)|all countries|any (country|location)|everywhere)\b/i;
export function openToNigeria(location: string): boolean {
  const l = location.trim();
  if (!l) return false; // unknown: we can't tell, so it isn't kept
  return OPEN.test(l);
}

/** A listing that only says "Remote" (or nothing) about who can apply. Kept when you allow it in Settings, marked
 *  "See listing" so you check before applying. "Remote - US" and the like are not "not stated". Exported for tests. */
export function locationNotStated(location: string): boolean {
  const l = location.replace(/[·|,/]+/g, ' ').replace(/\s+/g, ' ').trim();
  return !l || /^(remote( job| position| role| first)?|fully remote|100% remote|remote remote|work from home|wfh|anywhere\?|tbd|flexible)$/i.test(l);
}

// ---------- Scoring ----------
// LEARN (match %): each role group starts at how close it is to your work (product design first, graphic last),
// then your skills add points: more when they are in the title than in the text. Fields you have shipped in
// (fintech, edtech, dashboards and admin systems) add a little, and very senior titles (staff, principal,
// director) lose a little, since you have 3 years in industry. Jobs below your Minimum match are not added.
const ROLE_BASE: Record<RoleId, number> = { product: 72, systems: 66, engineer: 66, brand: 64, visual: 56 };
const YOUR_FIELDS = /\b(fintech|edtech|payments?|banking|wallet|lending|education|learning|dashboards?|admin|back[- ]?office|saas|b2b|design systems?)\b/i;
export function scoreJob(j: FoundJob, skills: string[]): number {
  if (!j.roles.length) return 0;
  const title = j.title.toLowerCase(), t = `${title} ${j.text}`.toLowerCase();
  const ks = skills.map((k) => k.trim().toLowerCase()).filter(Boolean);
  const hits = ks.filter((k) => t.includes(k)).length, inTitle = ks.filter((k) => title.includes(k)).length;
  let m = Math.max(...j.roles.map((r) => ROLE_BASE[r])) + Math.min(14, hits * 2) + Math.min(8, inTitle * 4);
  if (/\b(nigeria|africa)\b/i.test(j.location)) m += 4;
  if (YOUR_FIELDS.test(t)) m += 4;
  if (/\b(staff|principal|director|head of|vp|vice president)\b/i.test(j.title)) m -= 8;
  return Math.max(0, Math.min(98, m));
}

// ---------- Helpers ----------
const UA = { 'User-Agent': 'NoskshadeAutopilot/1.0 (personal job alerts; +https://thenoskshade.netlify.app)', Accept: 'application/json, application/rss+xml, text/xml;q=0.9' };
async function get(url: string, type: 'json' | 'text' = 'json') {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(12_000), cache: 'no-store' });
  if (!res.ok) throw new Error(`${new URL(url).hostname} ${res.status}`);
  return type === 'json' ? res.json() : res.text();
}
const strip = (h: string) => String(h || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&#x([0-9a-f]{1,4});/gi, (_, x) => String.fromCharCode(parseInt(x, 16))).replace(/&#(\d{1,5});/g, (_, d) => String.fromCharCode(Number(d))).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;|&#160;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const money = (min?: number | null, max?: number | null, cur?: string, per?: string) =>
  min || max ? `${cur || ''} ${[min, max].filter(Boolean).map((n) => Number(n).toLocaleString('en-US')).join('–')}${per ? ' / ' + per : ''}`.trim() : '';
const secs = (v: unknown) => { if (typeof v === 'number') return v > 1e12 ? Math.round(v / 1000) : v; const n = Date.parse(String(v || '')); return Number.isFinite(n) ? Math.round(n / 1000) : 0; };
function make(o: Omit<FoundJob, 'roles' | 'level'>): FoundJob { return { ...o, title: strip(o.title).slice(0, 160), company: strip(o.company).slice(0, 100), text: strip(o.text).slice(0, 1500), roles: rolesOf(strip(o.title)), level: levelOf(o.title) }; }

// LEARN (speed): boards that search by keyword get several searches; 3 run at a time so the scheduled run stays
// well inside the time the host allows, without hammering the board.
async function inBatches<T>(items: string[], fn: (q: string) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < items.length; i += 3) (await Promise.all(items.slice(i, i + 3).map(fn))).forEach((l) => out.push(...l));
  return out;
}

// Search words per role group (used where a board searches by keyword).
const QUERIES: Record<RoleId, string[]> = {
  product: ['product designer', 'ux designer', 'ui designer', 'ui/ux designer', 'product design', 'interaction designer', 'mobile app designer', 'figma', 'saas designer', 'fintech designer'],
  engineer: ['design engineer', 'ux engineer', 'design technologist', 'ui engineer', 'product design engineer', 'webflow', 'framer'],
  brand: ['brand designer', 'brand identity designer', 'web designer', 'website designer'],
  systems: ['design systems', 'lead product designer', 'senior product designer', 'design lead'],
  visual: ['graphic designer', 'visual designer', 'motion designer'],
};

// ---------- Boards ----------
async function himalayas(roles: RoleId[]): Promise<FoundJob[]> {
  const qs = [...new Set(roles.flatMap((r) => QUERIES[r]))];
  // One request per search phrase and page, 3 at a time (the keyless allowance is shared, so we stay light).
  return inBatches(rotate(qs), himalayasSearch);
}
// LEARN (paging): Himalayas gives about 20 jobs a page, so each search reads up to 2 pages, and stops early at an
// empty page. Their terms: the Apply button uses their applicationLink unchanged, and the job links back to them.
async function himalayasSearch(q: string): Promise<FoundJob[]> {
  const out: FoundJob[] = [];
  for (let page = 1; page <= HIMALAYAS_PAGES; page++) {
    const list = await himalayasPage(q, page);
    out.push(...list);
    if (!list.length) break;
  }
  return out;
}
const HIMALAYAS_PAGES = 2;
/** 8 searches per run, a different 8 each hour, so every search phrase is used across a few runs without a long run. */
export function rotate<T>(list: T[], size = 8, now = Date.now()): T[] {
  if (list.length <= size) return list;
  const start = (Math.floor(now / 3_600_000) * size) % list.length;
  return [...list, ...list].slice(start, start + size);
}
async function himalayasPage(q: string, page: number): Promise<FoundJob[]> {
  const d: any = await get(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&country=NG&sort=recent&page=${page}`);
  return (d?.jobs || []).map((j: any) => make({ title: j.title, company: j.companyName, url: j.applicationLink || `https://himalayas.app/companies/${j.companySlug}/jobs`, board: 'Himalayas',
    location: (j.locationRestrictions || []).length ? (j.locationRestrictions as string[]).join(', ') : 'Worldwide', type: j.employmentType || '', salary: money(j.minSalary, j.maxSalary, j.currency, j.salaryPeriod),
    posted: secs(j.pubDate), text: j.excerpt || j.description || '' }));
}
async function jobicy(): Promise<FoundJob[]> {
  const out: FoundJob[] = [];
  for (const tag of ['designer', 'ux', 'ui', 'figma', 'product-designer']) {
    const d: any = await get(`https://jobicy.com/api/v2/remote-jobs?count=100&tag=${tag}`);
    for (const j of d?.jobs || []) out.push(make({ title: j.jobTitle, company: j.companyName, url: j.url, board: 'Jobicy', location: String(j.jobGeo || ''),
      type: Array.isArray(j.jobType) ? j.jobType.join(', ') : String(j.jobType || ''), salary: money(j.salaryMin, j.salaryMax, j.salaryCurrency, j.salaryPeriod), posted: secs(j.pubDate), text: j.jobExcerpt || j.jobDescription || '' }));
  }
  return out;
}
async function remoteok(): Promise<FoundJob[]> {
  // The first item is Remote OK's legal notice, not a job. A few tags, read one after another (it asks for a light touch).
  const all: any[] = [];
  for (const tag of ['design', 'ux', 'designer']) { const d: any = await get(`https://remoteok.com/api?tag=${tag}`); if (Array.isArray(d)) all.push(...d); }
  const seen = new Set<string>();
  return all.filter((j: any) => j && j.position && !seen.has(String(j.id)) && !!seen.add(String(j.id))).map((j: any) => make({ title: j.position, company: j.company, url: j.url || `https://remoteok.com/remote-jobs/${j.id}`, board: 'Remote OK',
    location: String(j.location || ''), type: '', salary: money(j.salary_min, j.salary_max, 'USD', 'year'), posted: secs(j.epoch || j.date), text: j.description || '' }));
}
async function wwr(): Promise<FoundJob[]> {
  const out: FoundJob[] = [];
  for (const cat of ['remote-design-jobs', 'remote-front-end-programming-jobs']) {
    const xml = String(await get(`https://weworkremotely.com/categories/${cat}.rss`, 'text'));
    const pick = (b: string, tag: string) => (b.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i')) || [])[1] || '';
    for (const b of xml.match(/<item[\s>][\s\S]*?<\/item>/g) || []) {
      const full = strip(pick(b, 'title')); const [company, ...rest] = full.split(': ');
      out.push(make({ title: rest.join(': ') || full, company: rest.length ? company : '', url: strip(pick(b, 'link')), board: 'We Work Remotely', location: strip(pick(b, 'region')),
        type: strip(pick(b, 'type')), salary: '', posted: secs(strip(pick(b, 'pubDate'))), text: pick(b, 'description') }));
    }
  }
  return out;
}
async function remotive(): Promise<FoundJob[]> {
  const d: any = await get('https://remotive.com/api/remote-jobs?category=design');
  return (d?.jobs || []).map((j: any) => make({ title: j.title, company: j.company_name, url: j.url, board: 'Remotive', location: String(j.candidate_required_location || ''),
    type: String(j.job_type || '').replace(/_/g, ' '), salary: String(j.salary || ''), posted: secs(j.publication_date), text: j.description || '' }));
}

// Reads <tag>…</tag> from one RSS item (CDATA and HTML stripped later).
const pickTag = (b: string, tag: string) => (b.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i')) || [])[1] || '';
const rssItems = (xml: string) => xml.match(/<item[\s>][\s\S]*?<\/item>/g) || [];
async function dribbble(): Promise<FoundJob[]> {
  // Titles read “Acme is hiring for a position of Product Designer in Remote”.
  const xml = String(await get('https://dribbble.com/jobs.rss', 'text'));
  return rssItems(xml).map((b) => {
    const full = strip(pickTag(b, 'title'));
    const m = full.match(/^(.*?) is hiring for a position of (.*?)(?: in (.*))?$/);
    return make({ title: m ? m[2] : full, company: m ? m[1] : strip(pickTag(b, 'dc:creator')), url: strip(pickTag(b, 'link')), board: 'Dribbble',
      location: m?.[3] || '', type: '', salary: '', posted: secs(strip(pickTag(b, 'pubDate'))), text: pickTag(b, 'description') });
  });
}
async function jobspresso(roles: RoleId[]): Promise<FoundJob[]> {
  // Its feed returns 10 jobs per search, so search once per phrase for the roles you picked.
  const qs = rotate([...new Set(roles.flatMap((r) => QUERIES[r]))], 6);
  return inBatches(qs, async (q) => {
    const out: FoundJob[] = [];
    const xml = String(await get(`https://jobspresso.co/?feed=job_feed&search_keywords=${encodeURIComponent(q)}`, 'text'));
    for (const b of rssItems(xml)) out.push(make({ title: pickTag(b, 'title'), company: strip(pickTag(b, 'job_listing:company')), url: strip(pickTag(b, 'link')), board: 'Jobspresso',
      location: strip(pickTag(b, 'job_listing:location')), type: strip(pickTag(b, 'job_listing:job_category')), salary: '', posted: secs(strip(pickTag(b, 'pubDate'))), text: pickTag(b, 'description') }));
    return out;
  });
}

// ---------- More boards (added Dec 2026 for wider reach) ----------
// Real Work From Anywhere lists only jobs open to every country, so each job counts as open to Nigeria.
// Their terms: link each job to its own page as the feed gives it, and don't present yourself as their partner.
const RWFA_FEEDS: Record<'design' | 'learn', string[]> = {
  design: ['https://www.realworkfromanywhere.com/remote-design-jobs/rss.xml', 'https://www.realworkfromanywhere.com/remote-product-jobs/rss.xml'],
  learn: ['https://www.realworkfromanywhere.com/remote-software-developer-jobs/rss.xml', 'https://www.realworkfromanywhere.com/remote-frontend-jobs/rss.xml'],
};
/** "Product Designer at Acme" or "Acme: Product Designer" → title and company. Exported for tests. */
export function splitTitle(full: string, creator = ''): { title: string; company: string } {
  const at = full.match(/^(.*?)\s+(?:at|@)\s+([^@]+)$/i);
  if (at) return { title: at[1], company: at[2] };
  const colon = full.match(/^([^:]{2,60}):\s+(.+)$/);
  if (colon) return { title: colon[2], company: colon[1] };
  return { title: full, company: creator };
}
async function rwfa(kind: 'design' | 'learn' = 'design'): Promise<FoundJob[]> {
  const out: FoundJob[] = [];
  for (const url of RWFA_FEEDS[kind]) {
    const xml = String(await get(url, 'text'));
    for (const b of rssItems(xml)) {
      const { title, company } = splitTitle(strip(pickTag(b, 'title')), strip(pickTag(b, 'dc:creator') || pickTag(b, 'author')));
      out.push(make({ title, company, url: strip(pickTag(b, 'link')), board: 'Real Work From Anywhere', location: 'Worldwide (work from anywhere)', type: '', salary: '',
        posted: secs(strip(pickTag(b, 'pubDate'))), text: pickTag(b, 'description') || pickTag(b, 'content:encoded') }));
    }
  }
  return out;
}
// Working Nomads: one public list of its newest remote jobs (fields: url, title, description, company_name, category_name, tags, location, pub_date).
async function workingnomads(kind: 'design' | 'learn' = 'design'): Promise<FoundJob[]> {
  const d: any = await get('https://workingnomads.com/api/exposed_jobs/');
  const want = kind === 'design' ? /design|product/i : /develop|engineer|software|program/i;
  return (Array.isArray(d) ? d : []).filter((j: any) => j && j.title && want.test(String(j.category_name || ''))).map((j: any) => make({ title: j.title, company: j.company_name || '', url: j.url,
    board: 'Working Nomads', location: String(j.location || ''), type: '', salary: '', posted: secs(j.pub_date), text: `${Array.isArray(j.tags) ? j.tags.join(', ') : j.tags || ''} ${j.description || ''}` }));
}
// Jooble: a search API over many job sites. Each key belongs to one country site; JOOBLE_HOST picks it (default jooble.org).
export const joobleReady = () => !!process.env.JOOBLE_API_KEY;
async function jooble(queries: string[]): Promise<FoundJob[]> {
  const key = process.env.JOOBLE_API_KEY; if (!key) return [];
  const host = /^([a-z]{2}\.)?jooble\.org$/.test(process.env.JOOBLE_HOST || '') ? process.env.JOOBLE_HOST : 'jooble.org';
  const out: FoundJob[] = [];
  // The free key allows about 100 searches a day, so at most 6 searches per run.
  for (const q of queries.slice(0, 6)) {
    const res = await fetch(`https://${host}/api/${encodeURIComponent(key)}`, { method: 'POST', headers: { ...UA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ keywords: `${q} remote`, location: process.env.JOOBLE_LOCATION || 'Remote', page: 1 }), signal: AbortSignal.timeout(12_000), cache: 'no-store' });
    if (!res.ok) throw new Error(`jooble ${res.status}`); // the key is never put in the message
    const d: any = await res.json();
    for (const j of d?.jobs || []) {
      if (!/\bremote\b|anywhere|worldwide/i.test(`${j.title} ${j.location} ${j.snippet} ${j.type}`)) continue;
      out.push(make({ title: j.title, company: j.company || '', url: j.link, board: 'Jooble', location: String(j.location || 'Remote'), type: String(j.type || ''),
        salary: String(j.salary || ''), posted: secs(j.updated), text: `${j.snippet || ''} (listed by ${j.source || 'another site'})` }));
    }
  }
  return out;
}

// ---------- Opportunities: beginner-friendly, paid software engineering roles ----------
// LEARN (Opportunities): you are learning software engineering, so Autopilot also looks for paid internships,
// apprenticeships, fellowships and junior developer roles you can do remotely from Nigeria. They are kept apart
// from your design jobs (their own tab) and never written up as a designer application.
const SE_WORDS = /\b(software|developer|engineer(ing)?|front[- ]?end|frontend|back[- ]?end|backend|full[- ]?stack|web dev\w*|programm\w*|coding|javascript|typescript|react|python|mobile dev\w*)\b/i;
const BEGINNER = /\b(intern(ship)?s?|junior|jr\.?|entry[- ]level|graduate|new grad|trainee|apprentice(ship)?|fellow(ship)?|early[- ]career|associate software|bootcamp|residency)\b/i;
const NOT_SE = /\b(sales|account|recruit\w*|marketing|support|success|hardware|electrical|mechanical|civil|chemical|nurse|teacher|tutor|data entry|seo|writer|qa tester only)\b/i;
export const UNPAID = /\b(unpaid|volunteer(ing)?|no (pay|compensation|stipend)|without pay|commission[- ]only|equity[- ]only)\b/i;
export const PAID_HINT = /\b(paid|stipend|salary|per (hour|month|year)|\/(hr|hour|month|mo|year|yr)|usd|\$\s?\d|€\s?\d|£\s?\d|₦\s?\d|ngn)\b/i;
/** A remote beginner software role: right words in the title and not marked unpaid. Exported for tests. */
export function isLearnRole(title: string, text = ''): boolean {
  if (!SE_WORDS.test(title) || !BEGINNER.test(title) || NOT_SE.test(title)) return false;
  return !UNPAID.test(`${title} ${text}`);
}
/** Higher for paid, worldwide, web and front-end roles (closest to your design work). */
export function learnScore(j: FoundJob): number {
  const t = `${j.title} ${j.text} ${j.salary}`;
  let m = 62;
  if (PAID_HINT.test(t) || j.salary) m += 12;
  if (/\b(front[- ]?end|frontend|web|react|javascript|typescript|ui)\b/i.test(t)) m += 10;
  if (/\b(intern(ship)?|apprentice(ship)?|trainee|fellow(ship)?|graduate)\b/i.test(j.title)) m += 6;
  if (/\b(nigeria|africa|worldwide|anywhere)\b/i.test(j.location)) m += 6;
  if (/\b(mentor(ship|ing)?|training|learn)\b/i.test(t)) m += 4;
  return Math.min(98, m);
}
const LEARN_QUERIES = ['software engineering intern', 'software engineer internship', 'junior software engineer', 'junior frontend developer', 'graduate software engineer', 'apprentice software developer'];
const himalayasLearn = () => inBatches(LEARN_QUERIES, himalayasSearch);
async function remotiveLearn(): Promise<FoundJob[]> {
  const d: any = await get('https://remotive.com/api/remote-jobs?category=software-dev');
  return (d?.jobs || []).map((j: any) => make({ title: j.title, company: j.company_name, url: j.url, board: 'Remotive', location: String(j.candidate_required_location || ''),
    type: String(j.job_type || '').replace(/_/g, ' '), salary: String(j.salary || ''), posted: secs(j.publication_date), text: j.description || '' }));
}
/** Where Opportunities are read from. Each reader returns every role it saw; isLearnRole picks the beginner ones. */
export const LEARN_READERS: { id: string; label: string; open: 'board' | 'check'; read: () => Promise<FoundJob[]> }[] = [
  { id: 'himalayas', label: 'Himalayas', open: 'board', read: himalayasLearn },
  { id: 'remotive', label: 'Remotive', open: 'check', read: remotiveLearn },
  { id: 'rwfa', label: 'Real Work From Anywhere', open: 'board', read: () => rwfa('learn') },
  { id: 'workingnomads', label: 'Working Nomads', open: 'check', read: () => workingnomads('learn') },
  { id: 'jooble', label: 'Jooble', open: 'check', read: () => jooble(LEARN_QUERIES) },
];

/** Paid programs for people starting out, open to applicants in Nigeria. Checked on their own pages in Dec 2026;
 *  dates change every year, so each card sends you to the official page for this year's dates. */
export const PROGRAMS = [
  { name: 'Outreachy', pay: '$7,000 stipend for 3 months', who: 'Anyone 18+ anywhere in the world who faces under-representation in tech in their country. Students and non-students.', when: 'Two rounds a year: May to August and December to March. Applications open months before each round.', url: 'https://www.outreachy.org/apply/eligibility/' },
  { name: 'Google Summer of Code', pay: 'Stipend paid by Google when you pass the evaluations', who: 'Students and people new to open source, 18+. Fully online.', when: '2027 contributor applications: March 15 to 30, 2027.', url: 'https://developers.google.com/open-source/gsoc/faq' },
  { name: 'LFX Mentorship (Linux Foundation)', pay: 'Paid stipend for mentees', who: 'Beginners worldwide, working on open source projects with a mentor. Remote.', when: 'Several terms a year. Each project lists its own deadline.', url: 'https://mentorship.linuxfoundation.org' },
] as const;

// ---------- Hacker News "Who is hiring?" (monthly) ----------
// LEARN: each top-level comment is one company's post. The first line is usually "Company | Role(s) | Location | Remote".
// Only posts that name a design role, are remote and open to Nigeria (worldwide, anywhere, Africa, EMEA) are kept,
// and only an address the post itself gives is used to apply (never a guessed one).
/** One post from the thread as a job, or null when it isn't a remote design role. Exported for tests. */
export function parseHnPost(c: { id: number | string; text: string; created_at_i?: number }): FoundJob | null {
  const html = String(c.text || '');
  const firstLine = strip(html.split(/<p>/i)[0]);
  const parts = firstLine.split(/\s*\|\s*/).filter(Boolean);
  if (parts.length < 2) return null;
  const roleBit = parts.slice(1).flatMap((p) => p.split(/,\s*|\s+and\s+|;\s*/)).find((p) => rolesOf(p).length);
  if (!roleBit) return null;
  if (!/\bremote\b/i.test(firstLine)) return null;
  const location = parts.filter((p) => /\b(remote|worldwide|anywhere|global|africa|nigeria|emea|europe|us|usa|uk|onsite|on-site|hybrid)\b/i.test(p)).join(' · ') || firstLine;
  return make({ title: roleBit, company: parts[0], url: `https://news.ycombinator.com/item?id=${encodeURIComponent(String(c.id))}`, board: 'Hacker News',
    location, type: /\b(contract|freelance|part[- ]time)\b/i.test(firstLine) ? 'Contract' : '', salary: '', posted: Number(c.created_at_i) || 0, text: html.replace(/<p>/gi, ' ') });
}
async function hn(): Promise<FoundJob[]> {
  const list: any = await get('https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=6');
  const out: FoundJob[] = [];
  const hiring = (list?.hits || []).find((h: any) => /who is hiring/i.test(String(h.title || '')));
  if (hiring) {
    const item: any = await get(`https://hn.algolia.com/api/v1/items/${encodeURIComponent(String(hiring.objectID))}`);
    out.push(...((item?.children || []) as any[]).slice(0, 800).map((c) => (c?.text ? parseHnPost(c) : null)).filter((j): j is FoundJob => !!j));
  }
  // The monthly "Freelancer? Seeking freelancer?" thread: posts that start with SEEKING FREELANCER are short contract jobs.
  const free = (list?.hits || []).find((h: any) => /seeking freelancer/i.test(String(h.title || '')));
  if (free) {
    const item: any = await get(`https://hn.algolia.com/api/v1/items/${encodeURIComponent(String(free.objectID))}`);
    for (const c of ((item?.children || []) as any[]).slice(0, 600)) {
      const t = String(c?.text || '');
      if (!/^\s*(<p>)?\s*seeking freelancer/i.test(t)) continue;
      const j = parseHnPost({ ...c, text: t.replace(/^\s*(<p>)?\s*seeking freelancer\s*[|:-]?\s*/i, '') });
      if (j) out.push({ ...j, type: 'Contract', board: 'Hacker News (freelance)' });
    }
  }
  return out;
}

// ---------- Company career boards you add (Greenhouse, Lever, Ashby) ----------
/** Turns a careers page link into the company's public job-board API, or null if it isn't one we can read. */
export function companyBoard(url: string): { kind: 'greenhouse' | 'lever' | 'ashby'; slug: string; api: string } | null {
  let u: URL; try { u = new URL(url); } catch { return null; }
  const slug = u.pathname.split('/').filter(Boolean)[0] || '';
  if (!/^[\w.-]{1,80}$/.test(slug)) return null;
  if (/(^|\.)greenhouse\.io$/.test(u.hostname) && u.hostname !== 'boards-api.greenhouse.io') return { kind: 'greenhouse', slug, api: `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true` };
  if (u.hostname === 'jobs.lever.co') return { kind: 'lever', slug, api: `https://api.lever.co/v0/postings/${slug}?mode=json` };
  if (u.hostname === 'jobs.eu.lever.co') return { kind: 'lever', slug, api: `https://api.eu.lever.co/v0/postings/${slug}?mode=json` };
  if (u.hostname === 'jobs.ashbyhq.com') return { kind: 'ashby', slug, api: `https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true` };
  return null;
}
export async function readCompanyBoard(url: string, label: string, limit = 0): Promise<FoundJob[]> {
  const b = companyBoard(url); if (!b) return [];
  const name = label || b.slug;
  // Lever's public API takes a limit, which keeps very large boards (Jobgether) quick to read.
  const d: any = await get(b.kind === 'lever' && limit ? `${b.api}&limit=${limit}` : b.api);
  if (b.kind === 'greenhouse') return (d?.jobs || []).map((j: any) => make({ title: j.title, company: name, url: j.absolute_url, board: `${name} careers`, location: j.location?.name || '', type: '', salary: '', posted: secs(j.first_published || j.updated_at), text: j.content || '' }));
  if (b.kind === 'lever') return (Array.isArray(d) ? d : []).map((j: any) => make({ title: j.text, company: name, url: j.hostedUrl, board: `${name} careers`,
    location: [j.workplaceType === 'remote' ? 'Remote' : '', j.categories?.location || '', j.country || ''].filter(Boolean).join(' · '), type: j.categories?.commitment || '', salary: '', posted: secs(j.createdAt), text: j.descriptionPlain || '' }));
  return (d?.jobs || []).filter((j: any) => j.isListed !== false).map((j: any) => make({ title: j.title, company: name, url: j.jobUrl, board: `${name} careers`,
    location: [j.isRemote ? 'Remote' : '', j.location || ''].filter(Boolean).join(' · '), type: j.employmentType || '', salary: j.compensation?.compensationTierSummary || '', posted: secs(j.publishedAt), text: j.descriptionPlain || '' }));
}
/** Careers pages (Greenhouse, Lever, Ashby) named in a job's link or text, so Autopilot can read that company's
 *  whole public job board next time. Only boards we can read through their public API are kept. */
export function boardsIn(text: string): string[] {
  const found = String(text || '').match(/https:\/\/(?:boards\.greenhouse\.io|job-boards\.greenhouse\.io|jobs\.lever\.co|jobs\.eu\.lever\.co|jobs\.ashbyhq\.com)\/[\w.-]{1,80}/gi) || [];
  return [...new Set(found.map((u) => u.toLowerCase().replace(/\/+$/, '')))].filter((u) => !!companyBoard(u));
}
/** A company's own careers page: remote roles count when they don't name a region outside Nigeria's reach. */
export function companyJobOpen(location: string): boolean {
  if (openToNigeria(location)) return true;
  const l = location.toLowerCase();
  return /\bremote\b/.test(l) && !/\b(us|usa|united states|canada|uk|united kingdom|europe|eu|germany|france|spain|india|latam|apac|australia|americas?|north america|est|pst|cet)\b/.test(l);
}

// Careers pages built in as boards. Their jobs are checked like a company's own page (plain "Remote" counts).
const careers = (url: string, label: string, limit = 0) => async (): Promise<FoundJob[]> =>
  (await readCompanyBoard(url, label, limit)).map((j) => ({ ...j, board: label }));
/** Careers-page boards: a plain "Remote" counts there, as on any company's own page. */
export const CAREERS_BOARDS: BoardId[] = ['jobgether', 'remotecom', 'gitlab'];
export const READERS: Record<BoardId, (roles: RoleId[]) => Promise<FoundJob[]>> = {
  jobgether: careers('https://jobs.lever.co/jobgether', 'Jobgether', 250), remotecom: careers('https://job-boards.greenhouse.io/remotecom', 'Remote.com'), gitlab: careers('https://job-boards.greenhouse.io/gitlab', 'GitLab'),
  himalayas, rwfa: () => rwfa('design'), workingnomads: () => workingnomads('design'), jooble: (roles) => jooble([...new Set(roles.flatMap((r) => QUERIES[r]))]),
  jobicy: () => jobicy(), remoteok: () => remoteok(), wwr: () => wwr(), remotive: () => remotive(), dribbble: () => dribbble(), jobspresso, hn: () => hn(),
};
// Real Work From Anywhere adds jobs once a day; Jooble's free key allows about 100 searches a day.
export const MIN_GAP_HOURS: Record<BoardId, number> = { jobgether: 3, remotecom: 6, gitlab: 6, himalayas: 1, rwfa: 6, workingnomads: 3, jooble: 8, jobicy: 1, remoteok: 1, wwr: 1, remotive: 6, dribbble: 3, jobspresso: 3, hn: 12 };
/** Boards whose jobs are all open to any country, so no location check is needed. */
export const OPEN_BOARDS: BoardId[] = ['himalayas', 'rwfa'];
export const MAX_AGE_DAYS = 30;

/** One line under each job: who can apply, type, pay, level. */
export function summary(j: FoundJob) {
  return [`Open to: ${j.location}`, j.type, j.salary, LEVEL_LABEL[j.level]].filter(Boolean).join(' · ');
}
