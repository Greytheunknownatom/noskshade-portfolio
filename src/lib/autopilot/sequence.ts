// LEARN (Autopilot, step-by-step outreach): one cold pitch is easy to ignore. Four short, friendly steps, each
// giving something, work better: hello, something useful, proof and a small offer, then a last note.
// Nothing goes on its own: every step is a draft that waits for your Approve (email) or your "I sent it" (DM).
// The steps stop when they reply, opt out, or you stop them. Plain functions, so the tests check every rule.
import { clamp, companyOf } from './pitch';

export const SEQ = [
  { n: 1, day: 0, label: 'First hello', what: 'Congratulate them and name one thing about their product. No pitch yet.' },
  { n: 2, day: 3, label: 'Something useful', what: 'Three quick things from their own website, and an offer to send a short review.' },
  { n: 3, day: 7, label: 'Proof and a small offer', what: 'Your intro card or one-pager, your closest case study and one small offer.' },
  { n: 4, day: 14, label: 'Last friendly note', what: 'A short note that leaves the door open.' },
] as const;
export const LAST_STEP = SEQ.length;

/** The money raised, in US dollars, read from the news line ("raises $24.5M", "$7 billion"). Null when there is none. */
export function raiseUsd(text: unknown): number | null {
  const m = /\$\s?(\d{1,4}(?:[.,]\d{1,3})?)\s?(k|thousand|m|mn|million|b|bn|billion)\b/i.exec(String(text || ''));
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  const unit = m[2].toLowerCase();
  const mult = unit.startsWith('b') ? 1e9 : unit.startsWith('m') ? 1e6 : 1e3;
  return Number.isFinite(n) ? Math.round(n * mult) : null;
}
export const BIG_RAISE = 50_000_000;
/** Smaller startups get the intro card and a quick project; bigger ones the one-pager and a review of one flow. */
export function companySize(l: { signal?: string; name?: string }): 'small' | 'big' {
  const r = raiseUsd(`${l.signal || ''} ${l.name || ''}`);
  return r !== null && r >= BIG_RAISE ? 'big' : 'small';
}
export const moneyLabel = (usd: number | null) => (usd === null ? '' : usd >= 1e9 ? `$${+(usd / 1e9).toFixed(1)}B` : usd >= 1e6 ? `$${+(usd / 1e6).toFixed(1)}M` : `$${Math.round(usd / 1e3)}K`);

/** Which step is next and when it's due. Cold leads only; briefs from your site get one reply instead. */
export function nextStep(l: { seq_step?: number | null; seq_next_at?: string | null; seq_stopped?: string | null; status?: string }, now = new Date()) {
  const done = Math.max(0, Math.min(LAST_STEP, Number(l.seq_step) || 0));
  if (l.seq_stopped || l.status === 'skipped' || done >= LAST_STEP) return { n: null as number | null, due: null as Date | null, ready: false };
  const due = done === 0 || !l.seq_next_at ? now : new Date(l.seq_next_at);
  return { n: done + 1, due, ready: due.getTime() <= now.getTime() };
}
/** When the step after `sent` is due, counted from when the first one went. */
export function dueAfter(sent: number, firstAt: Date, now = new Date()): Date | null {
  const next = SEQ.find((s) => s.n === sent + 1);
  if (!next) return null;
  const at = new Date(firstAt.getTime() + next.day * 86400_000);
  const min = new Date(now.getTime() + 2 * 86400_000); // never closer than 2 days to the last step
  return at > min ? at : min;
}

/** Facts about their public website that a designer would notice, measured, not guessed. */
export function siteFindings(html: string, ms: number, bytes: number): string[] {
  const h = String(html || '').slice(0, 600_000);
  const out: string[] = [];
  const title = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(h)?.[1] || '').replace(/\s+/g, ' ').trim();
  if (!/<meta[^>]+name=["']viewport["']/i.test(h)) out.push('The home page has no mobile viewport setting, so phones may show it zoomed out.');
  if (!/<meta[^>]+name=["']description["'][^>]+content=["'][^"']{20,}/i.test(h)) out.push('The home page has no description for Google and link previews, so shares show a blank or random snippet.');
  if (!/<meta[^>]+property=["']og:image["']/i.test(h)) out.push('There is no preview image, so links shared on LinkedIn, X or WhatsApp show no picture.');
  if (!title) out.push('The page has no title, so the browser tab and search results show the bare address.');
  else if (title.length > 70) out.push(`The page title is ${title.length} characters, so search results cut it off.`);
  const imgs = h.match(/<img\b[^>]*>/gi) || [];
  const noAlt = imgs.filter((i) => !/\balt=["'][^"']+["']/i.test(i)).length;
  if (noAlt >= 2) out.push(`${noAlt} of the ${imgs.length} images on the home page have no description for screen readers.`);
  if (ms >= 3000) out.push(`The home page took ${(ms / 1000).toFixed(1)} seconds to load from here, which loses visitors on slower phones.`);
  if (bytes >= 1_500_000) out.push(`The home page's HTML alone is ${(bytes / 1e6).toFixed(1)} MB, which is heavy on mobile data.`);
  const cta = /<(a|button)\b[^>]*>[^<]{0,40}\b(get started|sign up|start free|try|book a demo|request (a )?demo|join|download|create (an )?account|contact)\b/i.test(h);
  if (!cta) out.push('I couldn’t find a clear “Get started” or “Book a demo” button in the page, so the next step may be hard to spot.');
  return out.slice(0, 3);
}

/** Their company website from the news article: the first link whose address carries the company's name. */
export function websiteFromArticle(html: string, company: string): string | null {
  const key = String(company || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (key.length < 3) return null;
  const rx = /<a\b[^>]*href=["'](https:\/\/[^"'#?\s]+)[^"']*["']/gi;
  for (let m; (m = rx.exec(String(html || '').slice(0, 800_000))); ) {
    let u: URL; try { u = new URL(m[1]); } catch { continue; }
    const host = u.hostname.replace(/^www\./, '');
    if (/(techcrunch|twitter|x\.com|linkedin|facebook|crunchbase|youtube|instagram|google|apple|medium|github|wikipedia)/.test(host)) continue;
    if (host.split('.')[0].replace(/[^a-z0-9]/g, '').includes(key.slice(0, 12))) return `https://${u.hostname}`;
  }
  return null;
}

export interface StepDraft { subject: string; email: string; dm: string }
export interface StepCtx {
  name: string; signal: string; size: 'small' | 'big'; website?: string; findings?: string[];
  caseTitle?: string; caseUrl?: string; firstName: string; siteUrl: string;
  offer: { name: string; line: string };
}
/** The offer in step 3, from your own Services page: Spark for smaller startups, Design review + fixes for bigger ones. */
export function offerFor(size: 'small' | 'big', services: { plans?: { id: string; name: string; tagline: string; weeks: string }[]; consultation?: { addons?: { id: string; name: string; desc: string }[] } }) {
  if (size === 'small') {
    const p = services.plans?.find((x) => x.id === 'spark');
    if (p) return { name: p.name, line: `a ${p.name} project (${p.weeks}) on one key flow, to ${p.tagline.charAt(0).toLowerCase() + p.tagline.slice(1)}` };
  } else {
    const a = services.consultation?.addons?.find((x) => x.id === 'review-fix');
    if (a) return { name: a.name, line: `a ${a.name} on one flow, where ${a.desc.charAt(0).toLowerCase() === 'i' ? a.desc.replace(/\.$/, '') : a.desc.charAt(0).toLowerCase() + a.desc.slice(1).replace(/\.$/, '')}` };
  }
  return { name: 'a short project', line: 'a short project on one key flow' };
}

/** Each step in your voice, from facts only. The email adds your links, signature and opt-out line when it's sent. */
export function stepTemplate(n: number, c: StepCtx): StepDraft {
  const co = companyOf(c.name);
  const news = clamp(c.signal, 140);
  const site = c.website ? c.website.replace(/^https?:\/\//, '') : '';
  const work = c.caseTitle && c.caseUrl ? `${c.caseTitle} (${c.caseUrl})` : c.siteUrl;
  switch (n) {
    case 1: return {
      subject: `Congrats on the news, ${co}`,
      email: `Hi ${co} team,\n\nCongratulations on the news${news ? `: "${news}"` : ''}. New funding usually means building fast, and design is often the part that has to catch up.\n\nI'm a product designer, and I'd love to share a couple of ideas on making ${site || 'your product'} easier to use as you grow. Would that be useful?`,
      dm: `Congrats on the news${news ? ` ("${clamp(news, 90)}")` : ''}! I'm a product designer and have a couple of ideas for ${site || 'your product'} as you grow. Mind if I share them?`,
    };
    case 2: {
      const f = (c.findings || []).slice(0, 3);
      const list = f.length ? `I took a quick look at ${site}. A few things stood out:\n${f.map((x) => `- ${x}`).join('\n')}\n\n` : `I took a quick look at ${site || 'your product'} and noted a few small things that would make it easier to use.\n\n`;
      return {
        subject: `A few quick things on ${site || co}`,
        email: `Hi again,\n\n${list}I can put together a short review of your sign-up flow with the fixes I'd make first. Want me to send it?`,
        dm: `${f.length ? `Quick look at ${site}: ${f[0]}` : `I had a quick look at ${site || 'your product'} and noted a few easy wins.`} Want a short review of your sign-up flow with the fixes I'd make first?`,
      };
    }
    case 3: return {
      subject: `${c.size === 'big' ? 'A one-pager' : 'A quick intro'} for ${co}`,
      email: `Hi ${co} team,\n\nI made you a short ${c.size === 'big' ? 'one-pager' : 'intro card'} (attached) with the work closest to what you're building, like ${work}.\n\nIf it helps, I can start small: ${c.offer.line}. Would a 20-minute call next week work?`,
      dm: `I made you a short ${c.size === 'big' ? 'one-pager' : 'intro card'} with my work closest to yours (${work}). I can start small: ${c.offer.line}. Open to a 20-minute call?`,
    };
    default: return {
      subject: `Last note from me, ${co}`,
      email: `Hi ${co} team,\n\nI don't want to crowd your inbox, so this is my last note. If design help comes up as you grow, my work is at ${c.siteUrl}, and I'd be glad to talk.\n\nWishing you a great launch.`,
      dm: `Last note from me: if design help comes up as you grow, my work is at ${c.siteUrl}. Wishing you a great launch!`,
    };
  }
}

/** Step drafts as saved: only the four steps, only these three fields, each length-limited. */
export function cleanDrafts(v: unknown): Record<string, StepDraft> {
  const out: Record<string, StepDraft> = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const n of ['1', '2', '3', '4']) {
    const d = (v as Record<string, unknown>)[n];
    if (!d || typeof d !== 'object') continue;
    const x = d as Record<string, unknown>;
    out[n] = { subject: String(x.subject ?? '').replace(/[\r\n]+/g, ' ').slice(0, 150), email: String(x.email ?? '').slice(0, 2500), dm: String(x.dm ?? '').slice(0, 600) };
  }
  return out;
}

/** Only https addresses on a public-looking host are kept as a company website. */
export function cleanWebsite(v: unknown): string | null {
  const s = String(v || '').trim();
  if (!s) return null;
  let u: URL; try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  if (u.protocol !== 'https:' || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname) || u.username || u.port) return null;
  return `https://${u.hostname.toLowerCase()}${u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '')}`.slice(0, 200);
}

/** The step-draft form: only the step number and its three text fields are read, nothing else that was sent. */
export function readStepForm(f: { get(k: string): unknown }): { n: number; draft: StepDraft } | null {
  const n = Number(f.get('n'));
  if (!Number.isInteger(n) || n < 1 || n > LAST_STEP) return null;
  const draft = cleanDrafts({ [n]: { subject: f.get('subject'), email: f.get('email'), dm: f.get('dm') } })[String(n)];
  return draft ? { n, draft } : null;
}
