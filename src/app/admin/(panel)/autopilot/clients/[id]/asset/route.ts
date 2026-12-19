import { requireSession } from '@/lib/admin/auth';
import { db } from '@/lib/autopilot/db';
import { imageOrigin } from '@/lib/autopilot/origin';
import { pitchFor, renderAsset } from '@/lib/autopilot/pitch-server';

// LEARN (one-pager downloads): draws a client's one-pager or intro card on request, for you to look at or
// download and send in a DM. Only you can open it: the client is read with YOUR login, so the database's
// own rule (admins only) decides. Only two kinds and two file types are accepted, nothing else from the address.
export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[\w-]{1,64}$/.test(id)) return new Response('Not found', { status: 404 });
  const q = new URL(req.url).searchParams;
  const kind = q.get('kind') === 'card' ? 'card' : q.get('kind') === 'onepager' ? 'onepager' : null;
  const ext = q.get('format') === 'pdf' ? 'pdf' : 'png';
  if (!kind || (kind === 'card' && ext === 'pdf')) return new Response('Ask for kind=card (png) or kind=onepager (png or pdf).', { status: 400 });

  let a: { token: string };
  try { a = { token: (await requireSession()).token }; } catch { return new Response('Please sign in again.', { status: 401 }); }
  const lead = await db.get(a, 'ap_leads', id).catch(() => null);
  if (!lead) return new Response('Not found', { status: 404 });

  try {
    const d = await pitchFor(a, lead, await imageOrigin());
    if (!d.cases.length) return new Response('No case-study pictures could be read, so there is nothing to draw yet.', { status: 503 });
    const f = await renderAsset(d, kind, ext);
    return new Response(f.bytes as BodyInit, {
      headers: {
        'Content-Type': f.type,
        'Content-Disposition': `${q.get('dl') === '1' ? 'attachment' : 'inline'}; filename="${f.name}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex',
      },
    });
  } catch (e) {
    console.error('Pitch asset failed', id, (e as Error).message);
    return new Response('Couldn’t draw it just now. Try again in a minute.', { status: 500 });
  }
}
