import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession, canRefresh, supabaseOn } from '@/lib/admin/auth';
import { logoutAction } from '../actions';
import AdminNav from './AdminNav';
import MobileMenu from './MobileMenu';
import Icon from './Icon';
import s from '../admin.module.css';

export const metadata: Metadata = { title: 'Admin', robots: { index: false, follow: false } };

// LEARN (lesson 6): every page inside (panel) passes through this check first.
// No valid session → back to the login page (or to /admin/refresh if the token just expired).
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect((await canRefresh()) ? '/admin/refresh' : '/admin/login');
  const brand = <div className={s.brand}><span className={s.brandMark}>PN</span>Noskshade</div>;
  const foot = (
    <div className={s.sideFoot}>
      <span>{session.email}</span>
      <span className={s.conn}><i />{supabaseOn ? 'Connected to Supabase' : 'Local mode (files in /content)'}</span>
      <a href="/" target="_blank" className={s.sideLink}><Icon name="external" size={15} />View site</a>
      <form action={logoutAction}><button className={`${s.btn} ${s.ghost} ${s.small}`}><Icon name="logout" size={15} />Sign out</button></form>
    </div>
  );
  // Wide screens: the side menu. Phones and small tablets: a top bar with a Menu button (MobileMenu).
  return (
    <div className={s.shell}>
      <aside className={s.side} aria-label="Admin">
        {brand}
        <AdminNav />
        {foot}
      </aside>
      <MobileMenu brand={brand}><AdminNav />{foot}</MobileMenu>
      <main id="admin-main" className={s.main}>{children}</main>
    </div>
  );
}
