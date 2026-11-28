// Shared layout for the Privacy and Terms pages: plain, readable, one column.
export default function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: '130px 20px 90px', fontFamily: "'Plus Jakarta Sans', sans-serif", color: '#1f2937', lineHeight: 1.75, fontSize: 16 }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#0369a1' }}>Last updated {updated}</div>
      <h1 style={{ margin: '10px 0 24px', fontSize: 'clamp(32px, 5vw, 46px)', fontWeight: 800, letterSpacing: '-0.03em', color: '#0c1d3d', lineHeight: 1.1 }}>{title}</h1>
      <div className="legal">{children}</div>
      <style>{'.legal h2{margin:34px 0 8px;font-size:21px;color:#0c1d3d;letter-spacing:-.01em}.legal ul{padding-left:20px}.legal a{color:#0369a1}'}</style>
    </main>
  );
}
