'use client';
// Last line of defence: if even the main layout fails, show a plain page instead of a blank screen.
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en"><body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#f3f6fa', color: '#0c1d3d', display: 'grid', placeItems: 'center', minHeight: '100vh', textAlign: 'center', padding: 20 }}>
      <div><h1 style={{ fontSize: 28 }}>Something went wrong</h1><p style={{ color: '#475569' }}>Please try again in a moment.</p>
        <button onClick={reset} style={{ marginTop: 12, height: 44, padding: '0 20px', borderRadius: 40, border: 0, background: '#0284c7', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Try again</button></div>
    </body></html>
  );
}
