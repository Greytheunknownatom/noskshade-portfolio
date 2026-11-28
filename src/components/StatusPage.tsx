import Link from 'next/link';

// LEARN (lesson 13): one calm layout for "not found", "something broke" and empty states,
// so a visitor who hits a dead end always has a clear way back.
export default function StatusPage({ code, title, text, action }: { code: string; title: string; text: string; action?: React.ReactNode }) {
  return (
    <main style={{ minHeight: '78vh', display: 'grid', placeItems: 'center', padding: '120px 20px 60px', fontFamily: "'Plus Jakarta Sans', sans-serif",
      background: 'radial-gradient(ellipse 60% 50% at 80% 0%, rgba(14,165,233,0.16), transparent 60%), radial-gradient(ellipse 50% 45% at 0% 100%, rgba(99,102,241,0.10), transparent 60%)' }}>
      <div style={{ maxWidth: 520, textAlign: 'center' }}>
        <div style={{ fontSize: 'clamp(64px, 12vw, 120px)', fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 1, background: 'linear-gradient(135deg,#0ea5e9,#6366f1)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>{code}</div>
        <h1 style={{ margin: '14px 0 0', fontSize: 'clamp(24px, 3vw, 32px)', fontWeight: 800, letterSpacing: '-0.02em', color: '#0c1d3d' }}>{title}</h1>
        <p style={{ margin: '12px 0 0', fontSize: 16, lineHeight: 1.65, color: '#475569' }}>{text}</p>
        <div style={{ marginTop: 26, display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          {action}
          <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', height: 46, padding: '0 22px', borderRadius: 50, background: 'linear-gradient(135deg,#0ea5e9,#0284c7)', color: '#fff', fontWeight: 700, textDecoration: 'none' }}>Go to the homepage</Link>
          <Link href="/work" style={{ display: 'inline-flex', alignItems: 'center', height: 46, padding: '0 22px', borderRadius: 50, background: '#fff', border: '1.5px solid rgba(0,0,0,0.1)', color: '#111', fontWeight: 700, textDecoration: 'none' }}>See my work</Link>
        </div>
      </div>
    </main>
  );
}
