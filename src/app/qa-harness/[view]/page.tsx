// QA ONLY (branch qa-round4, never merged): renders the new Autopilot screens with sample rows and no login,
// so GitHub Actions can screenshot them at desktop, tablet and phone sizes.
import { notFound } from 'next/navigation';
import AdminNav from '../../admin/(panel)/AdminNav';
import MobileMenu from '../../admin/(panel)/MobileMenu';
import { OppsTab, OppDetail, LeadDetail, LeadRow } from '../../admin/(panel)/autopilot/items';
import { DEFAULT_SETTINGS } from '@/lib/autopilot/defaults';
import s from '../../admin/admin.module.css';
import u from '../../admin/(panel)/autopilot/autopilot.module.css';

const opp = (i: number, title: string, company: string, paid: boolean, status = 'new') => ({ id: `o${i}`, title, company, source: 'Himalayas', match: 80 - i, status, track: 'learn',
  apply_url: 'https://example.com/apply', description: `Open to: Worldwide · Internship · Junior / intern${paid ? ' · Says it is paid' : ' · Pay not stated: check before applying'}\n\nYou will build React screens with a mentor. Paid monthly stipend. Remote, any country.` });
const OPPS = [opp(1, 'Frontend Developer Intern', 'Paystack-like Co', true), opp(2, 'Software Engineering Internship (Remote)', 'Open Source Labs', true), opp(3, 'Junior Software Engineer', 'Kuda-like Bank', false), opp(4, 'Apprentice Software Developer', 'Andela-like', true, 'applied')];
const lead = (i: number, name: string, signal: string, extra: Record<string, unknown> = {}) => ({ id: `l${i}`, name, kind: 'Just raised money', fit: 70, signal, source: 'TechCrunch', status: 'new', contact_method: 'manual', source_url: 'https://example.com/news', seq_step: 0, ...extra });
const LEADS = [lead(1, 'Ex-special forces founders', 'Ex-special forces founders raise $24.5M to bring military tactics to disasters'), lead(2, 'Paystackish', 'Paystackish raises $3M to build payments for Nigerian merchants', { website: 'https://example.com', seq_step: 1 }), lead(3, 'Exa', 'AI search startup Exa raises $500M at $7B valuation, a 3x bump in 7 months')];

function Shell({ children }: { children: React.ReactNode }) {
  const brand = <div className={s.brand}><span className={s.brandMark}>PN</span>Noskshade</div>;
  const foot = <div className={s.sideFoot}><span>owner@example.com</span><span className={s.conn}><i />Connected to Supabase</span></div>;
  return (
    <div className={s.shell}>
      <aside className={s.side} aria-label="Admin">{brand}<AdminNav />{foot}</aside>
      <MobileMenu brand={brand}><AdminNav />{foot}</MobileMenu>
      <main id="admin-main" className={s.main}>{children}</main>
    </div>
  );
}

export default async function Qa({ params }: { params: Promise<{ view: string }> }) {
  const { view } = await params;
  if (view === 'opps') return <Shell><h1>Autopilot</h1><OppsTab opps={OPPS} view="todo" learnOn /></Shell>;
  if (view === 'opp') return <Shell><OppDetail j={OPPS[0]} back="/admin/autopilot?tab=opps" /></Shell>;
  if (view === 'clients') return <Shell><h1>Autopilot</h1><div className={u.rows}>{LEADS.map((l) => <LeadRow key={l.id} l={l} view="todo" />)}</div></Shell>;
  if (view === 'client') return <Shell><LeadDetail l={LEADS[0]} st={DEFAULT_SETTINGS} back="/admin/autopilot?tab=leads" /></Shell>;
  notFound();
}
