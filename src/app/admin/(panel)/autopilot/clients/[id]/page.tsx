import { notFound } from 'next/navigation';
import { requireSessionForPage } from '@/lib/admin/page';
import { db } from '@/lib/autopilot/db';
import { getSettings } from '@/lib/autopilot/engine';
import { loadItems } from '@/lib/autopilot/content';
import { LeadDetail, leadView } from '../../items';

// One client, with the message and how to reach them. Only an id that looks like an id is used.
export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const session = await requireSessionForPage();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^[\w-]{1,64}$/.test(id)) notFound();
  const a = { token: session.token };
  const [l, st] = await Promise.all([db.get(a, 'ap_leads', id).catch(() => null), getSettings(a)]);
  if (!l) notFound();
  const cs = l.case_study_slug ? (await loadItems(a).catch(() => [])).find((i) => i.kind === 'work' && i.slug === l.case_study_slug) : null;
  return <LeadDetail l={l} st={st} caseTitle={cs?.title} back={`/admin/autopilot?tab=leads&view=${leadView(sp.from)}#l-${l.id}`} />;
}
