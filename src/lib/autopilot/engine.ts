import 'server-only';
import { db, type Auth, type Row } from './db';
import { mergeSettings, DAYS, type APSettings } from './defaults';
import { loadItems, type Item } from './content';
import { pickFormat, companyOf } from './pitch';
import { SEQ, LAST_STEP, nextStep, dueAfter, companySize, offerFor, stepTemplate, siteFindings, websiteFromArticle, cleanDrafts, cleanWebsite } from './sequence';
import services from '../../../content/services.json';
import { attachmentFor, ensurePitchLink } from './pitch-server';
import { draftPost, draftOutreach, draftCover, draftBank, answerQuestions, replyToBrief, draftStep } from './ai';
import { findApplyEmail, companyKey, isFreeMail, buildBankAnswers, cleanAnswers, splitQuestions, matchAnswer, greenhouseIds, greenhouseQuestions, isContractRole, unfitReason, jobEmailText, leadEmailText, pickCaseStudy, type Answer } from './apply';
import { sendMailThread, gmailReady, validEmail } from './mail';
import { canPublish, publish } from './platforms';
import { toPurge, remindersDue, reminderEmail } from './trash';
import { SITE_URL } from '../site';
import { ROLE_IDS, BOARD_IDS } from './defaults';
import { BOARDS, READERS, MIN_GAP_HOURS, MAX_AGE_DAYS, OPEN_BOARDS, CAREERS_BOARDS, LEARN_READERS, openToNigeria, companyBoard, readCompanyBoard, companyJobOpen, rolesOf, levelOf, scoreJob, summary, isLearnRole, learnScore, joobleReady, PAID_HINT, locationNotStated, boardsIn, type FoundJob } from './jobsearch';
import { leadBrief, MIN_LEAD_FIT } from './leadbrief';

// LEARN (Autopilot): the brain. Four jobs, all safe by default:
//  1. generate()  - turn your published posts and case studies into drafts, spread across the week
//  2. approve()/reject() - YOU decide; nothing goes out unless your autonomy level allows it
//  3. publishDue() - post what is due (only where an official API token exists, otherwise "ready to post")
//  4. scan()      - read job/lead feeds you added, plus your own Services enquiries
export const getSettings = async (a: Auth): Promise<APSettings> => mergeSettings((await db.getSettingsRaw(a)) as Partial<APSettings>);
export const saveSettings = async (a: Auth, s: APSettings) => db.saveSettingsRaw(a, s as unknown as Row);

// LEARN (speed): run up to `n` jobs at the same time instead of one after another.
async function pool<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }));
  return out;
}
const hist = (h: any, text: string) => [...(Array.isArray(h) ? h : []), { at: new Date().toISOString(), text }];
const hasKey = (k: string | undefined) => !!k;

/** Upcoming slot times (UTC Date objects) on the days you chose, at your post time, in your time zone. */
export function planSlots(s: APSettings, now = new Date(), count = s.perWeek): Date[] {
  const [hh, mm] = (s.postTime || '10:00').split(':').map(Number);
  const out: Date[] = [];
  for (let i = 0; i < 14 && out.length < count; i++) {
    const local = new Date(now.getTime() + s.utcOffsetHours * 3600_000 + i * 86400_000);
    const day = DAYS[(local.getUTCDay() + 6) % 7];
    if (!s.days[day]) continue;
    const slot = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), hh - s.utcOffsetHours, mm));
    if (slot.getTime() > now.getTime() + 30 * 60_000) out.push(slot);
  }
  return out;
}

export async function generate(a: Auth, opts: { itemKey?: string; note?: string } = {}) {
  const s = await getSettings(a);
  if (s.autonomy.publish === 0) return { created: 0, reason: 'Posting is switched off in Settings.' };
  const items = (await loadItems(a)).filter((i) => s.privacy[i.key] !== 'never');
  if (!items.length) return { created: 0, reason: 'No published posts or case studies to use yet.' };

  const existing = await db.list(a, 'ap_posts', {}, { select: 'item_key,status,scheduled_for,platform', limit: 500 });
  const openCount = existing.filter((p) => ['pending', 'scheduled'].includes(p.status)).length;
  const usedCount = new Map<string, number>();
  existing.forEach((p) => usedCount.set(p.item_key, (usedCount.get(p.item_key) || 0) + 1));

  let chosen: Item[];
  if (opts.itemKey) chosen = items.filter((i) => i.key === opts.itemKey);
  else {
    // Least-used first, newest first among ties. Fill only what the week still needs.
    const need = Math.max(0, s.perWeek - Math.ceil(openCount / Math.max(1, Object.values(s.platforms).filter(Boolean).length)));
    chosen = [...items].sort((x, y) => (usedCount.get(x.key) || 0) - (usedCount.get(y.key) || 0) || y.published.localeCompare(x.published)).slice(0, need);
  }
  if (!chosen.length) return { created: 0, reason: 'This week is already planned. Approve or reject the drafts waiting, or raise Posts per week.' };
  const slots = opts.itemKey ? [new Date(Date.now() + 3600_000)] : planSlots(s);
  const platforms = Object.entries(s.platforms).filter(([, on]) => on).map(([p]) => p);
  // Every item × platform is drafted at the same time (6 at once), then saved in ONE request.
  const jobs = chosen.flatMap((item, i) => platforms.map((platform, k) => ({ item, platform, k, slot: slots[i] || slots[slots.length - 1] || new Date(Date.now() + 86400_000) })));
  const rows = await pool(jobs, 6, async ({ item, platform, k, slot }) => {
    const { text, by } = await draftPost({ platform, item, settings: s, pick: (usedCount.get(item.key) || 0) + k });
    const blur = s.privacy[item.key] === 'blur';
    return {
      item_key: item.key, platform, text, link: item.url, source_label: item.title,
      art_url: blur ? '' : item.art || item.image || '',
      status: s.autonomy.publish >= 3 ? 'scheduled' : 'pending',
      scheduled_for: new Date(slot.getTime() + k * 30 * 60_000).toISOString(),
      why: `From ${item.kind === 'work' ? 'your case study' : 'your journal post'} “${item.title}”. Written by ${by}.${blur ? ' Image left out because this item is set to Blur.' : ''}`,
      history: hist([], `Drafted for ${platform} (${by})${opts.note ? ' · ' + opts.note : ''}`),
    };
  });
  await db.insertMany(a, 'ap_posts', rows);
  const created = rows.length;
  if (created) await db.log(a, `Drafted ${created} post${created === 1 ? '' : 's'}`);
  return { created };
}

export async function approvePost(a: Auth, id: string) {
  const s = await getSettings(a);
  const p = await db.get(a, 'ap_posts', id); if (!p) throw new Error('Post not found');
  const auto = s.autonomy.publish >= 2 && canPublish(p.platform);
  return db.update(a, 'ap_posts', id, {
    status: auto ? 'scheduled' : 'prepared',
    scheduled_for: p.scheduled_for || new Date().toISOString(),
    history: hist(p.history, auto ? 'Approved · will post at the scheduled time' : 'Approved · ready for you to post'),
  });
}
export const rejectPost = async (a: Auth, id: string) => { const p = await db.get(a, 'ap_posts', id); return db.update(a, 'ap_posts', id, { status: 'rejected', history: hist(p?.history, 'Rejected') }); };
export const markPosted = async (a: Auth, id: string, url = '') => { const p = await db.get(a, 'ap_posts', id); return db.update(a, 'ap_posts', id, { status: 'published', published_at: new Date().toISOString(), external_url: url || null, history: hist(p?.history, 'Marked as posted by you') }); };
/** Moves a post to Deleted. The database stamps the time itself; it can be restored for 30 days. */
export async function deletePost(a: Auth, id: string) {
  const p = await db.get(a, 'ap_posts', id); if (!p) throw new Error('Post not found');
  if (p.deleted_at) return p;
  return db.update(a, 'ap_posts', id, { deleted_at: new Date().toISOString(), history: hist(p.history, 'Deleted by you (kept 30 days)') });
}
/** Brings a deleted post back to the group it was in. */
export async function restorePost(a: Auth, id: string) {
  const p = await db.get(a, 'ap_posts', id); if (!p) throw new Error('Post not found');
  if (!p.deleted_at) return p;
  return db.update(a, 'ap_posts', id, { deleted_at: null, history: hist(p.history, 'Restored by you') });
}

/** Scheduled runs only: emails you 7 and 3 days before deleted posts go, then removes the ones past 30 days. */
export async function tidyDeleted(a: Auth) {
  const rows = await db.list(a, 'ap_posts', { deleted_at: { not: null } }, { select: 'id,deleted_at,delete_reminded,platform,text', limit: 500 }).catch(() => [] as Row[]);
  const now = new Date();
  let reminded = 0, removed = 0;
  const due = remindersDue(rows as never, now);
  const to = String((services as Row).contact?.email || '');
  if (due.length && gmailReady() && validEmail(to)) {
    const m = reminderEmail(due, `${SITE_URL}/admin/autopilot?tab=posts&view=deleted`);
    await sendMailThread({ to, subject: m.subject, text: m.text });
    for (const x of due) { await db.update(a, 'ap_posts', x.row.id, { delete_reminded: x.stage }); reminded++; }
  }
  for (const r of toPurge(rows as never, now)) { await db.remove(a, 'ap_posts', r.id); removed++; }
  if (reminded || removed) await db.log(a, `Deleted posts: ${reminded ? `reminder sent for ${reminded}` : ''}${reminded && removed ? ', ' : ''}${removed ? `${removed} removed for good` : ''}`);
  return { reminded, removed };
}

export async function editPost(a: Auth, id: string, text: string) {
  const p = await db.get(a, 'ap_posts', id); if (!p) throw new Error('Post not found');
  return db.update(a, 'ap_posts', id, { text, history: hist(p.history, 'Edited by you') });
}

// ---- LinkedIn: journal posts go out with their swipeable PDF carousel ----
type Social = { pdf?: string; linkedin?: string };
let socialCache: { at: number; data: Record<string, Social> } | null = null;
async function socialIndex(): Promise<Record<string, Social>> {
  if (socialCache && Date.now() - socialCache.at < 10 * 60_000) return socialCache.data;
  try {
    const r = await fetch(`${SITE_URL}/assets/social/index.json`, { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
    socialCache = { at: Date.now(), data: r.ok ? await r.json() : {} };
  } catch { socialCache = { at: Date.now(), data: {} }; }
  return socialCache.data;
}
/** The carousel PDF for 'post:<slug>' items, if that post has one. */
async function carouselFor(itemKey?: string | null) {
  const slug = String(itemKey || '').startsWith('post:') ? String(itemKey).slice(5) : '';
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  const e = (await socialIndex())[slug];
  return e?.pdf ? { url: `${SITE_URL}/assets/social/${slug}/${e.pdf}`, title: slug.replace(/-/g, ' ') } : null;
}

/**
 * Shares one journal post on LinkedIn: the LinkedIn caption from its social pack (or the excerpt and link),
 * with the PDF carousel. Posts straight away when LinkedIn is connected; otherwise it is kept ready to copy.
 * Without `force`, a post already shared on LinkedIn is not shared again.
 */
export async function shareJournalPost(a: Auth, post: { slug: string; title: string; excerpt: string }, force = false) {
  const item_key = `post:${post.slug}`;
  if (!force) {
    const done = await db.list(a, 'ap_posts', { item_key, platform: 'LinkedIn', status: 'published' }, { limit: 1, select: 'id' });
    if (done.length) return { status: 'already' as const };
  }
  const link = `${SITE_URL}/blog/${post.slug}`;
  const caption = (await socialIndex())[post.slug]?.linkedin;
  const text = (caption || `${post.title}\n\n${post.excerpt}\n\nRead the full story: ${link}`).slice(0, 3000);
  const row = await db.insert(a, 'ap_posts', { item_key, platform: 'LinkedIn', text, link, source_label: post.title.slice(0, 120), status: 'prepared', history: hist([], 'Made when the post went live') });
  if (!canPublish('LinkedIn')) {
    await db.log(a, `LinkedIn post ready to copy: ${post.title}`);
    return { status: 'prepared' as const };
  }
  try {
    const doc = await carouselFor(item_key);
    const r = await publish({ platform: 'LinkedIn', text, doc_url: doc?.url, doc_title: post.title });
    await db.update(a, 'ap_posts', row.id, { status: 'published', published_at: new Date().toISOString(), external_url: r.url || null, history: hist(row.history, doc ? 'Posted with the carousel' : 'Posted') });
    await db.log(a, `Posted on LinkedIn: ${post.title}`);
    return { status: 'published' as const, url: r.url };
  } catch (e: any) {
    const msg = String(e.message || e).slice(0, 300);
    await db.update(a, 'ap_posts', row.id, { status: 'failed', error: msg, history: hist(row.history, 'Failed to post') });
    return { status: 'failed' as const, error: msg };
  }
}

export async function publishDue(a: Auth) {
  const s = await getSettings(a);
  const due = await db.list(a, 'ap_posts', { status: 'scheduled', scheduled_for: { lte: new Date().toISOString() } }, { order: 'scheduled_for.asc', limit: 20 });
  let ok = 0, failed = 0;
  for (const p of due) {
    if (s.autonomy.publish < 2 || !canPublish(p.platform)) { await db.update(a, 'ap_posts', p.id, { status: 'prepared', history: hist(p.history, 'Due, but cannot post by API here. Ready for you to post.') }); continue; }
    try {
      const doc = p.platform === 'LinkedIn' ? await carouselFor(p.item_key) : null;
      const r = await publish({ platform: p.platform, text: p.text, art_url: p.art_url, doc_url: doc?.url, doc_title: doc?.title });
      await db.update(a, 'ap_posts', p.id, { status: 'published', published_at: new Date().toISOString(), external_url: r.url || null, history: hist(p.history, 'Posted') });
      ok++;
    } catch (e: any) {
      await db.update(a, 'ap_posts', p.id, { status: 'failed', error: String(e.message || e).slice(0, 300), history: hist(p.history, 'Failed to post') });
      failed++;
    }
  }
  if (ok || failed) await db.log(a, `Posted ${ok}, failed ${failed}`);
  return { published: ok, failed };
}

// ---- Jobs & leads from feeds you added (RSS/Atom only: public feeds meant to be read) ----
function parseFeed(xml: string) {
  const out: { title: string; link: string; desc: string }[] = [];
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/g) || [];
  const pick = (b: string, tag: string) => (b.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i')) || [])[1] || '';
  const strip = (t: string) => t.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  for (const b of blocks) {
    const link = pick(b, 'link').trim() || (b.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || '';
    out.push({ title: strip(pick(b, 'title')), link: strip(link), desc: strip(pick(b, 'description') || pick(b, 'summary') || pick(b, 'content')).slice(0, 1500) });
  }
  return out.filter((x) => x.title && x.link);
}
// Startups that just raised money (a new round usually means hiring, design included). Public news feeds only.
// LEARN (wider client search): Africa-first tech news (TechCabal, Techpoint Africa, Disrupt Africa) plus global startup
// news (TechCrunch, Crunchbase News, EU-Startups, Tech.eu). A feed that fails is skipped and named in the activity log.
const FUNDING_FEEDS = [
  { url: 'https://techcrunch.com/category/startups/feed/', source: 'TechCrunch' },
  { url: 'https://techcabal.com/feed/', source: 'TechCabal' },
  { url: 'https://techpoint.africa/feed/', source: 'Techpoint Africa' },
  { url: 'https://disrupt-africa.com/feed/', source: 'Disrupt Africa' },
  { url: 'https://news.crunchbase.com/feed/', source: 'Crunchbase News' },
  { url: 'https://www.eu-startups.com/feed/', source: 'EU-Startups' },
  { url: 'https://tech.eu/feed/', source: 'Tech.eu' },
];
const RAISE = /^(.*?)\s+(?:raises?|raised|secures?|bags?|lands?|closes?|nabs?|snags?|gets|picks up|scores|attracts|announces)\b[^.]*?(?:\$|€|£|₦|usd\s?)\s?[\d.,]+\s?(?:m|mn|million|k|b|bn|billion)\b/i;
async function readFunding() {
  const out: { company: string; title: string; link: string; source: string }[] = [];
  const failed: string[] = [];
  await Promise.all(FUNDING_FEEDS.map(async (f) => {
    const r = await fetch(f.url, { headers: { 'User-Agent': 'NoskshadeAutopilot/1.0 (+' + SITE_URL + ')' }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (!r || !r.ok) { failed.push(`${f.source}${r ? ' ' + r.status : ''}`); return; }
    for (const it of parseFeed(await r.text()).slice(0, 40)) {
      const t = it.title.replace(/&#8217;|&rsquo;/g, '’');
      const m = RAISE.exec(t);
      if (!m || /\b(fund|funds|vc|investors?|venture firm)\b/i.test(m[1])) continue; // skip investors raising their own funds
      const company = m[1].split(',')[0].replace(/^.*\b(?:startup|start-up|fintech|edtech|healthtech|company|firm|platform|maker|provider)\s+/i, '').trim();
      out.push({ company: company || t.slice(0, 60), title: t, link: it.link, source: f.source });
    }
  }));
  if (failed.length === FUNDING_FEEDS.length) throw new Error('no news feed could be read');
  return Object.assign(out, { failed });
}

const score = (text: string, skills: string[]) => {
  const t = text.toLowerCase(); const hits = skills.filter((k) => t.includes(k.toLowerCase())).length;
  return hits ? Math.min(98, 55 + hits * 12) : 0;
};

export async function scan(a: Auth) {
  // Settings, feeds and what we already have, all fetched at the same time.
  const [s, sources, haveJobs, haveLeads, known] = await Promise.all([
    getSettings(a), db.list(a, 'ap_sources', { enabled: true }), db.existing(a, 'ap_jobs', 'source_url'), db.existing(a, 'ap_leads', 'source_url'),
    db.list(a, 'ap_jobs', {}, { select: 'title,company', limit: 2000 }),
  ]);
  const newJobs: Row[] = [], newLeads: Row[] = [];
  let errors = 0; const failed: string[] = [];
  const roles = ROLE_IDS.filter((r) => s.roles[r]);
  const seen = new Set(known.map((j) => `${String(j.title).toLowerCase()}|${String(j.company).toLowerCase()}`));
  const oldest = Date.now() / 1000 - MAX_AGE_DAYS * 86400;
  // LEARN (what each board found): every board's jobs are counted at each check, so Settings → Jobs can show
  // "read 120, kept 9" per board. A board that keeps nothing for days is worth switching off.
  const stats: Record<string, { read: number; kept: number; at: string }> = {};
  const count = (b: string, k: 'read' | 'kept', n = 1) => { (stats[b] ||= { read: 0, kept: 0, at: new Date().toISOString() })[k] += n; };
  // Careers pages named in any job we read (Greenhouse, Lever, Ashby): read as whole boards on later runs.
  const found = new Set<string>();
  const keep = (j: FoundJob, open: boolean, board?: string): boolean => {
    boardsIn(`${j.url} ${j.text}`).forEach((u) => found.add(u));
    // A listing that only says "Remote" is kept when you allow it, marked so you check who can apply first.
    let unstated = false;
    if (!open && s.openUnknown && locationNotStated(j.location)) { j = { ...j, location: 'See listing (who can apply isn’t stated)' }; open = true; unstated = true; }
    if (!j.url || !j.title || !j.roles.some((r) => s.roles[r]) || !s.levels[j.level] || !open) return false;
    // Remote roles you can take from Nigeria only: not hybrid or on-site, not "US citizens only" in the description.
    if (unfitReason({ title: j.title, location: j.location, type: j.type, text: j.text })) return false;
    if (j.posted && j.posted < oldest) return false;
    const key = `${j.title.toLowerCase()}|${j.company.toLowerCase()}`;
    if (haveJobs.has(j.url) || seen.has(key)) return false; // same job from two boards counts once
    const m = scoreJob(j, s.skills) - (unstated ? 6 : 0); if (m < s.minMatch) return false;
    haveJobs.add(j.url); seen.add(key);
    if (board) count(board, 'kept');
    // Where to apply: an address only if the listing itself gives one; otherwise you apply on the listing's own page.
    const to = findApplyEmail(j.text);
    newJobs.push({ title: j.title, company: j.company, match: m, source_url: j.url, source: j.board, description: `${summary(j)}\n\n${j.text}`.slice(0, 1800), apply_method: to ? 'email' : 'form', apply_email: to, apply_url: j.url, job_type: isContractRole(`${j.type} ${j.title}`) ? 'contract' : '', history: hist([], `Found on ${j.board}${to ? ' · apply by email' : ' · apply on their site'}`) });
    return true;
  };

  // 1. The built-in job boards (each read no more often than it asks).
  const runs = { ...s.boardRuns }; const now = Date.now();
  const due = roles.length ? BOARD_IDS.filter((b) => s.boards[b] && (b !== 'jooble' || joobleReady()) && now - Date.parse(runs[b] || '1970-01-01') >= MIN_GAP_HOURS[b] * 3600_000) : [];
  const designBoards = Promise.all(due.map(async (b) => {
    try {
      const list = await READERS[b](roles);
      runs[b] = new Date().toISOString(); count(b, 'read', list.length);
      // Himalayas is asked only for jobs open to Nigeria, and Real Work From Anywhere lists only work-from-anywhere
      // jobs; the others are checked here.
      list.forEach((j) => keep(j, OPEN_BOARDS.includes(b) || (CAREERS_BOARDS.includes(b) ? companyJobOpen(j.location) : openToNigeria(j.location)), b));
    } catch (e: any) { errors++; failed.push(`${BOARDS.find((x) => x.id === b)?.label || b} (${String(e?.message || e).slice(0, 80)})`); }
  }));

  // 1b. Opportunities: paid beginner software roles (every 6 hours, when switched on in Settings → Jobs).
  // 1a. Company careers boards found inside earlier job posts: up to 12 a run, each read at most every 12 hours.
  const yours = new Set(sources.map((x) => String(x.url || '').toLowerCase().replace(/\/+$/, '')));
  const companyRuns = { ...s.companyRuns };
  const companyDue = s.companyBoards.filter((u) => !yours.has(u) && now - Date.parse(companyRuns[u] || '1970-01-01') >= 12 * 3600_000).slice(0, 12);
  const companyBoards = (async () => {
    for (let i = 0; i < companyDue.length; i += 4) await Promise.all(companyDue.slice(i, i + 4).map(async (u) => {
      try {
        const list = await readCompanyBoard(u, '');
        companyRuns[u] = new Date().toISOString(); count('companies', 'read', list.length);
        list.forEach((j) => keep({ ...j, board: `${j.company} careers` }, companyJobOpen(j.location), 'companies'));
      } catch { companyRuns[u] = new Date().toISOString(); /* a closed board is skipped quietly and tried again in 12 hours */ }
    }));
  })();

  // Read at the same time as the design boards, so a run takes no longer than before.
  const newOpps: Row[] = [];
  const learnDue = s.learn && now - Date.parse(runs.learn || '1970-01-01') >= 6 * 3600_000;
  const learnBoards = !learnDue ? Promise.resolve() : (async () => {
    await Promise.all(LEARN_READERS.filter((r) => r.id !== 'jooble' || joobleReady()).map(async (r) => {
      try {
        const list = await r.read(); count('learn:' + r.id, 'read', list.length);
        for (const j of list) {
          if (!j.url || !j.title || !isLearnRole(j.title, j.text)) continue;
          if (r.open === 'check' && !openToNigeria(j.location)) continue;
          if (unfitReason({ title: j.title, location: j.location, type: j.type, text: j.text })) continue;
          if (j.posted && j.posted < oldest) continue;
          const key = `${j.title.toLowerCase()}|${j.company.toLowerCase()}`;
          if (haveJobs.has(j.url) || seen.has(key)) continue;
          haveJobs.add(j.url); seen.add(key); count('learn:' + r.id, 'kept');
          const paid = PAID_HINT.test(`${j.title} ${j.text}`) || !!j.salary;
          newOpps.push({ title: j.title, company: j.company, match: learnScore(j), source_url: j.url, source: j.board, track: 'learn', apply_method: 'form', apply_email: null, apply_url: j.url,
            description: `${summary(j)}${paid ? ' · Says it is paid' : ' · Pay not stated: check before applying'}\n\n${j.text}`.slice(0, 1800), history: hist([], `Found on ${j.board} · Opportunity`) });
        }
      } catch (e: any) { errors++; failed.push(`Opportunities on ${r.label} (${String(e?.message || e).slice(0, 80)})`); }
    }));
    runs.learn = new Date().toISOString();
  })();
  await Promise.all([designBoards, learnBoards, companyBoards]);
  const boards = [...new Set([...s.companyBoards, ...found])].slice(0, 80);
  if (due.length || Object.keys(stats).length || boards.length !== s.companyBoards.length)
    await saveSettings(a, { ...s, boardRuns: runs, boardStats: { ...s.boardStats, ...stats }, companyBoards: boards, companyRuns }).catch(() => {});

  // 2. Feeds and company career pages you added.
  await Promise.all(sources.map(async (src) => {
    try {
      if (src.kind === 'jobs' && companyBoard(src.url)) {
        (await readCompanyBoard(src.url, src.label)).forEach((j) => { keep(j, companyJobOpen(j.location)); });
        return;
      }
      const res = await fetch(src.url, { headers: { 'User-Agent': 'NoskshadeAutopilot/1.0 (+' + SITE_URL + ')' }, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(String(res.status));
      const label = src.label || new URL(src.url).hostname;
      for (const f of parseFeed(await res.text()).slice(0, 50)) {
        if (src.kind === 'jobs') {
          const [title, company = ''] = f.title.split(/\s+(?:at|@|–|\|)\s+/);
          const j: FoundJob = { title, company, url: f.link, board: label, location: '', type: '', salary: '', posted: 0, text: f.desc, roles: rolesOf(title), level: levelOf(title) };
          // A feed you chose yourself: location is often missing, so it isn't used to drop jobs.
          keep({ ...j, location: /\b(worldwide|anywhere|africa|nigeria|emea)\b/i.exec(f.desc)?.[0] || 'See listing' }, true);
        } else {
          const m = score(f.title + ' ' + f.desc, s.skills);
          if (m < s.minMatch || haveLeads.has(f.link)) continue; haveLeads.add(f.link);
          newLeads.push({ name: f.title.slice(0, 80), kind: 'Possible client', fit: m, signal: f.desc.slice(0, 200), source: label, source_url: f.link, contact_method: 'manual', contact_url: f.link, history: hist([], 'Found') });
        }
      }
    } catch (e: any) { errors++; failed.push(`${src.label || src.url} (${String(e?.message || e).slice(0, 80)})`); }
  }));

  // 2b. Client leads are clients only: contract and freelance ROLES are job openings, so they stay under Jobs (labelled Contract).
  const fundingDue = now - Date.parse(runs.funding || '1970-01-01') >= 6 * 3600_000;
  if (fundingDue) {
    try {
      const found = await readFunding();
      runs.funding = new Date().toISOString();
      if (found.failed.length) failed.push(`News feeds (${found.failed.join(', ').slice(0, 120)})`);
      for (const f of found) {
        if (haveLeads.has(f.link)) continue; haveLeads.add(f.link);
        // The brief scores how likely they are to need your kind of design work; hardware-only news is left out.
        const b = leadBrief({ name: f.company, kind: 'Just raised money', signal: f.title, source: f.source });
        if (b.fit < MIN_LEAD_FIT) continue;
        newLeads.push({ name: f.company.slice(0, 80), kind: 'Just raised money', fit: b.fit, signal: f.title.slice(0, 200), source: f.source, source_url: f.link, contact_method: 'manual', contact_url: f.link, history: hist([], `Funding news on ${f.source} · ${b.sectorLabel}`) });
      }
      await saveSettings(a, { ...(await getSettings(a)), boardRuns: runs }).catch(() => {});
    } catch (e: any) { errors++; failed.push(`Funding news (${String(e?.message || e).slice(0, 80)})`); }
  }

  // 3. Your own Services briefs are the warmest leads.
  try {
    const enq = await db.rawPublic(a, 'enquiries?select=id,data,created_at&order=created_at.desc&limit=30');
    for (const e of enq) {
      const d = e.data || {}; if (!d.name) continue;
      const key = `enquiry:${e.id}`; if (haveLeads.has(key)) continue; haveLeads.add(key);
      newLeads.push({ name: d.company ? `${d.name} · ${d.company}` : d.name, kind: 'Brief from your site', fit: 95, signal: String(d.message || '').slice(0, 200), source: 'Services form', source_url: key, contact: validEmail(d.email) ? String(d.email).toLowerCase() : '', contact_method: validEmail(d.email) ? 'email' : 'manual', ...replyToBrief(d), history: hist([], 'Came in through your Services page') });
    }
  } catch { /* enquiries not reachable: skip */ }
  newJobs.sort((x, y) => y.match - x.match); newOpps.sort((x, y) => y.match - x.match);
  await Promise.all([db.insertMany(a, 'ap_jobs', [...newJobs.slice(0, 150), ...newOpps.slice(0, 60)], 'source_url'), db.insertMany(a, 'ap_leads', newLeads, 'source_url')]);
  const jobs = Math.min(150, newJobs.length), leads = newLeads.length, opps = Math.min(60, newOpps.length);
  if (jobs || leads || opps) await db.log(a, `Found ${jobs} job${jobs === 1 ? '' : 's'}, ${opps} opportunit${opps === 1 ? 'y' : 'ies'} and ${leads} lead${leads === 1 ? '' : 's'}`);
  const per = Object.entries(stats).filter(([k]) => !k.startsWith('learn:')).map(([k, v]) => `${BOARDS.find((x) => x.id === k)?.label || (k === 'companies' ? 'Company careers pages' : k)} ${v.kept}/${v.read}`);
  if (per.length) await db.log(a, `Job boards (kept/read): ${per.join(' · ')}`.slice(0, 500));
  if (failed.length) await db.log(a, `Couldn't read: ${failed.join('; ')}`.slice(0, 500));
  return { jobs, opps, leads, errors, failed, boards: due.length, sources: sources.length + due.length };
}

export async function prepareLead(a: Auth, id: string) {
  const s = await getSettings(a);
  const l = await db.get(a, 'ap_leads', id); if (!l) throw new Error('Lead not found');
  const cases = (await loadItems(a)).filter((i) => i.kind === 'work');
  const best = pickCaseStudy(l as any, cases);
  const projects = [best, ...cases.filter((c) => c !== best)].filter(Boolean).slice(0, 3).map((i) => i!.title);
  const o = await draftOutreach({ lead: l as any, settings: s, projects });
  return db.update(a, 'ap_leads', id, { ...o, case_study_slug: best?.slug || null, history: hist(l.history, `Approach drafted${best ? ' · case study: ' + best.title : ''}`) });
}
/**
 * LEARN (reading the real form): the saved link is often the job board's page or a redirect. Follow it to
 * the company's hiring page; when that is Greenhouse (which publishes each form's questions), read them.
 * The page itself is untrusted: only the Greenhouse job id is taken from it, nothing else.
 */
async function formQuestionsFor(url: string): Promise<string[]> {
  try {
    if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(url) || /^https:\/\/(localhost|127\.|10\.|192\.168\.|169\.254\.)/i.test(url)) return [];
    let ids = greenhouseIds(url);
    if (!ids) {
      const res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'NoskshadeAutopilot/1.0 (+' + SITE_URL + ')' }, signal: AbortSignal.timeout(6_000) });
      ids = greenhouseIds(res.url) || (res.ok ? greenhouseIds((await res.text()).slice(0, 400_000)) : null);
    }
    if (!ids) return [];
    const r = await fetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(ids.board)}/jobs/${ids.id}?questions=true`, { signal: AbortSignal.timeout(6_000) });
    return r.ok ? greenhouseQuestions(await r.json()) : [];
  } catch { return []; }
}

export async function prepareJob(a: Auth, id: string) {
  const s = await getSettings(a);
  const j = await db.get(a, 'ap_jobs', id); if (!j) throw new Error('Job not found');
  const projects = (await loadItems(a)).filter((i) => i.kind === 'work').slice(0, 4).map((i) => i.title);
  const form = j.apply_method !== 'email';
  const [cover, bank, formQs] = await Promise.all([
    draftCover({ job: j as any, settings: s, projects, siteUrl: SITE_URL }),
    form ? draftBank({ job: j as any, settings: s, projects, siteUrl: SITE_URL }) : null,
    form ? formQuestionsFor(String(j.apply_url || j.source_url || '')) : Promise.resolve([] as string[]),
  ]);
  let answers: Answer[] | null = null;
  if (bank) {
    const bankOnly = buildBankAnswers({ job: j as any, s, siteUrl: SITE_URL, bank: bank.bank, source: j.source });
    const fromAi = await answerQuestions({ job: j as any, questions: formQs, settings: s, projects, siteUrl: SITE_URL });
    const formAnswers = formQs.map((q, i) => ({ q, a: fromAi[i] || matchAnswer(q, bankOnly) }));
    const pasted = cleanAnswers(j.form_answers).filter((x) => x.from === 'pasted'); // keep what you added yourself
    answers = [...pasted, ...buildBankAnswers({ job: j as any, s, siteUrl: SITE_URL, bank: bank.bank, formQs: formAnswers, source: j.source }).filter((x) => !pasted.some((p) => p.q.toLowerCase() === x.q.toLowerCase()))];
  }
  return db.update(a, 'ap_jobs', id, {
    cover, subject: `Application: ${j.title}${j.company ? ' · ' + j.company : ''}`,
    ...(answers ? { form_answers: answers } : {}),
    history: hist(j.history, answers ? `Cover letter and ${answers.filter((x) => !x.yours).length} answers drafted${formQs.length ? ` (${formQs.length} questions read from the form)` : ''}` : 'Cover letter drafted'),
  });
}

/** Questions you pasted from the form: answered for this role, added at the top of the answers. */
export async function answerPasted(a: Auth, id: string, text: string) {
  const s = await getSettings(a);
  const j = await db.get(a, 'ap_jobs', id); if (!j) throw new Error('Job not found');
  const have = cleanAnswers(j.form_answers);
  const qs = splitQuestions(text).filter((q) => !have.some((h) => h.q.toLowerCase() === q.toLowerCase()));
  if (!qs.length) return { added: 0 };
  const projects = (await loadItems(a)).filter((i) => i.kind === 'work').slice(0, 4).map((i) => i.title);
  const fromAi = await answerQuestions({ job: j as any, questions: qs, settings: s, projects, siteUrl: SITE_URL });
  const fresh = cleanAnswers(qs.map((q, i) => { const ans = fromAi[i] || matchAnswer(q, have); return { q, a: ans, from: 'pasted', ...(ans ? {} : { yours: true }) }; }));
  await db.update(a, 'ap_jobs', id, { form_answers: [...fresh, ...have].slice(0, 80), history: hist(j.history, `You added ${fresh.length} question${fresh.length === 1 ? '' : 's'} from the form`) });
  return { added: fresh.length, answered: fresh.filter((x) => x.a).length };
}

/** Open jobs that aren't remote or aren't open to Nigeria (checked again with today's rules). Nothing is deleted. */
export function unfitOf(j: Row) {
  const first = String(j.description || '').split('\n')[0];
  const loc = first.startsWith('Open to:') && first.includes(' · ') ? first.replace(/^Open to:\s*/, '').split(' · ')[0] : undefined;
  return unfitReason({ title: j.title, location: loc, text: String(j.description || '').replace(/<[^>]+>/g, ' ') });
}
export async function hideUnfit(a: Auth) {
  const open = await db.list(a, 'ap_jobs', { status: { in: ['new', 'approved'] } }, { limit: 500 });
  let n = 0;
  for (const j of open) {
    const why = unfitOf(j); if (!why) continue;
    await db.update(a, 'ap_jobs', j.id, { status: 'skipped', history: hist(j.history, `Hidden by the remote-only rule: ${why}`) });
    n++;
  }
  if (n) await db.log(a, `Hid ${n} job${n === 1 ? '' : 's'} that aren't remote or open to Nigeria`);
  return n;
}

// ---- Sending (job applications and pitches) ----
// LEARN (sending): you press Approve, then the server, not your browser:
//  1. checks the job/lead is yours to send (your admin login reads it), and that Gmail and your CV are ready
//  2. claims it (one step in the database, so a double press sends once)
//  3. writes the send to ap_sends; the database refuses it past the daily limit or for an opted-out address
//  4. sends from your Gmail, then marks it sent. If Gmail fails, the claim is released so you can retry.
const SVC: Auth = { service: true };
const CV_FILE = 'cv.pdf';
export const sendingReady = () => gmailReady() && !!process.env.SUPABASE_SERVICE_ROLE_KEY;

async function deliver(o: { table: 'ap_jobs' | 'ap_leads'; row: Row; kind: 'job' | 'reply' | 'cold'; to: string; mail: Parameters<typeof sendMailThread>[0]; after: Row; note: string; step?: number; afterSent?: (r: { id: string; threadId: string }) => Row }) {
  if (!sendingReady()) throw new Error('Email sending isn’t set up yet. Add the Gmail settings and the server key in Netlify (see AUTOPILOT.md).');
  const claimed = await db.claimSend(SVC, o.table, o.row.id, { send_state: 'sending', send_error: null });
  if (!claimed) throw new Error('This one was already sent, or is being sent right now.');
  let logId = '';
  try {
    logId = (await db.insert(SVC, 'ap_sends', { kind: o.kind, ref_id: o.row.id, to_email: o.to, company_key: companyKey(o.to), ...(o.step ? { step: o.step } : {}) })).id;
  } catch (e) {
    // The database said no (daily limit, opted out, or this company already got a pitch). Nothing was sent.
    const raw = String((e as Error).message || e);
    const said = /"message":"([^"]{1,200})"/.exec(raw)?.[1] || 'Couldn’t log the send, so nothing was sent.';
    const msg = /duplicate|unique/i.test(said) ? (o.step ? `Step ${o.step} already went to this company, so it isn’t sent again.` : 'You already pitched this company, so it isn’t emailed again.') : said;
    await db.update(SVC, o.table, o.row.id, { send_state: 'failed', send_error: msg }).catch(() => {});
    throw new Error(msg);
  }
  let sent = { id: '', threadId: '' };
  try {
    sent = await sendMailThread(o.mail);
  } catch (e) {
    const msg = String((e as Error).message || e).slice(0, 200);
    console.error('Autopilot send failed', o.table, o.row.id, msg);
    await db.remove(SVC, 'ap_sends', logId).catch(() => {});
    await db.update(SVC, o.table, o.row.id, { send_state: 'failed', send_error: msg }).catch(() => {});
    throw new Error(msg);
  }
  // Gmail has sent it. If marking it fails, it stays "sending", which blocks a second send (the safe way round).
  try {
    await db.update(SVC, o.table, o.row.id, { ...o.after, send_state: 'sent', sent_at: new Date().toISOString(), sent_message_id: sent.id, send_error: null, history: hist(o.row.history, o.note), ...(o.afterSent ? o.afterSent(sent) : {}) });
    await db.log(SVC, o.note).catch(() => {});
  } catch (e) { console.error('Sent, but could not mark it as sent', o.table, o.row.id, (e as Error).message); }
}

/** Approve on a job that takes applications by email: sends the cover letter, portfolio link and CV. */
export async function sendJob(you: Auth, id: string) {
  const s = await getSettings(you);
  const j = await db.get(you, 'ap_jobs', id); if (!j) throw new Error('Job not found');
  if (j.apply_method !== 'email' || !validEmail(j.apply_email)) throw new Error('This job doesn’t take applications by email. Use Open application instead.');
  if (!String(j.cover || '').trim()) throw new Error('Write the cover letter first.');
  const cv = await db.privateFile(you, CV_FILE);
  if (!cv) throw new Error('Upload your CV first (Supabase → Storage → private-docs → cv.pdf, see AUTOPILOT.md).');
  await deliver({
    table: 'ap_jobs', row: j, kind: 'job', to: j.apply_email,
    mail: { to: j.apply_email, subject: j.subject || `Application: ${j.title}`, text: jobEmailText(j.cover, SITE_URL, s.cvName), attachment: { name: s.cvName, bytes: cv } },
    after: { status: 'applied' }, note: `Applied by email to ${j.apply_email} with your CV`,
  });
}

/** Approve on a lead with an email address: sends the pitch (or your reply to their brief). No CV. */
export async function sendLead(you: Auth, id: string, origin: string = SITE_URL) {
  const s = await getSettings(you);
  const l = await db.get(you, 'ap_leads', id); if (!l) throw new Error('Lead not found');
  if (l.contact_method !== 'email' || !validEmail(l.contact)) throw new Error('This lead has no email address. Use Open and send it yourself.');
  if (!String(l.msg || '').trim()) throw new Error('Write the message first.');
  const cold = l.kind !== 'Brief from your site';
  if (cold) throw new Error('Clients you found go out in steps now: use “Approve & send step” on the client’s page.');
  const cs = l.case_study_slug ? (await loadItems(you)).find((i) => i.kind === 'work' && i.slug === l.case_study_slug) : null;
  // LEARN: the one-pager (PDF) or intro card (PNG) goes with the email, by the client's format.
  // The pitch-page format sends a private link instead. If the file can't be drawn, the email still goes.
  const { fmt } = pickFormat(l);
  const pitchUrl = fmt === 1 ? await ensurePitchLink(you, l).catch(() => null) : null;
  const file = fmt === 1 ? null : await attachmentFor(you, l, origin).catch((e) => { console.error('Pitch file failed', id, (e as Error).message); return null; });
  const text = leadEmailText({ msg: l.msg, siteUrl: SITE_URL, caseUrl: cs?.url, pitchUrl: pitchUrl || undefined, signature: s.signature, cold, postalAddress: s.postalAddress });
  const who = String(l.name || '').split(' · ')[0].slice(0, 60);
  const subject = cold ? `Product design for ${who}` : `Re: your brief${who ? ', ' + who.split(' ')[0] : ''}`;
  const extra = file ? (file.type === 'application/pdf' ? ' with your one-pager' : ' with your intro card') : pitchUrl ? ' with your pitch page link' : '';
  await deliver({
    table: 'ap_leads', row: l, kind: cold ? 'cold' : 'reply', to: l.contact,
    mail: { to: l.contact, subject, text, ...(file ? { attachment: { name: file.name, bytes: file.bytes, type: file.type } } : {}) }, after: { status: 'sent' },
    note: `${cold ? 'Pitch' : 'Reply'} sent to ${l.contact}${extra}${cs ? ' and the ' + cs.title + ' case study' : ''}`,
  });
}

// ---------- Step-by-step outreach (clients you found, not briefs) ----------
// LEARN: see lib/autopilot/sequence.ts for the four steps. Here the server drafts a step, sends it (email) or
// records that you sent it (DM), and moves the client on. Which step a client is on is written with the server
// key only; the database refuses it from anywhere else and keeps steps in order, 2 days apart.
const isCold = (l: Row) => l.kind !== 'Brief from your site';

/** Reads a company's home page for step 2. https only, public hosts only, at most two redirects, 2 MB, 8 seconds. */
async function readSite(url: string): Promise<{ html: string; ms: number; bytes: number } | null> {
  let u = cleanWebsite(url); const t0 = Date.now();
  for (let hop = 0; u && hop < 3; hop++) {
    try {
      const res = await fetch(u, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NoskshadeAutopilot/1.0; +' + SITE_URL + ')', Accept: 'text/html' }, signal: AbortSignal.timeout(8_000) });
      if (res.status >= 300 && res.status < 400) { u = cleanWebsite(new URL(res.headers.get('location') || '', u).toString()); continue; }
      if (!res.ok || !/html/i.test(res.headers.get('content-type') || '')) return null;
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength > 2_000_000) return { html: '', ms: Date.now() - t0, bytes: buf.byteLength };
      return { html: new TextDecoder().decode(buf), ms: Date.now() - t0, bytes: buf.byteLength };
    } catch { return null; }
  }
  return null;
}

/** Drafts the next step for one client from your facts (and the AI, when it's set up). Sends nothing. */
export async function prepareStep(a: Auth, id: string) {
  const s = await getSettings(a);
  const l = await db.get(a, 'ap_leads', id); if (!l) throw new Error('Lead not found');
  if (!isCold(l)) throw new Error('Briefs from your site get one reply, not steps.');
  const { n } = nextStep(l); if (!n) throw new Error('This client has no steps left.');
  let website: string | null = l.website || null;
  if (!website && /^https:\/\//.test(String(l.source_url || ''))) {
    try {
      const res = await fetch(l.source_url, { headers: { 'User-Agent': 'NoskshadeAutopilot/1.0 (+' + SITE_URL + ')' }, signal: AbortSignal.timeout(8_000) });
      if (res.ok) website = cleanWebsite(websiteFromArticle((await res.text()).slice(0, 800_000), companyOf(l.name)));
    } catch { /* their website stays empty: you can add it on the client's page */ }
  }
  const findings = n === 2 && website ? await readSite(website).then((r) => (r ? siteFindings(r.html, r.ms, r.bytes) : [])) : [];
  const cases = (await loadItems(a)).filter((i) => i.kind === 'work');
  const best = (l.case_study_slug && cases.find((c) => c.slug === l.case_study_slug)) || pickCaseStudy(l as any, cases);
  const size = companySize(l);
  const ctx = { name: l.name, signal: l.signal, size, website: website || undefined, findings, caseTitle: best?.title, caseUrl: best?.url, firstName: (s.signature.split(/[ ,]/)[0] || 'Philip'), siteUrl: SITE_URL, offer: offerFor(size, services as any) };
  const draft = await draftStep(n, ctx, stepTemplate(n, ctx), s);
  const drafts = { ...cleanDrafts(l.seq_drafts), [String(n)]: draft };
  return db.update(a, 'ap_leads', id, {
    seq_drafts: drafts, ...(website && !l.website ? { website } : {}), case_study_slug: best?.slug || l.case_study_slug || null,
    history: hist(l.history, `Step ${n} drafted${n === 2 ? (findings.length ? ` · ${findings.length} things noted on their site` : ' · add their website for site notes') : ''}`),
  });
}

/** Sends the next step by email (clients with an address). Only on your Approve; the database checks order, gap, limit and opt-outs. */
export async function sendStep(you: Auth, id: string, origin: string = SITE_URL) {
  const s = await getSettings(you);
  const l = await db.get(you, 'ap_leads', id); if (!l) throw new Error('Lead not found');
  if (!isCold(l)) throw new Error('Briefs from your site get one reply: use Approve & send.');
  if (l.contact_method !== 'email' || !validEmail(l.contact)) throw new Error('This client has no email address. Send the message yourself, then press I sent it.');
  const step = nextStep(l);
  if (!step.n) throw new Error('This client has no steps left.');
  if (!step.ready) throw new Error(`Step ${step.n} is due on ${step.due!.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' })}.`);
  const drafts = cleanDrafts(l.seq_drafts), d = drafts[String(step.n)];
  if (!d?.email.trim()) throw new Error(`Write step ${step.n} first.`);
  const size = companySize(l);
  // Step 3 carries the card (smaller startups) or the one-pager (bigger ones).
  const file = step.n === 3 ? await attachmentFor(you, { ...l, fmt: size === 'big' ? 0 : 2 }, origin).catch((e) => { console.error('Pitch file failed', id, (e as Error).message); return null; }) : null;
  const cs = l.case_study_slug ? (await loadItems(you)).find((i) => i.kind === 'work' && i.slug === l.case_study_slug) : null;
  const text = leadEmailText({ msg: d.email, siteUrl: SITE_URL, caseUrl: step.n === 3 ? cs?.url : undefined, signature: s.signature, cold: true, postalAddress: s.postalAddress });
  const first = drafts['1']?.subject || d.subject;
  const subject = step.n === 1 ? d.subject : `Re: ${first}`;
  const firstAt = l.seq_first_at ? new Date(l.seq_first_at) : new Date();
  const next = dueAfter(step.n, firstAt);
  await deliver({
    table: 'ap_leads', row: l, kind: 'cold', step: step.n, to: l.contact,
    mail: { to: l.contact, subject, text, threadId: l.seq_thread || undefined, ...(file ? { attachment: { name: file.name, bytes: file.bytes, type: file.type } } : {}) },
    after: { status: step.n >= LAST_STEP ? 'sent' : 'approved' },
    note: `Step ${step.n} (${SEQ[step.n - 1].label}) sent to ${l.contact}${file ? (file.type === 'application/pdf' ? ' with your one-pager' : ' with your intro card') : ''}`,
    afterSent: (r) => ({ seq_step: step.n, seq_first_at: firstAt.toISOString(), seq_next_at: next ? next.toISOString() : null, seq_thread: r.threadId || l.seq_thread || null, send_state: step.n! >= LAST_STEP ? 'sent' : 'idle' }),
  });
}

/** You sent the step yourself (LinkedIn or X). Your login reads the client first; the server key moves it on. */
export async function markStepSent(you: Auth, id: string) {
  const l = await db.get(you, 'ap_leads', id); if (!l) throw new Error('Lead not found');
  if (!isCold(l)) throw new Error('Briefs from your site get one reply, not steps.');
  const { n } = nextStep(l); if (!n) throw new Error('This client has no steps left.');
  const firstAt = l.seq_first_at ? new Date(l.seq_first_at) : new Date();
  const next = dueAfter(n, firstAt);
  await db.update(SVC, 'ap_leads', id, {
    seq_step: n, seq_first_at: firstAt.toISOString(), seq_next_at: next ? next.toISOString() : null, status: n >= LAST_STEP ? 'sent' : 'approved',
    history: hist(l.history, `You sent step ${n} (${SEQ[n - 1].label}) yourself`),
  });
}

/** Stops the steps: they replied, or you'd rather not continue. */
export async function stopSteps(you: Auth, id: string, why: 'replied' | 'stopped') {
  const l = await db.get(you, 'ap_leads', id); if (!l) throw new Error('Lead not found');
  const reason = why === 'replied' ? 'They replied' : 'You stopped the steps';
  return db.update(you, 'ap_leads', id, { seq_stopped: reason, history: hist(l.history, reason) });
}

/** Your edits to a step's draft. Only that step's three fields change. */
export async function saveStepDraft(you: Auth, id: string, n: number, draft: { subject: string; email: string; dm: string }) {
  const l = await db.get(you, 'ap_leads', id); if (!l) throw new Error('Lead not found');
  return db.update(you, 'ap_leads', id, { seq_drafts: { ...cleanDrafts(l.seq_drafts), ...cleanDrafts({ [n]: draft }) } });
}
/** Their website, for step 2's notes. https and a public address only; empty clears it. */
export async function saveWebsite(you: Auth, id: string, raw: string) {
  const w = cleanWebsite(raw);
  if (raw.trim() && !w) throw new Error('Use their https website address, like https://example.com');
  return db.update(you, 'ap_leads', id, { website: w });
}

/** Scheduled runs draft any step that is due and not written yet, so it's ready when you look. Nothing is sent. */
export async function draftDueSteps(a: Auth) {
  const leads = await db.list(a, 'ap_leads', {}, { select: 'id,kind,status,seq_step,seq_next_at,seq_stopped,seq_drafts', limit: 500 }).catch(() => [] as Row[]);
  const due = leads.filter((l) => isCold(l) && l.status !== 'skipped' && (Number(l.seq_step) || 0) > 0).filter((l) => { const x = nextStep(l); return x.n && x.ready && !cleanDrafts(l.seq_drafts)[String(x.n)]; }).slice(0, 8);
  let drafted = 0;
  for (const l of due) { try { await prepareStep(a, l.id); drafted++; } catch { /* try again next run */ } }
  return { drafted };
}

/** "Mark opted out": this address (and the company, unless it's a gmail-type address) is never emailed again. */
export async function optOut(you: Auth, id: string) {
  const l = await db.get(you, 'ap_leads', id); if (!l) throw new Error('Lead not found');
  if (validEmail(l.contact)) await db.insert(you, 'ap_suppression', { email: l.contact.toLowerCase(), domain: isFreeMail(l.contact) ? null : companyKey(l.contact), reason: 'Asked not to be emailed' });
  return db.update(you, 'ap_leads', id, { status: 'skipped', history: hist(l.history, 'Opted out: never emailed again') });
}

/** Everything the scheduled job does, in a safe order. */
export async function runAll(a: Auth) {
  const out: Record<string, unknown> = {};
  try { out.scan = await scan(a); } catch (e: any) { out.scan = { error: e.message }; }
  try { out.generate = await generate(a); } catch (e: any) { out.generate = { error: e.message }; }
  try { out.publish = await publishDue(a); } catch (e: any) { out.publish = { error: e.message }; }
  try { out.steps = await draftDueSteps(a); } catch (e: any) { out.steps = { error: e.message }; }
  if ('service' in a) { try { out.deleted = await tidyDeleted(a); } catch (e: any) { out.deleted = { error: e.message }; } }
  return out;
}
export { hasKey };
