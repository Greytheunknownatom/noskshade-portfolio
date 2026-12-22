// LEARN (Autopilot, client pitches): what a client gets, and why. These are plain functions with no
// network or database, so the tests can check every rule.
//
// Three formats, matching FORMATS in defaults.ts:
//   0 One-pager    an A4 page (PDF, or PNG for DMs) with three case studies and how you'd work together
//   1 Pitch page   the same content as a private web page, sent as a link (works in any DM)
//   2 Intro card   one portrait image (1080 x 1350) with one case study and a short line, for a quick hello
// Autopilot picks one per client from WHO they are, and shows the reason on the client's page.
// You can always pick another; then the page says "You chose this".

export type PitchFormat = 0 | 1 | 2;
export interface FormatPick { fmt: PitchFormat; reason: string; chosen: boolean }

/** The format for a client: your own pick first, otherwise a rule based on how the client was found. */
export function pickFormat(l: { fmt?: number | null; kind?: string; contact_method?: string }): FormatPick {
  const f = l.fmt;
  if (f === 0 || f === 1 || f === 2) return { fmt: f, reason: 'You chose this.', chosen: true };
  const email = l.contact_method === 'email';
  switch (l.kind) {
    case 'Brief from your site':
      return email
        ? { fmt: 0, reason: 'They sent you a brief, so they will read the detail. The one-pager goes with your reply as a PDF.', chosen: false }
        : { fmt: 1, reason: 'They sent a brief but left no email, so a pitch page link works in any message.', chosen: false };
    case 'Just raised money':
      return { fmt: 2, reason: 'Founders who just raised money skim their messages, so one short card lands better than a long pitch.', chosen: false };
    case 'Possible client':
      return { fmt: 2, reason: 'Found on your feed, so a short card is a light first hello.', chosen: false };
    default:
      return { fmt: 2, reason: 'A short card is the lightest first hello.', chosen: false };
  }
}

export interface CaseLite { slug: string; title: string; description: string; kind?: string; image: string; url: string; imgW?: number; imgH?: number }

const words = (s: string) => new Set(String(s || '').toLowerCase().match(/[a-z]{4,}/g) || []);
const STOP = new Set(['with', 'that', 'this', 'from', 'your', 'they', 'their', 'them', 'have', 'will', 'into', 'about', 'what', 'design', 'designed', 'product', 'products', 'team', 'teams']);

/** The n case studies closest to a client by shared words, the one you linked to the client first. Stable: ties keep your order. */
export function pickCases<T extends CaseLite>(lead: { name?: string; signal?: string; why?: string; approach?: string; case_study_slug?: string | null }, cases: T[], n = 3): T[] {
  const want = [...words(`${lead.name} ${lead.signal} ${lead.why} ${lead.approach}`)].filter((w) => !STOP.has(w));
  const scored = cases.map((c, i) => {
    const have = words(`${c.title} ${c.description} ${c.kind || ''}`);
    const pinned = lead.case_study_slug && c.slug === lead.case_study_slug ? 1000 : 0;
    return { c, i, s: pinned + want.filter((w) => have.has(w)).length };
  });
  scored.sort((a, b) => b.s - a.s || a.i - b.i);
  return scored.slice(0, Math.max(0, n)).map((x) => x.c);
}

/** Cuts text at a word boundary so it fits the layout. */
export function clamp(s: unknown, max: number): string {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1), sp = cut.lastIndexOf(' ');
  return (sp > max * 0.4 ? cut.slice(0, sp) : cut).replace(/[\s,.;:–-]+$/, '') + '…';
}

/** The name part of a case-study title, for small chips: "KOYNX: fintech savings app" -> "KOYNX". */
export const shortName = (title: unknown) => clamp(String(title || '').split(/:| · | – | - /)[0], 26);

/** "Acme · Seed round" -> "Acme". */
export const companyOf = (name: unknown) => clamp(String(name || '').split(' · ')[0], 48) || 'your team';

export interface PitchStep { name: string; desc: string }
export interface PitchData {
  company: string; who: string; date: string;
  intro: string;
  cases: (CaseLite & { kind: string; short: string })[];
  steps: PitchStep[];
  contact: { site: string; email: string; linkedin: string };
}

/** The client-facing line: the start of the message you approved (minus "Hi Name,"), never the private
 *  "why them" notes, which are written about the client, not to them. With no message yet, a plain line
 *  from the kinds of product in your case studies. */
export function clientIntro(msg: unknown, cases: { kind?: string }[], max = 230): string {
  const body = String(msg || '').trim().replace(/^(hi|hello|hey|dear)\b[^,\n]{0,40},\s*/i, '');
  const sentences = body.split(/\n{2,}/)[0].match(/[^.!?]+[.!?]+/g) || (body ? [body] : []);
  let out = '';
  for (const s of sentences) { if ((out + s).length > max) break; out += s; }
  out = out.trim() || clamp(sentences[0] || '', max);
  if (out) return out.charAt(0).toUpperCase() + out.slice(1);
  const kinds = [...new Set(cases.map((c) => String(c.kind || '').split(' · ')[0].toLowerCase()).filter(Boolean))].slice(0, 3);
  const list = kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} and ${kinds.at(-1)}` : kinds[0] || 'digital';
  return `I design ${list} products, from the first flows to screens your developers can build.`;
}

/** Every word on the one-pager and card comes from your own facts: the message you approved, your case
 *  studies, your 5D process (from your Services page) and your contact details. */
export function buildPitch(o: {
  lead: { name?: string; msg?: string };
  cases: (CaseLite & { kind?: string })[]; steps: PitchStep[];
  who: string; site: string; email: string; linkedin: string; now?: Date;
}): PitchData {
  const company = companyOf(o.lead.name);
  const d = o.now || new Date();
  return {
    company,
    who: clamp(o.who || 'Philip Nosike, Product Designer', 60),
    date: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' }),
    intro: clientIntro(o.lead.msg, o.cases),
    cases: o.cases.slice(0, 3).map((c) => ({ ...c, title: clamp(c.title, 70), short: shortName(c.title), description: clamp(c.description, 105), kind: clamp(c.kind || '', 40) })),
    steps: o.steps.slice(0, 5).map((s) => ({ name: clamp(s.name, 16), desc: clamp(s.desc, 70) })),
    contact: { site: o.site.replace(/^https?:\/\//, '').replace(/\/$/, ''), email: o.email, linkedin: o.linkedin.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') },
  };
}

/** A pitch link token: 32 URL-safe characters, made on the server only. */
export const validToken = (t: unknown): t is string => typeof t === 'string' && /^[A-Za-z0-9_-]{32}$/.test(t);

/** File names for downloads and email attachments. */
export function assetName(company: string, kind: 'card' | 'onepager', ext: 'png' | 'pdf') {
  const slug = company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'client';
  return `philip-nosike-${kind === 'card' ? 'intro' : 'one-pager'}-for-${slug}.${ext}`;
}

/** Images the renderer may fetch: only your own site's pictures (this deploy or the live site), JPEG or PNG. */
export function imageUrlFor(path: string, origin: string): string | null {
  if (!path) return null;
  let p = path;
  try { if (/^https?:\/\//.test(p)) { const u = new URL(p); p = u.pathname; } } catch { return null; }
  if (!p.startsWith('/assets/') || p.includes('..')) return null;
  p = p.replace(/\.webp$/i, '.jpg'); // the renderer reads JPEG and PNG only; each cover has a JPEG copy next to it
  if (!/\.(jpe?g|png)$/i.test(p)) return null;
  return origin.replace(/\/$/, '') + p;
}

/** Only real image bytes are drawn: JPEG or PNG, checked by their first bytes, not by the name. */
export function imageType(b: Uint8Array): 'image/jpeg' | 'image/png' | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  return null;
}

/** Width and height of a JPEG or PNG, read from its header, so tall phone shots are fitted, not cropped. */
export function imageSize(b: Uint8Array): { w: number; h: number } | null {
  if (imageType(b) === 'image/png' && b.length > 24) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { w: v.getUint32(16), h: v.getUint32(20) };
  }
  if (imageType(b) === 'image/jpeg') {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      i += 2 + len;
    }
  }
  return null;
}

/** The origin images are read from: this deploy when it is one of yours, otherwise the live site. */
export function safeOrigin(host: string | null | undefined, proto: string | null | undefined, fallback: string, dev = false): string {
  const h = String(host || '').toLowerCase();
  if (/^([a-z0-9-]+--)?thenoskshade(r|old)?\.netlify\.app$/.test(h)) return `https://${h}`;
  if (dev && /^(localhost|127\.0\.0\.1)(:\d{2,5})?$/.test(h) && proto !== 'https') return `http://${h}`;
  return fallback;
}
