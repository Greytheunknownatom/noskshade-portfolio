// LEARN (Autopilot, deleted posts): Delete doesn't remove a post at once. It moves to Deleted, where you can
// restore it for 30 days. You get an email 7 days and again 3 days before it goes, then a scheduled run removes
// it for good. These are the pure rules (no database), so they can be tested.

export const TRASH_DAYS = 30;
export const REMIND_AT = [7, 3] as const; // days before it goes: stage 1, then stage 2
const DAY = 86_400_000;

/** When a post deleted at `deletedAt` is removed for good. */
export const goneAt = (deletedAt: string | Date) => new Date(new Date(deletedAt).getTime() + TRASH_DAYS * DAY);

/** Whole days left before it goes (0 on the last day). */
export const daysLeft = (deletedAt: string | Date, now = new Date()) => Math.max(0, Math.ceil((goneAt(deletedAt).getTime() - now.getTime()) / DAY));

/** Which reminder is due by now: 0 none yet, 1 the 7-day one, 2 the 3-day one. */
export function stageDue(deletedAt: string | Date, now = new Date()): 0 | 1 | 2 {
  const left = (goneAt(deletedAt).getTime() - now.getTime()) / DAY;
  if (left <= REMIND_AT[1]) return 2;
  if (left <= REMIND_AT[0]) return 1;
  return 0;
}

export interface TrashRow { id: string; deleted_at: string | null; delete_reminded?: number | null; platform?: string; text?: string }

/** Deleted posts whose time is up. */
export const toPurge = (rows: TrashRow[], now = new Date()) => rows.filter((r) => r.deleted_at && goneAt(r.deleted_at).getTime() <= now.getTime());

/** Deleted posts that need a reminder now, with the stage to record once it's sent. Never sends the same
 *  stage twice, and a post that skipped past the 7-day mark gets only the 3-day one. */
export function remindersDue(rows: TrashRow[], now = new Date()): { row: TrashRow; stage: 1 | 2 }[] {
  const out: { row: TrashRow; stage: 1 | 2 }[] = [];
  for (const r of rows) {
    if (!r.deleted_at || goneAt(r.deleted_at).getTime() <= now.getTime()) continue;
    const due = stageDue(r.deleted_at, now), had = Number(r.delete_reminded) || 0;
    if (due > had) out.push({ row: r, stage: due as 1 | 2 });
  }
  return out;
}

const day = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' });

/** The reminder email to yourself: which posts go and when, and where to restore them. */
export function reminderEmail(list: { row: TrashRow }[], adminUrl: string): { subject: string; text: string } {
  const n = list.length;
  const first = list.map((x) => goneAt(x.row.deleted_at!)).sort((a, b) => a.getTime() - b.getTime())[0];
  const lines = list.map(({ row }) => {
    const snip = String(row.text || '').replace(/\s+/g, ' ').trim().slice(0, 70);
    return `- ${row.platform || 'Post'}: "${snip}${String(row.text || '').length > 70 ? '…' : ''}" goes on ${day(goneAt(row.deleted_at!))}`;
  });
  return {
    subject: `${n} deleted post${n === 1 ? '' : 's'} go${n === 1 ? 'es' : ''} for good on ${day(first)}`,
    text: [
      `Hi Philip,`, ``,
      `${n === 1 ? 'This post you deleted is' : 'These posts you deleted are'} about to be removed for good:`, ``,
      ...lines, ``,
      `To keep ${n === 1 ? 'it' : 'any of them'}, open Autopilot, then Posts, then Deleted, and press Restore:`,
      adminUrl, ``,
      `If you don't need ${n === 1 ? 'it' : 'them'}, there's nothing to do.`,
      `Autopilot`,
    ].join('\n'),
  };
}
