import SiteNav from '@/components/SiteNav';
import Track from '@/components/Track';
import Link from 'next/link';

// LEARN (lesson 6): the (site) folder is a route group. The brackets keep it out of the URL
// (/blog, not /site/blog) but let every public page share this layout with the nav.
// The admin lives outside it, so it gets its own clean layout with no public nav.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-pagebody="1" style={{ minHeight: '100vh', overflowX: 'clip', background: '#f1f1ef', color: '#111111', fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      <SiteNav />
      <Track />
      {children}
      <footer style={{ padding: '18px 20px 110px', textAlign: 'center', fontSize: 12.5, color: '#64748b' }}>
        <Link href="/privacy" style={{ color: 'inherit' }}>Privacy</Link> · <Link href="/terms" style={{ color: 'inherit' }}>Terms</Link> · © {new Date().getFullYear()} Philip Nosike
      </footer>
    </div>
  );
}
