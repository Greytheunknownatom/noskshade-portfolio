// LEARN: hand-drawn SVG icons for the three plans (no emoji, no stock set).
// Spark = a light bulb (prove the idea), Build = stacked layers (a full product and its design system),
// Scale = a rocket (designed, built and launched). Each icon has small parts with their own class
// names, and services.module.css moves those parts when the card is hovered or tapped.
import s from './services.module.css';

function Bulb() {
  return (
    <svg viewBox="0 0 48 48" className={s.piSvg} aria-hidden="true">
      <defs>
        <radialGradient id="pi-glass" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#fffbeb" />
          <stop offset=".6" stopColor="#fde68a" />
          <stop offset="1" stopColor="#fbbf24" />
        </radialGradient>
        <linearGradient id="pi-base" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#94a3b8" />
          <stop offset=".5" stopColor="#f1f5f9" />
          <stop offset="1" stopColor="#64748b" />
        </linearGradient>
      </defs>
      <g className={s.piRays} stroke="#fff" strokeWidth="2.4" strokeLinecap="round">
        <path d="M24 3.5v3.5M9.5 9.5l2.5 2.5M38.5 9.5 36 12M4.5 22H8M40 22h3.5" />
      </g>
      <g className={s.piBulb}>
        <path d="M24 9c-7.2 0-12.5 5.4-12.5 12.2 0 4.3 2.2 7.4 4.4 9.6 1.4 1.4 2.1 2.8 2.1 4.6v.6h12v-.6c0-1.8.7-3.2 2.1-4.6 2.2-2.2 4.4-5.3 4.4-9.6C36.5 14.4 31.2 9 24 9Z" fill="url(#pi-glass)" stroke="#b45309" strokeWidth="1.2" />
        <path className={s.piFilament} d="M20.5 30c0-4 1.2-7 3.5-7s3.5 3 3.5 7" fill="none" stroke="#ea580c" strokeWidth="1.8" strokeLinecap="round" />
        <ellipse cx="19" cy="17" rx="2.6" ry="4" fill="#fff" opacity=".85" transform="rotate(28 19 17)" />
        <rect x="18" y="36.5" width="12" height="3.4" rx="1.4" fill="url(#pi-base)" />
        <rect x="18.8" y="40.2" width="10.4" height="3" rx="1.3" fill="url(#pi-base)" />
        <path d="M21.5 43.5h5l-1 1.8h-3z" fill="#475569" />
      </g>
    </svg>
  );
}

function Layers() {
  const layer = (y: number, cls: string, top: string, side: string) => (
    <g className={cls}>
      <path d={`M24 ${y}l16 8-16 8-16-8z`} fill={top} />
      <path d={`M8 ${y + 8}v3l16 8v-3z`} fill={side} opacity=".9" />
      <path d={`M40 ${y + 8}v3l-16 8v-3z`} fill={side} opacity=".7" />
    </g>
  );
  return (
    <svg viewBox="0 0 48 48" className={s.piSvg} aria-hidden="true">
      <defs>
        <linearGradient id="pi-l1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e0f2fe" /><stop offset="1" stopColor="#7dd3fc" /></linearGradient>
        <linearGradient id="pi-l2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#bae6fd" /></linearGradient>
        <linearGradient id="pi-l3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fef3c7" /><stop offset="1" stopColor="#fbbf24" /></linearGradient>
      </defs>
      {layer(23, s.piL1, 'url(#pi-l1)', '#0369a1')}
      {layer(15, s.piL2, 'url(#pi-l2)', '#0284c7')}
      {layer(7, s.piL3, 'url(#pi-l3)', '#b45309')}
    </svg>
  );
}

function Rocket() {
  return (
    <svg viewBox="0 0 48 48" className={s.piSvg} aria-hidden="true">
      <defs>
        <linearGradient id="pi-body" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#c7d2fe" />
          <stop offset=".45" stopColor="#ffffff" />
          <stop offset="1" stopColor="#a5b4fc" />
        </linearGradient>
        <radialGradient id="pi-win" cx="35%" cy="35%" r="70%"><stop offset="0" stopColor="#7dd3fc" /><stop offset="1" stopColor="#1e3a8a" /></radialGradient>
        <linearGradient id="pi-fire" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fde68a" /><stop offset=".5" stopColor="#f59e0b" /><stop offset="1" stopColor="#ef4444" stopOpacity="0" /></linearGradient>
      </defs>
      <g className={s.piRocket}>
        <path className={s.piFlame} d="M20 35.5h8c0 4-2 8.5-4 11-2-2.5-4-7-4-11Z" fill="url(#pi-fire)" />
        <path d="M17 27.5 10.5 33v4l7-3.5zM31 27.5l6.5 5.5v4l-7-3.5z" fill="#f59e0b" stroke="#b45309" strokeWidth=".8" />
        <path d="M24 3c-5.5 4.5-8 11.5-8 19v12.5h16V22c0-7.5-2.5-14.5-8-19Z" fill="url(#pi-body)" stroke="#4338ca" strokeWidth="1.1" />
        <path d="M18.7 10h10.6A20 20 0 0 0 24 3a20 20 0 0 0-5.3 7Z" fill="#f59e0b" />
        <circle cx="24" cy="19" r="4.3" fill="url(#pi-win)" stroke="#f59e0b" strokeWidth="1.6" />
        <circle cx="22.6" cy="17.6" r="1.2" fill="#fff" opacity=".9" />
        <rect x="21.5" y="27.5" width="5" height="9" rx="2" fill="#6366f1" />
      </g>
    </svg>
  );
}

const MAP: Record<string, () => React.JSX.Element> = { spark: Bulb, build: Layers, scale: Rocket };

export default function PlanIcon({ id, accent }: { id: string; accent: string }) {
  const Icon = MAP[id];
  return (
    <span className={`${s.planIcon} ${s['pi_' + id] ?? ''}`} style={{ ['--acc' as string]: accent }} aria-hidden="true">
      {Icon ? <Icon /> : <span className={s.piDot} />}
    </span>
  );
}
