// Shown while a page that isn't cached yet is being built (for example a brand-new case study).
export default function Loading() {
  return (
    <div role="status" aria-label="Loading" style={{ minHeight: '70vh', display: 'grid', placeItems: 'center' }}>
      <span style={{ width: 36, height: 36, borderRadius: '50%', border: '3px solid rgba(14,165,233,0.2)', borderTopColor: '#0ea5e9', animation: 'nkspin 1s linear infinite' }} />
      <style>{'@keyframes nkspin{to{transform:rotate(360deg)}}'}</style>
    </div>
  );
}
