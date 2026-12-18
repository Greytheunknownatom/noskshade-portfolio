import s from '../admin.module.css';

// Shown the instant you tap something, while the page's data loads.
export default function Skeleton({ kind = 'list' }: { kind?: 'list' | 'editor' }) {
  return (
    <div className={s.skelWrap} role="status" aria-live="polite">
      <span className={s.srOnly}>Loading…</span>
      <div className={s.head}><div><div className={`${s.skel} ${s.skelTitle}`} /><div className={`${s.skel} ${s.skelLine}`} style={{ width: 220 }} /></div></div>
      {kind === 'list' ? (
        <div className={`${s.card} ${s.pad}`}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className={s.skelRow}><div className={`${s.skel} ${s.skelThumb}`} /><div className={`${s.skel} ${s.skelLine}`} style={{ width: `${70 - i * 6}%` }} /></div>
          ))}
        </div>
      ) : (
        <div className={`${s.card} ${s.pad}`}>
          {[40, 100, 100, 70, 100, 85].map((w, i) => <div key={i} className={`${s.skel} ${i % 3 === 1 ? s.skelBox : s.skelLine}`} style={{ width: `${w}%` }} />)}
        </div>
      )}
    </div>
  );
}
