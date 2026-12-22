import { describe, it, expect, vi, beforeEach } from 'vitest';
import { goneAt, daysLeft, stageDue, remindersDue, toPurge, reminderEmail, TRASH_DAYS } from '../src/lib/autopilot/trash';

const DAY = 86_400_000;
const ago = (days: number, now: Date) => new Date(now.getTime() - days * DAY).toISOString();

describe('Deleted posts: 30 days, reminders 7 and 3 days before', () => {
  const now = new Date('2026-12-22T10:00:00Z');
  it('goes for good 30 days after it was deleted', () => {
    expect(TRASH_DAYS).toBe(30);
    expect(goneAt('2026-12-01T00:00:00Z').toISOString()).toBe('2026-12-31T00:00:00.000Z');
    expect(daysLeft(ago(0, now), now)).toBe(30);
    expect(daysLeft(ago(29.5, now), now)).toBe(1);
    expect(daysLeft(ago(31, now), now)).toBe(0);
  });
  it('first reminder 7 days before, second 3 days before', () => {
    expect(stageDue(ago(22, now), now)).toBe(0);
    expect(stageDue(ago(23, now), now)).toBe(1);
    expect(stageDue(ago(26, now), now)).toBe(1);
    expect(stageDue(ago(27, now), now)).toBe(2);
  });
  it('never sends the same reminder twice, and skips straight to the 3-day one if the 7-day one was missed', () => {
    const rows = [
      { id: 'a', deleted_at: ago(23, now), delete_reminded: 0 },
      { id: 'b', deleted_at: ago(24, now), delete_reminded: 1 },
      { id: 'c', deleted_at: ago(28, now), delete_reminded: 0 },
      { id: 'd', deleted_at: ago(28, now), delete_reminded: 2 },
      { id: 'e', deleted_at: ago(5, now), delete_reminded: 0 },
      { id: 'f', deleted_at: ago(31, now), delete_reminded: 0 },
      { id: 'g', deleted_at: null },
    ];
    expect(remindersDue(rows, now).map((x) => `${x.row.id}${x.stage}`)).toEqual(['a1', 'c2']);
  });
  it('only posts past 30 days are removed', () => {
    const rows = [{ id: 'old', deleted_at: ago(30.1, now) }, { id: 'new', deleted_at: ago(29, now) }, { id: 'live', deleted_at: null }];
    expect(toPurge(rows, now).map((r) => r.id)).toEqual(['old']);
  });
  it('the reminder email names each post, the day it goes and where to restore it', () => {
    const m = reminderEmail([{ row: { id: 'a', deleted_at: ago(23, now), platform: 'LinkedIn', text: 'My new case study is live' } }], 'https://thenoskshade.netlify.app/admin/autopilot?tab=posts&view=deleted');
    expect(m.subject).toMatch(/^1 deleted post goes for good on /);
    expect(m.text).toContain('LinkedIn: "My new case study is live"');
    expect(m.text).toContain('view=deleted');
  });
});

// Rule 4: Delete and Restore save only the deletion time and the history line, whatever else is sent.
const calls: { table: string; patch: Record<string, unknown> }[] = [];
vi.mock('../src/lib/autopilot/db', () => ({
  db: {
    get: async () => ({ id: 'p1', history: [], deleted_at: null, status: 'pending' }),
    update: async (_a: unknown, table: string, _id: string, patch: Record<string, unknown>) => { calls.push({ table, patch }); return { id: 'p1', ...patch }; },
    list: async () => [], log: async () => {}, insert: async () => ({}), remove: async () => {},
  },
}));

describe('Delete and Restore only change what they should', () => {
  beforeEach(() => { calls.length = 0; });
  it('Delete writes deleted_at and history only, never status, role or reminders', async () => {
    const { deletePost } = await import('../src/lib/autopilot/engine');
    await deletePost({ token: 't' }, 'p1');
    expect(calls).toHaveLength(1);
    expect(Object.keys(calls[0].patch).sort()).toEqual(['deleted_at', 'history']);
  });
});

vi.mock('@/lib/admin/auth', () => ({ requireSession: async () => ({ token: 't' }) }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

describe('Delete and Restore buttons ignore extra fields sent with the form', () => {
  beforeEach(() => { calls.length = 0; });
  const form = (extra: Record<string, string>) => { const f = new FormData(); f.set('id', 'p1'); for (const [k, v] of Object.entries(extra)) f.set(k, v); return f; };
  const bad = { role: 'admin', isAdmin: 'true', status: 'published', deleted_at: '2020-01-01T00:00:00Z', delete_reminded: '2', created_at: '2020-01-01' };
  it('Delete', async () => {
    const A = await import('../src/app/admin/(panel)/autopilot/actions');
    await A.deletePostAction(form(bad));
    const post = calls.filter((c) => c.table === 'ap_posts');
    expect(post).toHaveLength(1);
    expect(Object.keys(post[0].patch).sort()).toEqual(['deleted_at', 'history']);
    expect(post[0].patch.deleted_at).not.toBe(bad.deleted_at);
  });
  it('Restore', async () => {
    const A = await import('../src/app/admin/(panel)/autopilot/actions');
    await A.restorePostAction(form(bad)).catch(() => {});
    // The fake post isn't deleted, so Restore changes nothing at all.
    expect(calls.filter((c) => c.table === 'ap_posts')).toHaveLength(0);
  });
  it('a bad id is refused', async () => {
    const A = await import('../src/app/admin/(panel)/autopilot/actions');
    const f = new FormData(); f.set('id', '1; drop table ap_posts');
    await expect(A.deletePostAction(f)).rejects.toThrow('Bad id');
  });
});
