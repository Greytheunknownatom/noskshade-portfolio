import 'server-only';
// LEARN (Autopilot jobs): the job search. It reads public job boards through the APIs and feeds their owners
// publish for this (no scraping, no logins), keeps only design roles you can do, and only remote jobs that
// are open to someone in Nigeria (worldwide, Africa or EMEA). Every job keeps its link back to the board,
// which is what the boards ask for in return.

export const ROLE_GROUPS = [
  { id: 'product', label: 'Product / UI/UX designer', hint: 'Product, UI/UX, UX, UI and interaction designer roles.' },
  { id: 'engineer', label: 'Product design engineer', hint: 'Design engineer, UX engineer, front-end with design, Webflow/Framer.' },
  { id: 'brand', label: 'Brand / visual / web designer', hint: 'Brand, visual, web, graphic and creative designer roles.' },
  { id: 'systems', label: 'Design systems / lead', hint: 'Design systems, lead, staff and principal designer roles.' },
] as const;
export type RoleId = (typeof ROLE_GROUPS)[number]['id'];

export const LEVEL_IDS = ['junior', 'mid', 'senior', 'lead'] as const;
export type LevelId = (typeof LEVEL_IDS)[number];
export const LEVEL_LABEL: Record<LevelId, string> = { junior: 'Junior / intern', mid: 'Mid-level', senior: 'Senior', lead: 'Lead / staff / principal' };

export const BOARDS = [
  { id: 'himalayas', label: 'Himalayas', note: 'Searched for jobs open to Nigeria.', site: 'https://himalayas.app' },
  { id: 'jobicy', label: 'Jobicy', note: 'Remote design jobs, worldwide ones kept.', site: 'https://jobicy.com' },
  { id: 'remoteok', label: 'Remote OK', note: 'Remote design jobs, worldwide ones kept.', site: 'https://remoteok.com' },
  { id: 'wwr', label: 'We Work Remotely', note: 'Design and front-end feeds.', site: 'https://weworkremotely.com' },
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
const NOT_DESIGN = /\b(interior|instructional|fashion|landscape|mechanical|electrical|kitchen|floral|game|level|circuit|hardware|chip|asic|fpga|lighting|sound|costume|textile|jewel|architect(ural)?|civil|structural|pcb|analog|rf|packaging|curriculum|learning experience|compensation|benefits|rewards?|incentive|sales|pricing|tax|clinical|trial|network|database|solutions?|process|organi[sz]ational|survey|research and development)\b/i;
const ROLE_RX: Record<RoleId, RegExp> = {
  product: /\b(product|ux|ui|user experience|user interface|interaction|experience|app|mobile|saas)\b[\w\s/&,-]{0,20}\bdesign(er)?\b|\bux\s*\/\s*ui\b|\bui\s*\/\s*ux\b|\bux designer\b|\bui designer\b|\bux\b.*\bresearch(er)?\b/i,
  engineer: /\b(design|ux|ui|creative) (engineer|technologist|developer)\b|\b(front[- ]?end|frontend)\b.*\b(design|ui)\b|\bwebflow\b|\bframer\b/i,
  brand: /\b(brand|visual|graphic|web|website|marketing|communication|creative|digital|motion)\b[\w\s/&,-]{0,12}\bdesign(er)?\b|\bart director\b/i,
  systems: /\bdesign systems?\b|\b(lead|staff|principal|head of|manager,?|director,?)\b.*\bdesign(er)?\b|\bdesign (lead|manager|director)\b/i,
};
export function rolesOf(title: string): RoleId[] {
  if (NOT_DESIGN.test(title)) return [];
  return (Object.keys(ROLE_RX) as RoleId[]).filter((r) => ROLE_RX[r].test(title));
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

// ---------- Scoring ----------
export function scoreJob(j: FoundJob, skills: string[]): number {
  if (!j.roles.length) return 0;
  const t = `${j.title} ${j.text}`.toLowerCase();
  const hits = skills.filter((k) => k && t.includes(k.toLowerCase())).length;
  let m = 70 + Math.min(20, hits * 4);
  if (/\b(nigeria|africa)\b/i.test(j.location)) m += 5;
  if (/\b(fintech|edtech|payments?|banking|education)\b/i.test(t)) m += 3;
  return Math.min(98, m);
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

// Search words per role group (used where a board searches by keyword).
const QUERIES: Record<RoleId, string[]> = {
  product: ['product designer', 'ux designer', 'ui designer', 'ui/ux designer'],
  engineer: ['design engineer', 'ux engineer'],
  brand: ['brand designer', 'visual designer', 'web designer'],
  systems: ['design systems', 'lead product designer'],
};

// ---------- Boards ----------
async function himalayas(roles: RoleId[]): Promise<FoundJob[]> {
  const qs = [...new Set(roles.flatMap((r) => QUERIES[r]))];
  const out: FoundJob[] = [];
  // One request per search phrase, a few at a time (the keyless allowance is shared, so we stay light).
  for (const q of qs) {
    const d: any = await get(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&country=NG&sort=recent`);
    for (const j of d?.jobs || []) {
      const loc = (j.locationRestrictions || []).length ? (j.locationRestrictions as string[]).join(', ') : 'Worldwide';
      out.push(make({ title: j.title, company: j.companyName, url: j.applicationLink || `https://himalayas.app/companies/${j.companySlug}/jobs`, board: 'Himalayas',
        location: loc, type: j.employmentType || '', salary: money(j.minSalary, j.maxSalary, j.currency, j.salaryPeriod),
        posted: secs(j.pubDate), text: j.excerpt || j.description || '' }));
    }
  }
  return out;
}
async function jobicy(): Promise<FoundJob[]> {
  const out: FoundJob[] = [];
  for (const tag of ['designer', 'ux']) {
    const d: any = await get(`https://jobicy.com/api/v2/remote-jobs?count=100&tag=${tag}`);
    for (const j of d?.jobs || []) out.push(make({ title: j.jobTitle, company: j.companyName, url: j.url, board: 'Jobicy', location: String(j.jobGeo || ''),
      type: Array.isArray(j.jobType) ? j.jobType.join(', ') : String(j.jobType || ''), salary: money(j.salaryMin, j.salaryMax, j.salaryCurrency, j.salaryPeriod), posted: secs(j.pubDate), text: j.jobExcerpt || j.jobDescription || '' }));
  }
  return out;
}
async function remoteok(): Promise<FoundJob[]> {
  const d: any = await get('https://remoteok.com/api?tag=design');
  // The first item is Remote OK's legal notice, not a job.
  return (Array.isArray(d) ? d : []).filter((j: any) => j && j.position).map((j: any) => make({ title: j.position, company: j.company, url: j.url || `https://remoteok.com/remote-jobs/${j.id}`, board: 'Remote OK',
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
  const qs = [...new Set(roles.flatMap((r) => QUERIES[r]))];
  const out: FoundJob[] = [];
  for (const q of qs) {
    const xml = String(await get(`https://jobspresso.co/?feed=job_feed&search_keywords=${encodeURIComponent(q)}`, 'text'));
    for (const b of rssItems(xml)) out.push(make({ title: pickTag(b, 'title'), company: strip(pickTag(b, 'job_listing:company')), url: strip(pickTag(b, 'link')), board: 'Jobspresso',
      location: strip(pickTag(b, 'job_listing:location')), type: strip(pickTag(b, 'job_listing:job_category')), salary: '', posted: secs(strip(pickTag(b, 'pubDate'))), text: pickTag(b, 'description') }));
  }
  return out;
}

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
  const thread = (list?.hits || []).find((h: any) => /who is hiring/i.test(String(h.title || '')));
  if (!thread) return [];
  const item: any = await get(`https://hn.algolia.com/api/v1/items/${encodeURIComponent(String(thread.objectID))}`);
  return ((item?.children || []) as any[]).slice(0, 800).map((c) => (c?.text ? parseHnPost(c) : null)).filter((j): j is FoundJob => !!j);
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
export async function readCompanyBoard(url: string, label: string): Promise<FoundJob[]> {
  const b = companyBoard(url); if (!b) return [];
  const name = label || b.slug;
  const d: any = await get(b.api);
  if (b.kind === 'greenhouse') return (d?.jobs || []).map((j: any) => make({ title: j.title, company: name, url: j.absolute_url, board: `${name} careers`, location: j.location?.name || '', type: '', salary: '', posted: secs(j.first_published || j.updated_at), text: j.content || '' }));
  if (b.kind === 'lever') return (Array.isArray(d) ? d : []).map((j: any) => make({ title: j.text, company: name, url: j.hostedUrl, board: `${name} careers`,
    location: [j.workplaceType === 'remote' ? 'Remote' : '', j.categories?.location || '', j.country || ''].filter(Boolean).join(' · '), type: j.categories?.commitment || '', salary: '', posted: secs(j.createdAt), text: j.descriptionPlain || '' }));
  return (d?.jobs || []).filter((j: any) => j.isListed !== false).map((j: any) => make({ title: j.title, company: name, url: j.jobUrl, board: `${name} careers`,
    location: [j.isRemote ? 'Remote' : '', j.location || ''].filter(Boolean).join(' · '), type: j.employmentType || '', salary: j.compensation?.compensationTierSummary || '', posted: secs(j.publishedAt), text: j.descriptionPlain || '' }));
}
/** A company's own careers page: remote roles count when they don't name a region outside Nigeria's reach. */
export function companyJobOpen(location: string): boolean {
  if (openToNigeria(location)) return true;
  const l = location.toLowerCase();
  return /\bremote\b/.test(l) && !/\b(us|usa|united states|canada|uk|united kingdom|europe|eu|germany|france|spain|india|latam|apac|australia|americas?|north america|est|pst|cet)\b/.test(l);
}

export const READERS: Record<BoardId, (roles: RoleId[]) => Promise<FoundJob[]>> = { himalayas, jobicy: () => jobicy(), remoteok: () => remoteok(), wwr: () => wwr(), remotive: () => remotive(), dribbble: () => dribbble(), jobspresso, hn: () => hn() };
export const MIN_GAP_HOURS: Record<BoardId, number> = { himalayas: 1, jobicy: 1, remoteok: 1, wwr: 1, remotive: 6, dribbble: 3, jobspresso: 3, hn: 12 };
export const MAX_AGE_DAYS = 30;

/** One line under each job: who can apply, type, pay, level. */
export function summary(j: FoundJob) {
  return [`Open to: ${j.location}`, j.type, j.salary, LEVEL_LABEL[j.level]].filter(Boolean).join(' · ');
}
