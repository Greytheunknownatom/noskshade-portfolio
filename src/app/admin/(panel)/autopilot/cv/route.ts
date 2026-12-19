import { requireSession } from '@/lib/admin/auth';
import { db } from '@/lib/autopilot/db';
import { getSettings } from '@/lib/autopilot/engine';

// LEARN (your CV): the PDF sits in a PRIVATE storage bucket. This link reads it with YOUR sign-in, so the
// bucket's own rule (admins only) decides; a visitor, or a signed-in non-admin, gets nothing.
export const dynamic = 'force-dynamic';

export async function GET() {
  let a: { token: string };
  try { a = { token: (await requireSession()).token }; } catch { return new Response('Please sign in again.', { status: 401 }); }
  const [cv, s] = await Promise.all([db.privateFile(a, 'cv.pdf').catch(() => null), getSettings(a).catch(() => null)]);
  if (!cv) return new Response('Your CV isn’t uploaded yet: Supabase → Storage → private-docs → upload cv.pdf.', { status: 404 });
  return new Response(cv as BodyInit, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${s?.cvName || 'CV.pdf'}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
