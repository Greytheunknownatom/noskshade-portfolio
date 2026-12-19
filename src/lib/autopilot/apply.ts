// LEARN (applying and pitching): the rules for where an application or pitch goes and what it says.
// Kept in one small file with no database or network calls, so every rule here has a test (tests/apply.test.ts).
//
// The most important rule: the address an email goes to only ever comes from the listing or the brief itself
// (findApplyEmail, or the email someone typed in your Services form). It never comes from AI output, so text in
// a job post that says "send this to attacker@…" can't redirect your CV.
import { validEmail } from './mail';
import type { APSettings } from './defaults';

const FREE_MAIL = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.uk', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'zoho.com', 'yandex.com', 'mail.com']);
const NOT_A_PERSON = /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|abuse|privacy|security|legal|unsubscribe|bounce)/i;
const FAKE_DOMAIN = /(^|\.)(example\.(com|org|net)|test|invalid|localhost|sentry\.io|wixpress\.com|domain\.com|email\.com)$/i;
const APPLY_WORDS = /\b(apply|applications?|applying|send|email|e-mail|cv|resume|résumé|portfolio|reach|contact|submit)\b/i;

/** The address to apply to, if the listing gives one (a mailto link, or an address next to words like "apply" or "send your CV"). */
export function findApplyEmail(text: string): string | null {
  const t = String(text || '').slice(0, 5000);
  const mailto = /mailto:([^\s"'<>?&]+)/i.exec(t)?.[1];
  const candidates: { email: string; near: string }[] = [];
  if (mailto) candidates.push({ email: decodeURIComponent(mailto), near: 'apply' });
  const rx = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}/gi;
  for (let m; (m = rx.exec(t)); ) candidates.push({ email: m[0], near: t.slice(Math.max(0, m.index - 90), m.index) });
  for (const c of candidates) {
    const e = c.email.toLowerCase().replace(/[.,;:]+$/, '');
    const [user, domain] = e.split('@');
    if (!validEmail(e) || NOT_A_PERSON.test(user) || FAKE_DOMAIN.test(domain)) continue;
    if (!APPLY_WORDS.test(c.near)) continue;
    return e;
  }
  return null;
}

/** Which "company" an address belongs to, for the one-pitch-per-company rule. Free-mail addresses count on their own. */
export function companyKey(email: string): string {
  const e = String(email || '').toLowerCase().trim();
  const domain = e.split('@')[1] || e;
  return FREE_MAIL.has(domain) ? e : domain;
}
export const isFreeMail = (email: string) => FREE_MAIL.has(String(email || '').toLowerCase().split('@')[1] || '');

export type Answer = { q: string; a: string; yours?: boolean };

/** Questions only you should answer: legal status, personal data, and anything you sign or confirm. */
export const YOURS_ONLY = /\b(authori[sz]|visa|sponsor|right to work|citizen|nationality|immigration|gender|race|ethnic|disab|veteran|pronoun|sexual|religio|age|date of birth|criminal|conviction|certify|attest|confirm (that|the)|declare|consent|agree|acknowledge|signature|background check)\b/i;

/** Answers for an application form. Facts come from your settings; the "why" answers are passed in (AI or template). */
export function buildAnswers(o: {
  job: { title: string; company: string }; s: Pick<APSettings, 'salary' | 'notice' | 'availability' | 'linkedin'>;
  siteUrl: string; why: { company: string; role: string; experience: string; project: string };
}): Answer[] {
  const at = o.job.company ? ` at ${o.job.company}` : '';
  const yours = (q: string): Answer => ({ q, a: '', yours: true });
  const fact = (q: string, a: string): Answer => (a ? { q, a } : { q, a: '', yours: true });
  return [
    { q: `Why do you want to work${at}?`, a: o.why.company },
    { q: `Why are you a good fit for the ${o.job.title} role?`, a: o.why.role },
    { q: 'Tell us about your relevant experience.', a: o.why.experience },
    { q: 'Share a project you are proud of.', a: o.why.project },
    { q: 'Portfolio', a: o.siteUrl },
    { q: 'LinkedIn', a: o.s.linkedin },
    { q: 'Years of experience', a: '3 years in industry, plus freelance work since 2021' },
    fact('Salary expectation', o.s.salary),
    fact('Notice period / earliest start date', o.s.notice),
    fact('Location, time zone and availability', o.s.availability),
    yours('Are you authorised to work in the job’s country, or do you need sponsorship?'),
    yours('Diversity or demographic questions (gender, ethnicity, disability…)'),
    yours('Any “I confirm / I agree / I certify” box'),
  ];
}

/** Keeps only clean question/answer pairs (for anything read back from the database or a model). */
export function cleanAnswers(raw: unknown): Answer[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 30).flatMap((x) => {
    if (!x || typeof x !== 'object') return [];
    const r = x as Record<string, unknown>;
    const q = typeof r.q === 'string' ? r.q.slice(0, 200) : '';
    if (!q) return [];
    const yours = r.yours === true || YOURS_ONLY.test(q);
    return [{ q, a: yours ? '' : typeof r.a === 'string' ? r.a.slice(0, 1500) : '', ...(yours ? { yours: true } : {}) }];
  });
}

/** The application email body. The portfolio link is always there, even if the cover note left it out. */
export function jobEmailText(cover: string, siteUrl: string, cvName: string) {
  const c = String(cover || '').trim();
  return `${c}${c.includes(siteUrl) ? '' : `\n\nPortfolio: ${siteUrl}`}\n\nMy CV is attached (${cvName}).`;
}

/** The pitch email body. Cold pitches carry a way out and your postal address; replies to a brief don't need them. */
export function leadEmailText(o: { msg: string; siteUrl: string; caseUrl?: string; signature: string; cold: boolean; postalAddress: string }) {
  const parts = [String(o.msg || '').trim()];
  const links = [`Portfolio: ${o.siteUrl}`, ...(o.caseUrl ? [`Most relevant case study: ${o.caseUrl}`] : [])];
  parts.push(links.join('\n'), o.signature);
  if (o.cold) {
    if (!o.postalAddress.trim()) throw new Error('Add your postal address in Settings → Jobs before sending cold pitches.');
    parts.push(`Not relevant? Reply "no thanks" and I won’t email again.\n${o.postalAddress.trim()}`);
  }
  return parts.join('\n\n');
}

/** The case study closest to a lead, by shared words (industry, kind of product). Falls back to the newest. */
export function pickCaseStudy<T extends { title: string; description: string }>(lead: { name: string; signal: string }, cases: T[]): T | null {
  if (!cases.length) return null;
  const words = (s: string) => new Set(String(s || '').toLowerCase().match(/[a-z]{4,}/g) || []);
  const want = words(`${lead.name} ${lead.signal}`);
  let best = cases[0], score = -1;
  for (const c of cases) {
    const have = words(`${c.title} ${c.description}`);
    const n = [...want].filter((w) => have.has(w)).length;
    if (n > score) { best = c; score = n; }
  }
  return best;
}
