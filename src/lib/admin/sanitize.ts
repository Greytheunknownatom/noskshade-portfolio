import type { CaseStudy } from '../content/types';

// ---------- Allow-lists ----------
// LEARN (lesson 12): every save copies only known fields, with the right type and a length limit.
// Anything else sent with the request (an extra column, a role, an id) is simply dropped.
export const str = (v: unknown, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');
export const safeUrl = (v: unknown) => { const s = str(v, 600).trim(); return /^(https:\/\/|\/)[^\s"'<>]*$/.test(s) ? s : ''; };
// LEARN (lesson 14): never redirect to a place the request chose. Only same-site admin paths are allowed;
// anything else (another site, "//evil.com", "/\\evil.com", "javascript:") falls back to /admin.
export function safeNext(v: unknown, fallback = '/admin') {
  const s = typeof v === 'string' ? v : '';
  return /^\/admin(\/[\w\-/?=&.%]*)?$/.test(s) && !s.includes('//') && !s.includes('..') ? s : fallback;
}
export function pickCase(raw: any): CaseStudy {
  const card = raw?.card ?? {}, brief = raw?.brief ?? {};
  return {
    slug: str(raw?.slug, 80), title: str(raw?.title, 160), kind: str(raw?.kind, 80),
    sort_order: Number.isFinite(+raw?.sort_order) ? Math.max(0, Math.min(1000, Math.round(+raw.sort_order))) : 100,
    status: raw?.status === 'published' ? 'published' : 'draft',
    card: {
      custom: card.custom === true, hidden: card.hidden === true,
      intro: str(card.intro, 1200), desc: str(card.desc, 300), cover: safeUrl(card.cover),
      ...(card.flowTitle ? { flowTitle: str(card.flowTitle, 80) } : {}),
      // The live product link must be a full https address (no site-relative paths, no javascript:).
      ...(/^https:\/\/[^\s"'<>]+$/.test(str(card.live, 300).trim()) ? { live: str(card.live, 300).trim() } : {}),
      flow: (Array.isArray(card.flow) ? card.flow : []).slice(0, 40).map((x: any) => ({ img: safeUrl(x?.img), t: str(x?.t, 120), b: str(x?.b, 600) })),
    },
    brief: Object.fromEntries((['problem', 'did', 'result', 'trade', 'next'] as const).map((k) => [k, str(brief[k], 1500)])),
    sections: (Array.isArray(raw?.sections) ? raw.sections : []).slice(0, 30).map((x: any) => ({ h: str(x?.h, 200), p: str(x?.p, 8000), img: safeUrl(x?.img), cap: str(x?.cap, 300) })),
  };
}
