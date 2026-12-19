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

export type Answer = { q: string; a: string; yours?: boolean; from?: 'form' | 'pasted' | 'bank' };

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
  return raw.slice(0, 80).flatMap((x) => {
    if (!x || typeof x !== 'object') return [];
    const r = x as Record<string, unknown>;
    const q = typeof r.q === 'string' ? r.q.slice(0, 300) : '';
    if (!q) return [];
    const yours = r.yours === true || YOURS_ONLY.test(q);
    const from = r.from === 'form' || r.from === 'pasted' || r.from === 'bank' ? r.from : undefined;
    return [{ q, a: yours ? '' : typeof r.a === 'string' ? r.a.slice(0, 1500) : '', ...(yours ? { yours: true } : {}), ...(from ? { from } : {}) }];
  });
}

// ---------------------------------------------------------------------------------------------------
// LEARN (answer bank): application forms ask the same 25 or so questions in different words. Autopilot
// writes an answer to each of them for every form job, so whatever the form asks, an answer is ready.
// The model (or a template, when there is no AI key) only rephrases YOUR facts: your background, your
// AI tools box and your case studies. It is told never to invent numbers, employers or tools.
export const BANK: { key: string; q: string }[] = [
  { key: 'why_company', q: 'Why do you want to work here?' },
  { key: 'why_role', q: 'Why are you a good fit for this role?' },
  { key: 'experience', q: 'Tell us about your relevant experience.' },
  { key: 'project', q: 'Share a project you are proud of.' },
  { key: 'walkthrough', q: 'Walk us through a case study in your portfolio.' },
  { key: 'process', q: 'Describe your design process.' },
  { key: 'challenge', q: 'What is the biggest challenge you have faced on a project, and how did you handle it?' },
  { key: 'collaboration', q: 'How do you work with product managers and engineers?' },
  { key: 'feedback', q: 'How do you handle feedback and critique?' },
  { key: 'priorities', q: 'How do you prioritise when deadlines are tight?' },
  { key: 'research', q: 'How do you use research and testing in your work?' },
  { key: 'systems', q: 'Tell us about your experience with design systems.' },
  { key: 'accessibility', q: 'How do you approach accessibility?' },
  { key: 'impact', q: 'How do you measure the success of your designs?' },
  { key: 'remote', q: 'How do you work remotely and across time zones?' },
  { key: 'tools', q: 'Which design tools do you use?' },
  { key: 'ai', q: 'What AI tools do you use in your work, and how have they changed how you operate?' },
  { key: 'strength', q: 'What is your greatest strength as a designer?' },
  { key: 'growth', q: 'What are you working on improving?' },
  { key: 'hire', q: 'Why should we hire you? / Anything else you would like us to know?' },
];

export const DEFAULT_BACKGROUND = 'Product designer with 3 years in industry and freelance work since 2021, across fintech, edtech and consumer products. I work on product design, design systems, brand identity and admin dashboards, mostly for African markets.';

/** Template answers from your own facts only, used when there is no AI key or the model is slow. */
export function templateBank(o: { job: { title: string; company: string }; background: string; aiTools: string; projects: string[]; skills: string[]; siteUrl: string }): Record<string, string> {
  const co = o.job.company || 'your team', role = o.job.title, p1 = o.projects[0] || 'a recent case study', p2 = o.projects[1] || p1;
  const bg = o.background.trim() || DEFAULT_BACKGROUND;
  const skills = o.skills.slice(0, 4).join(', ');
  return {
    why_company: `What ${co} is building is the kind of product I design for, and I want to help make it clear and useful for the people who use it.`,
    why_role: `The ${role} role matches what I do day to day: ${skills || 'product design from research to shipped screens'}.`,
    experience: bg,
    project: `${p1}. The full story, from the problem to the shipped design, is on my portfolio: ${o.siteUrl}`,
    walkthrough: `I would walk you through ${p1}: the problem, who it was for, the options I explored, the decisions I made and the final screens. It is on my portfolio at ${o.siteUrl}.`,
    process: 'I start by understanding the problem and the people it affects, map the flows, sketch options, test the riskiest parts early, then design the final screens and hand off with a clear spec.',
    challenge: `When what users need and what the team can ship pull against each other, I break the work into smaller releases and keep everyone aligned on the core flow. ${p2} on my portfolio shows how I worked through that.`,
    collaboration: 'I involve product managers and engineers early, share work in progress often, and write clear handoff notes so nothing gets lost between design and build.',
    feedback: 'I ask what problem the feedback is pointing at, test the idea where I can, and change the design when it makes it better for the user.',
    priorities: 'I agree on the core user flow first, ship that well, and plan the rest in clear next steps.',
    research: 'I use quick research and testing to check the riskiest assumptions before committing to a design, and I keep what I learn in the case study.',
    systems: 'I build and maintain design systems with shared components, tokens and documentation, so teams can design and build faster and stay consistent.',
    accessibility: 'I design with enough colour contrast, readable type, clear labels and keyboard-friendly flows from the start, not as a final check.',
    impact: 'I agree on what success looks like with the team before designing, then check it after launch with usage data and user feedback.',
    remote: 'I have worked fully remotely for years. I write things down, share progress often and keep to agreed overlap hours.',
    tools: 'Figma for design, prototyping and design systems, plus the tools each team uses for handoff and collaboration.',
    ai: o.aiTools.trim(),
    strength: 'Turning messy problems into simple, clear flows, and building the design system that keeps them consistent.',
    growth: 'I am growing my front-end skills so I can prototype in code and work even more closely with engineers.',
    hire: `I bring product design, design systems and brand experience across fintech, edtech and consumer products. My work is at ${o.siteUrl}.`,
  };
}

/** The full set of answers for a form job: the form's own questions first, then the bank, then the facts. */
export function buildBankAnswers(o: {
  job: { title: string; company: string }; s: Pick<APSettings, 'salary' | 'notice' | 'availability' | 'linkedin'> & { aiTools?: string };
  siteUrl: string; bank: Record<string, string>; formQs?: { q: string; a: string }[]; source?: string;
}): Answer[] {
  const out: Answer[] = [];
  const seen = new Set<string>();
  const add = (x: Answer) => { const k = x.q.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); if (!k || seen.has(k)) return; seen.add(k); out.push(x); };
  for (const f of o.formQs || []) add(YOURS_ONLY.test(f.q) ? { q: f.q, a: '', yours: true, from: 'form' } : { q: f.q, a: f.a, ...(f.a ? {} : { yours: true }), from: 'form' });
  for (const b of BANK) {
    const a = String(o.bank[b.key] || '').trim();
    if (b.key === 'ai' && !String(o.s.aiTools || '').trim()) { add({ q: b.q, a: '', yours: true, from: 'bank' }); continue; }
    add(a ? { q: b.q, a, from: 'bank' } : { q: b.q, a: '', yours: true, from: 'bank' });
  }
  const fact = (q: string, a: string) => add(a ? { q, a, from: 'bank' } : { q, a: '', yours: true, from: 'bank' });
  fact('Portfolio', o.siteUrl);
  fact('LinkedIn', o.s.linkedin);
  fact('Years of experience', '3 years in industry, plus freelance work since 2021');
  fact('Salary expectation', o.s.salary);
  fact('Notice period / earliest start date', o.s.notice);
  fact('Location, time zone and availability', o.s.availability);
  if (o.source) fact('How did you hear about this role?', `I found it on ${o.source}.`);
  add({ q: 'Are you authorised to work in the job’s country, or do you need sponsorship?', a: '', yours: true });
  add({ q: 'Diversity or demographic questions (gender, ethnicity, disability…)', a: '', yours: true });
  add({ q: 'Any “I confirm / I agree / I certify” box', a: '', yours: true });
  return out;
}

/** Questions you pasted from a form, one per line. Numbering, bullets and "required" stars are removed. */
export function splitQuestions(text: string): string[] {
  const out: string[] = [];
  for (const raw of String(text || '').slice(0, 6000).split(/\r?\n/)) {
    const q = raw.replace(/^\s*(\d+[.)]|[-*•–])\s*/, '').replace(/\s*\*+\s*$/, '').replace(/\s*\((required|optional)\)\s*$/i, '').replace(/\s+/g, ' ').trim();
    if (q.length < 6 || q.length > 300) continue;
    if (!out.some((x) => x.toLowerCase() === q.toLowerCase())) out.push(q);
    if (out.length >= 30) break;
  }
  return out;
}

// Form fields your browser fills in anyway; no point writing answers for them.
const IDENTITY_FIELD = /^(first name|last name|full name|name|preferred name|e-?mail( address)?|phone( number)?|resume\/?cv|resume|cv|cover letter|location \(city\))\s*\*?$/i;

/** Greenhouse job ids from an apply link (job board link, embed link, or a page that embeds one). */
export function greenhouseIds(text: string): { board: string; id: string } | null {
  const t = String(text || '');
  const m = /https:\/\/(?:job-boards|boards)(?:\.eu)?\.greenhouse\.io\/([a-z0-9_-]{1,80})\/jobs\/(\d{3,20})/i.exec(t);
  if (m) return { board: m[1].toLowerCase(), id: m[2] };
  const e = /greenhouse\.io\/embed\/job_app\?(?:[^"'\s]*&)?for=([a-z0-9_-]{1,80})(?:&amp;|&)(?:[^"'\s]*&)?token=(\d{3,20})/i.exec(t);
  if (e) return { board: e[1].toLowerCase(), id: e[2] };
  return null;
}

/** The questions from Greenhouse's public job API (labels only, identity fields left out). */
export function greenhouseQuestions(json: unknown): string[] {
  const qs = (json && typeof json === 'object' ? (json as Record<string, unknown>).questions : null);
  if (!Array.isArray(qs)) return [];
  const strip = (x: string) => x.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/\s+/g, ' ').trim();
  const out: string[] = [];
  for (const q of qs.slice(0, 60)) {
    const label = strip(String((q as Record<string, unknown>)?.label || '')).slice(0, 300);
    if (!label || IDENTITY_FIELD.test(label) || out.includes(label)) continue;
    out.push(label);
  }
  return out;
}

/** "Contract", "Freelance" or "Part-time" roles, so they show as such and never sit under Clients. */
export const isContractRole = (typeOrTitle: string) => /\b(contract|contractor|freelance|freelancer|project[- ]based|part[- ]time)\b/i.test(String(typeOrTitle || ''));

/** "Open to: Albania, Algeria, … · Full Time · Senior" → a short line, with the full list kept for the pop-up. */
export function openToSummary(line: string): { short: string; full: string; meta: string } | null {
  if (!/^Open to:/.test(line)) return null;
  const [where, ...meta] = line.replace(/^Open to:\s*/, '').split(' · ');
  const places = where.split(/,\s*(?=[A-Z])/).map((x) => x.trim()).filter(Boolean);
  const ng = /\bnigeria\b/i.test(where);
  let short: string;
  if (places.length <= 4) short = `Open to ${places.join(', ')}`;
  else if (ng) short = `Open to Nigeria and ${places.length - 1 >= 10 ? `${Math.floor((places.length - 1) / 10) * 10}+` : places.length - 1} other countries`;
  else short = `Open to ${Math.floor(places.length / 10) * 10 || places.length}+ countries`;
  return { short, full: where, meta: meta.join(' · ') };
}

/** Same role from the same company listed more than once (e.g. "(PCS946)" and "(PCS947)") share one key. */
export const similarKey = (title: string, company: string) =>
  `${String(company || '').toLowerCase().trim()}|${String(title || '').toLowerCase().replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()}`;

/** The application email body. The portfolio link is always there, even if the cover note left it out. */
export function jobEmailText(cover: string, siteUrl: string, cvName: string) {
  const c = String(cover || '').trim();
  return `${c}${c.includes(siteUrl) ? '' : `\n\nPortfolio: ${siteUrl}`}\n\nMy CV is attached (${cvName}).`;
}

/** The pitch email body. Cold pitches carry a way out and your postal address; replies to a brief don't need them. */
export function leadEmailText(o: { msg: string; siteUrl: string; caseUrl?: string; pitchUrl?: string; signature: string; cold: boolean; postalAddress: string }) {
  const parts = [String(o.msg || '').trim()];
  const links = [...(o.pitchUrl ? [`A page I put together for you: ${o.pitchUrl}`] : []), `Portfolio: ${o.siteUrl}`, ...(o.caseUrl ? [`Most relevant case study: ${o.caseUrl}`] : [])];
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

// ---------------------------------------------------------------------------------------------------
// LEARN (only jobs you can take): remote roles open to someone in Nigeria. A board can call a job
// "worldwide" while the description says "US citizens only", so the description is checked too.
const NOT_REMOTE = /\b(hybrid|on-?site|onsite|in[- ]office|office[- ]based|in[- ]person|relocat(e|ion) (to|required)|must relocate|commut(e|ing) to)\b/i;
const RESTRICTED = new RegExp([
  String.raw`\b(us|u\.s\.?|usa|united states|american|uk|british|canadian|eu|european|australian) (citizens?|citizenship|nationals?|residents?|persons?)( only)?\b`,
  String.raw`\b(us|u\.s\.?|usa|united states|uk|canada|eu|europe|australia|india|latam|latin america)[- ](only|based only)\b`,
  String.raw`\bmust (be|currently be) (located|based|residing|living|a resident) in (the )?(us|u\.s\.?|usa|united states|uk|united kingdom|canada|eu|europe|australia|india|latin america|latam|north america)\b`,
  String.raw`\b(authori[sz]ed|eligible|permitted|right) to work in (the )?(us|u\.s\.?|usa|united states|uk|united kingdom|canada|eu|australia)\b`,
  String.raw`\bremote (within|in|from|across) (the )?(us|u\.s\.?|usa|united states|canada|uk|united kingdom|europe|eu|north america|latam|latin america|americas)\b`,
  String.raw`\b(security clearance|green card|w-?2 only|no visa sponsorship .{0,40}(us|united states))\b`,
].join('|'), 'i');
// In the description, only clear statements count (a product feature like "in-person payments" or a hybrid HQ doesn't).
const NOT_REMOTE_TEXT = /\b((this|the) (role|position|job) is (a )?(hybrid|on-?site|in[- ]office|office[- ]based)|hybrid (role|position|schedule|work model|working)|\d (days?|times) (a|per) week (in|at) (the|our) office|must relocate|relocation (is )?required|must be able to commute)\b/i;
const OPEN_HERE = /\b(worldwide|anywhere|global(ly)?|international|africa|nigeria|emea|all countries|any (country|location))\b/i;

/** Why a job doesn't fit (not remote, or closed to Nigeria), or null when it fits. */
export function unfitReason(j: { title: string; location?: string; type?: string; text?: string }): string | null {
  const head = `${j.title} ${j.type || ''} ${j.location || ''}`;
  if (NOT_REMOTE.test(head)) return 'Not fully remote';
  const all = `${head} ${j.text || ''}`;
  const r = RESTRICTED.exec(all);
  if (r && !/\bnigeria\b/i.test(j.location || '')) return `Restricted: “${r[0].trim()}”`;
  if (NOT_REMOTE_TEXT.test(j.text || '')) return 'Not fully remote';
  if (j.location !== undefined && j.location.trim() && !OPEN_HERE.test(j.location) && !/\bsee listing\b/i.test(j.location)) return 'Not open to Nigeria';
  return null;
}

const STOP = new Set(['what', 'your', 'with', 'have', 'this', 'that', 'about', 'tell', 'describe', 'would', 'could', 'which', 'when', 'where', 'there', 'their', 'they', 'from', 'into', 'were', 'been', 'does', 'please', 'share', 'give', 'example', 'time']);
const words = (s: string) => new Set((String(s || '').toLowerCase().match(/[a-z]{4,}/g) || []).filter((w) => !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, '')));

/** Without AI: the closest answer you already have for a pasted question (at least two shared key words), or ''. */
export function matchAnswer(q: string, have: Answer[]): string {
  const want = words(q);
  let best = '', score = 1;
  for (const h of have) {
    if (h.yours || !h.a) continue;
    const n = [...words(h.q)].filter((w) => want.has(w)).length;
    if (n > score) { best = h.a; score = n; }
  }
  return best;
}
