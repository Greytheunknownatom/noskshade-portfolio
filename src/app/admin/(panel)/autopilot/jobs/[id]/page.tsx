import { notFound } from 'next/navigation';
import { requireSessionForPage } from '@/lib/admin/page';
import { db } from '@/lib/autopilot/db';
import { similarKey, pickCaseStudy } from '@/lib/autopilot/apply';
import { getSettings } from '@/lib/autopilot/engine';
import { loadItems } from '@/lib/autopilot/content';
import { JobDetail, OppDetail, jobView, oppView } from '../../items';

// One job, with everything needed to apply. Only an id that looks like an id is used.
export default async function JobPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const session = await requireSessionForPage();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!/^[\w-]{1,64}$/.test(id)) notFound();
  const a = { token: session.token };
  const j = await db.get(a, 'ap_jobs', id).catch(() => null);
  if (!j) notFound();
  // An Opportunity (beginner software role) has its own simpler page and goes back to the Opportunities tab.
  if (j.track === 'learn') return <OppDetail j={j} back={`/admin/autopilot?tab=opps&view=${oppView(String(sp.from || '').replace(/^opps-/, ''))}#j-${j.id}`} />;
  const [list, st, items] = await Promise.all([
    db.list(a, 'ap_jobs', { company: j.company || '' }, { select: 'id,title,company,status', limit: 50 }).catch(() => []),
    getSettings(a), loadItems(a).catch(() => []),
  ]);
  const same = list.filter((x) => x.id !== j.id && similarKey(x.title, x.company) === similarKey(j.title, j.company));
  // The case study closest to this role, for the note to the person you follow up with.
  const best = pickCaseStudy({ name: `${j.title} ${j.company}`, signal: String(j.description || '').slice(0, 600) }, items.filter((i) => i.kind === 'work'));
  return <JobDetail j={j} similar={same} caseStudy={best ? { title: best.title, url: best.url } : undefined} firstName={st.signature.split(/[ ,]/)[0] || 'Philip'} back={`/admin/autopilot?tab=jobs&view=${jobView(sp.from)}#j-${j.id}`} />;
}
