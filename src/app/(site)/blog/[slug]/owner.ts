'use server';
// LEARN: the share panel asks this whether the person reading is you (signed in to the admin).
// Only then does it show "Post it on my LinkedIn now". Visitors get a plain "no" and nothing else.
import { getSession } from '@/lib/admin/auth';
import { canPublish } from '@/lib/autopilot/platforms';

export async function ownerStatus(): Promise<{ owner: boolean; linkedin: boolean }> {
  const s = await getSession().catch(() => null);
  return s ? { owner: true, linkedin: canPublish('LinkedIn') } : { owner: false, linkedin: false };
}
