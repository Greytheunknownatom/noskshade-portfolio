import 'server-only';
import { supabaseOn } from '../admin/auth';

// LEARN (Autopilot): one tiny data layer for all ap_* tables.
// Two ways in: as YOU (your admin token, so row-level security checks you are an admin), or as the
// scheduled job (the service key, which only ever lives on the server and is used by /api/autopilot/run).
export type Auth = { token: string } | { service: true };
export type Row = Record<string, any>;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!;

export const autopilotReady = supabaseOn;

function authHeaders(a: Auth): Record<string, string> {
  let key = anon, bearer = '';
  if ('service' in a) {
    key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
    bearer = key;
  } else bearer = a.token;
  // New-style secret keys (sb_secret_...) are not JWTs: send them as the apikey only.
  return { apikey: key, ...(bearer.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${bearer}` }) };
}

async function rest<T = Row[]>(a: Auth, p: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${url}/rest/v1/${p}`, {
    ...init, cache: 'no-store',
    headers: { ...authHeaders(a), 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Database error ${res.status}: ${text.slice(0, 200)}`);
  return (text ? JSON.parse(text) : []) as T;
}

type Filter = Record<string, string | number | boolean | { in: string[] } | { lte: string } | { not: null }>;
function qs(f: Filter = {}, o: { order?: string; limit?: number; select?: string } = {}) {
  const p: string[] = [];
  for (const [k, v] of Object.entries(f)) {
    if (typeof v === 'object') p.push('in' in v ? `${k}=in.(${v.in.map(encodeURIComponent).join(',')})` : 'not' in v ? `${k}=not.is.null` : `${k}=lte.${encodeURIComponent(v.lte)}`);
    else p.push(`${k}=eq.${encodeURIComponent(String(v))}`);
  }
  if (o.select) p.push(`select=${o.select}`);
  if (o.order) p.push(`order=${o.order}`);
  if (o.limit) p.push(`limit=${o.limit}`);
  return p.length ? '?' + p.join('&') : '';
}

export const db = {
  list: (a: Auth, table: string, f: Filter = {}, o: { order?: string; limit?: number; select?: string } = {}) => rest(a, table + qs(f, o)),
  async get(a: Auth, table: string, id: string) { return (await rest(a, table + qs({ id }, { limit: 1 })))[0] || null; },
  async insert(a: Auth, table: string, row: Row) { return (await rest(a, table, { method: 'POST', body: JSON.stringify(row) }))[0]; },
  async update(a: Auth, table: string, id: string, patch: Row) { return (await rest(a, `${table}?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) }))[0] || null; },
  /** Many rows in one request (one round trip instead of one per row). */
  // Rows are grouped by their columns (the database expects every row in one request to have the same ones).
  // With `skipDupOn`, a row whose value in that column already exists is skipped instead of failing the batch.
  async insertMany(a: Auth, table: string, rows: Row[], skipDupOn?: string) {
    const groups = new Map<string, Row[]>();
    for (const r of rows) { const k = Object.keys(r).sort().join(','); groups.set(k, [...(groups.get(k) || []), r]); }
    await Promise.all([...groups.values()].map((g) => rest(a, table + (skipDupOn ? `?on_conflict=${skipDupOn}` : ''), {
      method: 'POST', headers: { Prefer: `return=minimal${skipDupOn ? ',resolution=ignore-duplicates' : ''}` }, body: JSON.stringify(g),
    })));
  },
  /** The values of one column that already exist, to skip duplicates without asking row by row. */
  async existing(a: Auth, table: string, col: string) { return new Set((await rest(a, `${table}?select=${col}&limit=2000`)).map((r) => String(r[col]))); },
  async insertIfNew(a: Auth, table: string, col: string, row: Row) {
    const found = (await rest(a, table + qs({ [col]: row[col] }, { limit: 1 })))[0];
    if (found) return { row: found, created: false };
    return { row: await this.insert(a, table, row), created: true };
  },
  async remove(a: Auth, table: string, id: string) { await rest(a, `${table}?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); },
  async getSettingsRaw(a: Auth) { return ((await rest(a, 'ap_settings?id=eq.1'))[0] || {}).data || {}; },
  async saveSettingsRaw(a: Auth, data: Row) {
    await rest(a, 'ap_settings?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ id: 1, data, updated_at: new Date().toISOString() }) });
  },
  log: (a: Auth, text: string) => rest(a, 'ap_activity', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ text }) }),
  /**
   * LEARN (no double sends): changes a row only if it isn't already being sent or sent. The database does the
   * check and the change in one step, so pressing Approve twice (or two tabs at once) sends one email.
   */
  async claimSend(a: Auth, table: 'ap_jobs' | 'ap_leads', id: string, patch: Row) {
    return (await rest(a, `${table}?id=eq.${encodeURIComponent(id)}&send_state=in.(idle,failed)`, { method: 'PATCH', body: JSON.stringify(patch) }))[0] || null;
  },
  /** A file from the private bucket (your CV). Only you, signed in, or the server can read it. */
  async privateFile(a: Auth, name: string): Promise<Uint8Array | null> {
    if (!/^[\w.-]{1,80}$/.test(name)) return null;
    const res = await fetch(`${url}/storage/v1/object/authenticated/private-docs/${name}`, { headers: authHeaders(a), cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    if (res.status === 400 || res.status === 404) return null;
    if (!res.ok) throw new Error(`Couldn't read your CV (${res.status})`);
    return new Uint8Array(await res.arrayBuffer());
  },
  /** Public published rows (the same data your site shows). Works with either kind of access. */
  rawPublic: (a: Auth, p: string) => rest<Row[]>(a, p),
};
