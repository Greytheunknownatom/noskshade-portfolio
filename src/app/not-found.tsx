import SiteNav from '@/components/SiteNav';
import StatusPage from '@/components/StatusPage';

export const metadata = { title: 'Page not found', robots: { index: false } };

export default function NotFound() {
  return (
    <div style={{ background: '#f1f1ef', minHeight: '100vh' }}>
      <SiteNav />
      <StatusPage code="404" title="This page doesn’t exist" text="The link may be old or have a typo. Everything I’ve made is one tap away below." />
    </div>
  );
}
