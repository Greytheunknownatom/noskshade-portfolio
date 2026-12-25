// LEARN (Autopilot): settings that the Autopilot page edits. Stored as one row in ap_settings.
export const PLATFORMS = ['LinkedIn', 'Instagram', 'X', 'TikTok', 'Behance', 'Dribbble'] as const;
export type Platform = (typeof PLATFORMS)[number];
export const LIMITS: Record<string, number> = { LinkedIn: 3000, Instagram: 2200, X: 280, TikTok: 2200, Behance: 2000, Dribbble: 1000 };
export const TONES = ['Warm', 'Direct', 'Playful', 'Formal'];
export const LEVELS = ['Off', 'Draft only', 'Ask first', 'Automatic'];
export const FORMATS = [
  { name: 'Visual one-pager + DM', short: 'One-pager', desc: 'A colourful glass pitch page as an image or PDF, plus a short DM.' },
  { name: 'Mini pitch page (link)', short: 'Pitch page', desc: 'A single glass page you send as a link, plus the message.' },
  { name: 'DM + short intro card', short: 'Intro card', desc: 'A tight message and one small card with your highlights.' },
];
export const CHANNELS = [
  { name: 'Direct message', short: 'DM', note: 'Goes as a DM from your own LinkedIn, X or Instagram account, whichever they use most.' },
  { name: 'Email', short: 'Email', note: 'Goes from your own Gmail with a subject line. It stays a draft until you approve.' },
  { name: 'Warm up first, then DM', short: 'Warm up', note: 'Day 1: like and comment on their latest public post. Day 3: send the DM.' },
];
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

// Job search: which design roles, levels and job boards to use (labels live in jobsearch.ts).
export const ROLE_IDS = ['product', 'engineer', 'brand', 'systems', 'visual'] as const;
export const JOB_LEVEL_IDS = ['junior', 'mid', 'senior', 'lead'] as const;
export const BOARD_IDS = ['himalayas', 'rwfa', 'workingnomads', 'jooble', 'jobicy', 'remoteok', 'remotive', 'dribbble', 'jobspresso', 'hn', 'jobgether', 'remotecom', 'gitlab', 'wwr'] as const;

export interface APSettings {
  tone: number; avoid: string; perWeek: number; days: Record<string, boolean>; postTime: string; utcOffsetHours: number;
  platforms: Record<string, boolean>;
  autonomy: { publish: number; outreach: number; jobs: number };
  pitchFmt: number; pitchChan: number; skills: string[]; minMatch: number; signature: string;
  privacy: Record<string, 'share' | 'blur' | 'never'>; // item key → how it may be posted
  roles: Record<string, boolean>; levels: Record<string, boolean>; boards: Record<string, boolean>;
  boardRuns: Record<string, string>; // when each board was last read (set by the search itself, never by a form)
  boardStats: Record<string, { read: number; kept: number; at: string }>; // what the last read found (search only, never a form)
  learn: boolean; // look for Opportunities (beginner software engineering roles)
  openUnknown: boolean; // also keep remote jobs that don't say who can apply (marked "See listing")
  companyBoards: string[]; // careers pages found inside job posts (search only, never a form)
  companyRuns: Record<string, string>; // when each of those was last read (search only)
  // Applying and pitching: your own answers, used as they are (Autopilot never makes these up).
  salary: string; notice: string; availability: string; linkedin: string; postalAddress: string; cvName: string;
  aiTools: string; background: string;
}

export const DEFAULT_SETTINGS: APSettings = {
  tone: 0, avoid: 'game-changer, unlock, delve', perWeek: 3,
  days: { Mon: false, Tue: true, Wed: false, Thu: true, Fri: false, Sat: true, Sun: false },
  postTime: '10:00', utcOffsetHours: 1,
  platforms: { LinkedIn: true, Instagram: true, X: true, TikTok: true, Behance: true, Dribbble: true },
  autonomy: { publish: 2, outreach: 1, jobs: 1 },
  pitchFmt: 0, pitchChan: 0,
  skills: ['product designer', 'ui/ux', 'ux designer', 'ui designer', 'design system', 'brand identity', 'brand designer', 'web designer', 'figma', 'fintech', 'edtech', 'mobile app', 'product design'],
  minMatch: 60, signature: 'Philip Nosike, Product Designer', privacy: {},
  roles: { product: true, engineer: true, brand: true, systems: true, visual: false },
  levels: { junior: false, mid: true, senior: true, lead: true },
  boards: { himalayas: true, rwfa: true, workingnomads: true, jooble: true, jobicy: true, remoteok: true, remotive: true, dribbble: true, jobspresso: true, hn: true, jobgether: true, remotecom: true, gitlab: true, wwr: false },
  boardRuns: {}, boardStats: {}, learn: true, openUnknown: true, companyBoards: [], companyRuns: {},
  salary: '', notice: '', availability: 'Remote, West Africa Time (UTC+1)', linkedin: 'https://www.linkedin.com/in/philipnosike',
  postalAddress: '', cvName: 'Philip-Nosike-CV.pdf',
  aiTools: '', background: '',
};

export function mergeSettings(saved: Partial<APSettings> | null | undefined): APSettings {
  const s = saved || {};
  return {
    ...DEFAULT_SETTINGS, ...s,
    days: { ...DEFAULT_SETTINGS.days, ...(s.days || {}) },
    platforms: { ...DEFAULT_SETTINGS.platforms, ...(s.platforms || {}) },
    autonomy: { ...DEFAULT_SETTINGS.autonomy, ...(s.autonomy || {}) },
    privacy: { ...(s.privacy || {}) },
    roles: { ...DEFAULT_SETTINGS.roles, ...(s.roles || {}) },
    levels: { ...DEFAULT_SETTINGS.levels, ...(s.levels || {}) },
    boards: { ...DEFAULT_SETTINGS.boards, ...(s.boards || {}) },
    boardRuns: { ...(s.boardRuns || {}) },
    boardStats: { ...(s.boardStats || {}) },
    learn: s.learn !== false,
    openUnknown: s.openUnknown !== false,
    companyBoards: Array.isArray(s.companyBoards) ? s.companyBoards.filter((x) => typeof x === 'string').slice(0, 80) : [],
    companyRuns: { ...(s.companyRuns || {}) },
  };
}

/** The Jobs settings form. Only these named fields are read; anything else sent with the form (boardRuns, privacy…) is ignored. */
export function readJobsForm(f: { get(k: string): unknown }): Pick<APSettings, 'skills' | 'minMatch' | 'signature' | 'roles' | 'levels' | 'boards' | 'learn' | 'openUnknown' | 'salary' | 'notice' | 'availability' | 'linkedin' | 'postalAddress' | 'cvName' | 'aiTools' | 'background'> {
  const line = (k: string, max: number) => String(f.get(k) ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
  const link = line('linkedin', 200);
  const cv = line('cvName', 80).replace(/[^\w .-]/g, '');
  return {
    salary: line('salary', 120), notice: line('notice', 120), availability: line('availability', 160),
    linkedin: /^https:\/\/(www\.)?linkedin\.com\/in\/[\w-]{2,100}\/?$/i.test(link) ? link : DEFAULT_SETTINGS.linkedin,
    postalAddress: String(f.get('postalAddress') ?? '').trim().slice(0, 240),
    aiTools: String(f.get('aiTools') ?? '').trim().slice(0, 600),
    background: String(f.get('background') ?? '').trim().slice(0, 800),
    cvName: /\.pdf$/i.test(cv) ? cv : DEFAULT_SETTINGS.cvName,
    skills: String(f.get('skills') || '').split(',').map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 40),
    minMatch: Math.min(95, Math.max(30, Number(f.get('minMatch')) || 60)),
    signature: String(f.get('signature') || '').slice(0, 120),
    roles: Object.fromEntries(ROLE_IDS.map((r) => [r, f.get('role_' + r) === 'on'])),
    levels: Object.fromEntries(JOB_LEVEL_IDS.map((l) => [l, f.get('lvl_' + l) === 'on'])),
    boards: Object.fromEntries(BOARD_IDS.map((b) => [b, f.get('board_' + b) === 'on'])),
    learn: f.get('learn') === 'on',
    openUnknown: f.get('openUnknown') === 'on',
  };
}

/** LEARN (client page forms): the only fields the client page may change. Everything else sent with the form
 *  (where the email goes, send state, the pitch link, role...) is ignored, and the database refuses it too. */
export function readLeadForm(op: 'save' | 'format', f: { get(k: string): unknown; has(k: string): boolean }): Record<string, string | number | null> {
  const txt = (k: string, max: number) => String(f.get(k) ?? '').slice(0, max);
  const int = (k: string, max: number) => Math.min(max, Math.max(0, Math.round(Number(f.get(k)) || 0)));
  if (op === 'format') return { fmt: String(f.get('fmt')) === 'auto' ? null : int('fmt', 2) };
  return { msg: txt('msg', 2000), notes: txt('notes', 2000), ...(f.has('chan') ? { chan: int('chan', 2) } : {}) };
}
