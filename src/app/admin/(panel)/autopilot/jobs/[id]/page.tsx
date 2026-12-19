import { notFound } from 'next/navigation';
import { requireSessionForPage } from '@/lib/admin/page';
import { db } from '@/lib/autopilot/db';
import { similarKey } from '@/lib/autopilot/apply';
import { JobDetail, jobView } from '../../items';

// One job, with everything needed to apply. Only an id that looks like an id is used.
export default async function JobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const session = await requireSessionForPage();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^[\w-]{1,64}$/.test(id)) notFound();
  const a = { token: session.token };
  const j = await db.get(a, 'ap_jobs', id).catch(() => null);
  if (!j) notFound();
  const same = (await db.list(a, 'ap_jobs', { company: j.company || '' }, { select: 'id,title,company,status', limit: 50 }).catch(() => []))
    .filter((x) => x.id !== j.id && similarKey(x.title, x.company) === similarKey(j.title, j.company));
  return <JobDetail j={j} similar={same} back={`/admin/autopilot?tab=jobs&view=${jobView(sp.from)}#j-${j.id}`} />;
}
