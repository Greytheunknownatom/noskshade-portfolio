import 'server-only';
import { promises as fs } from 'fs';
import path from 'path';
import type { Post, CaseStudy, SiteLinks, SiteHome } from '../content/types';
import type { ServicesData } from '../services';
import { supabaseOn, type Session } from './auth';

// LEARN (lesson 6): the admin's read/write functions. Same idea as src/lib/content: one set of
// functions, two back ends. Supabase calls carry YOUR access token, so the database itself decides
// whether the write is allowed (row-level security). The page code can't bypass that.

export interface Enquiry { id: number | string; created_at: string; status: 'new' | 'contacted' | 'won' | 'lost'; data: Record<string, any> }

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!;
const dir = path.join(process.cwd(), 'content');

async function sb<T>(s: Session, p: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${url}${p}`, {
    ...init, cache: 'no-store',
    headers: { apikey: key, Authorization: `Bearer ${s.token}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  if (!res.ok) throw new Error(`Database error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}
const readLocal = async <T>(f: string, fallback: T): Promise<T> => JSON.parse(await fs.readFile(path.join(dir, f), 'utf8').catch(() => JSON.stringify(fallback)));
const writeLocal = (f: string, v: unknown) => fs.writeFile(path.join(dir, f), JSON.stringify(v, null, 1) + '\n');

const toRow = (p: Post) => ({ slug: p.slug, title: p.title, excerpt: p.excerpt, category: p.category, published_at: p.publishedAt, read_minutes: p.readMinutes,
  cover: p.cover, cover_alt: p.coverAlt, tags: p.tags, featured: p.featured, status: p.status, blocks: p.blocks, updated_at: new Date().toISOString() });
const fromRow = (r: any): Post => ({ slug: r.slug, title: r.title, excerpt: r.excerpt, category: r.category, publishedAt: r.published_at, readMinutes: r.read_minutes,
  cover: r.cover, coverAlt: r.cover_alt, tags: r.tags ?? [], featured: r.featured, status: r.status, blocks: r.blocks ?? [] });

// ---------- Posts ----------
export async function listAllPosts(s: Session): Promise<Post[]> {
  const list = supabaseOn ? (await sb<any[]>(s, '/rest/v1/posts?select=*')).map(fromRow) : await readLocal<Post[]>('posts.json', []);
  return list.sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));
}

/** Lighter list for tables and counts: everything except the article body (which can be large). */
export async function listPostSummaries(s: Session): Promise<Post[]> {
  if (!supabaseOn) return listAllPosts(s);
  const rows = await sb<any[]>(s, '/rest/v1/posts?select=slug,title,excerpt,category,published_at,read_minutes,cover,cover_alt,tags,featured,status&order=published_at.desc');
  return rows.map(fromRow);
}

/** One post, fetched by its address only (instead of loading every post to find it). */
export async function getPostAdmin(s: Session, slug: string): Promise<Post | undefined> {
  if (!supabaseOn) return (await listAllPosts(s)).find((p) => p.slug === slug);
  const rows = await sb<any[]>(s, `/rest/v1/posts?select=*&slug=eq.${encodeURIComponent(slug)}&limit=1`);
  return rows[0] ? fromRow(rows[0]) : undefined;
}

/** Only one post can be featured: switch the flag off on every other post in a single request. */
export async function unfeatureOtherPosts(s: Session, keep: string[]) {
  if (!supabaseOn) {
    const list = await readLocal<Post[]>('posts.json', []);
    return writeLocal('posts.json', list.map((p) => (keep.includes(p.slug) ? p : { ...p, featured: false })));
  }
  const not = keep.filter(Boolean).map((k) => `"${k.replace(/"/g, '')}"`).join(',');
  await sb(s, `/rest/v1/posts?featured=eq.true${not ? `&slug=not.in.(${encodeURIComponent(not)})` : ''}`, {
    method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ featured: false }),
  });
}

export async function savePost(s: Session, post: Post, originalSlug?: string) {
  if (supabaseOn) {
    if (originalSlug && originalSlug !== post.slug) await sb(s, `/rest/v1/posts?slug=eq.${encodeURIComponent(originalSlug)}`, { method: 'DELETE' });
    await sb(s, '/rest/v1/posts?on_conflict=slug', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(toRow(post)) });
    return;
  }
  const list = await readLocal<Post[]>('posts.json', []);
  const rest = list.filter((p) => p.slug !== post.slug && p.slug !== originalSlug);
  await writeLocal('posts.json', [post, ...rest]);
}

export async function deletePost(s: Session, slug: string) {
  if (supabaseOn) return void (await sb(s, `/rest/v1/posts?slug=eq.${encodeURIComponent(slug)}`, { method: 'DELETE' }));
  await writeLocal('posts.json', (await readLocal<Post[]>('posts.json', [])).filter((p) => p.slug !== slug));
}

// ---------- Settings ----------
export async function getServicesAdmin(s: Session): Promise<ServicesData> {
  if (supabaseOn) return (await sb<{ value: ServicesData }[]>(s, '/rest/v1/settings?key=eq.services&select=value'))[0].value;
  return readLocal<ServicesData>('services.json', {} as ServicesData);
}

export async function saveServices(s: Session, v: ServicesData) {
  if (supabaseOn) {
    await sb(s, '/rest/v1/settings?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ key: 'services', value: v, updated_at: new Date().toISOString() }) });
    return;
  }
  await writeLocal('services.json', v);
}

// ---------- Enquiries ----------
export async function listEnquiries(s: Session): Promise<Enquiry[]> {
  if (supabaseOn) return sb<Enquiry[]>(s, '/rest/v1/enquiries?select=*&order=created_at.desc&limit=200');
  const raw = await readLocal<any[]>('enquiries.json', []);
  return raw.map((d, i) => ({ id: d.id ?? `local-${raw.length - i}`, created_at: d.receivedAt, status: d.status ?? 'new', data: d }));
}

export async function setEnquiryStatus(s: Session, id: string, status: Enquiry['status']) {
  if (supabaseOn) return void (await sb(s, `/rest/v1/enquiries?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status }) }));
  const raw = await readLocal<any[]>('enquiries.json', []);
  raw.forEach((d, i) => { if ((d.id ?? `local-${raw.length - i}`) === id) d.status = status; });
  await writeLocal('enquiries.json', raw);
}

/** Permanently delete an enquiry (for "please delete my data" requests). */
export async function deleteEnquiry(s: Session, id: string) {
  if (supabaseOn) return void (await sb(s, `/rest/v1/enquiries?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }));
  const raw = await readLocal<any[]>('enquiries.json', []);
  await writeLocal('enquiries.json', raw.filter((d, i) => (d.id ?? `local-${raw.length - i}`) !== id));
}

// ---------- Images ----------
/** Upload an image. Returns its public URL. */
export async function uploadImage(s: Session, file: File): Promise<string> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const name = `${Date.now()}-${file.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.${ext}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  if (supabaseOn) {
    const res = await fetch(`${url}/storage/v1/object/media/uploads/${name}`, {
      method: 'POST', headers: { apikey: key, Authorization: `Bearer ${s.token}`, 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' }, body: bytes,
    });
    if (!res.ok) throw new Error(`Upload failed (${res.status})`);
    return `${url}/storage/v1/object/public/media/uploads/${name}`;
  }
  const out = path.join(process.cwd(), 'public', 'uploads');
  await fs.mkdir(out, { recursive: true });
  await fs.writeFile(path.join(out, name), bytes);
  return `/uploads/${name}`;
}

// ---------- Case studies ----------
export async function listCasesAdmin(s: Session): Promise<CaseStudy[]> {
  if (supabaseOn) return sb<CaseStudy[]>(s, '/rest/v1/case_studies?select=*&order=sort_order.asc');
  return readLocal<CaseStudy[]>('cases.json', []);
}

/** Case study list for the grid: only the fields the cards show. */
export async function listCaseCards(s: Session): Promise<CaseStudy[]> {
  if (supabaseOn) return sb<CaseStudy[]>(s, '/rest/v1/case_studies?select=slug,title,kind,status,card&order=sort_order.asc');
  return readLocal<CaseStudy[]>('cases.json', []);
}

/** One case study by its address. */
export async function getCaseAdmin(s: Session, slug: string): Promise<CaseStudy | undefined> {
  if (!supabaseOn) return (await readLocal<CaseStudy[]>('cases.json', [])).find((c) => c.slug === slug);
  const rows = await sb<CaseStudy[]>(s, `/rest/v1/case_studies?select=*&slug=eq.${encodeURIComponent(slug)}&limit=1`);
  return rows[0];
}

export async function saveCase(s: Session, c: CaseStudy, originalSlug?: string) {
  if (supabaseOn) {
    if (originalSlug && originalSlug !== c.slug) await sb(s, `/rest/v1/case_studies?slug=eq.${encodeURIComponent(originalSlug)}`, { method: 'DELETE' });
    await sb(s, '/rest/v1/case_studies?on_conflict=slug', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ ...c, updated_at: new Date().toISOString() }) });
    return;
  }
  const list = await readLocal<CaseStudy[]>('cases.json', []);
  await writeLocal('cases.json', [c, ...list.filter((x) => x.slug !== c.slug && x.slug !== originalSlug)]);
}

export async function deleteCase(s: Session, slug: string) {
  if (supabaseOn) return void (await sb(s, `/rest/v1/case_studies?slug=eq.${encodeURIComponent(slug)}`, { method: 'DELETE' }));
  await writeLocal('cases.json', (await readLocal<CaseStudy[]>('cases.json', [])).filter((x) => x.slug !== slug));
}

// ---------- Homepage & links ----------
export async function getSiteAdmin(s: Session): Promise<{ links: SiteLinks; home: SiteHome }> {
  if (supabaseOn) {
    const rows = await sb<{ key: string; value: any }[]>(s, '/rest/v1/settings?key=in.(links,home)&select=key,value');
    const get = (k: string) => rows.find((r) => r.key === k)?.value ?? {};
    return { links: get('links'), home: get('home') };
  }
  return { links: await readLocal('links.json', {}), home: await readLocal('home.json', {}) };
}

export async function saveSetting(s: Session, k: 'links' | 'home', value: unknown) {
  if (supabaseOn) {
    await sb(s, '/rest/v1/settings?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ key: k, value, updated_at: new Date().toISOString() }) });
    return;
  }
  await writeLocal(`${k}.json`, value);
}

// ---------- Visits ----------
export interface VisitStats {
  today: number; week: number; month: number; visitors: number;
  daily: { day: string; n: number }[]; pages: { path: string; n: number }[]; refs: { ref: string; n: number }[];
  devices: { device: string; n: number }[]; countries: { country: string; n: number }[];
}
/** Totals worked out inside the database (visit_stats in supabase/update-2.sql), so the admin never downloads every visit. */
export async function getVisitStats(s: Session): Promise<VisitStats | null> {
  if (!supabaseOn) return null;
  try { return await sb<VisitStats>(s, '/rest/v1/rpc/visit_stats', { method: 'POST', body: JSON.stringify({ days: 30 }) }); }
  catch { return null; }
}
