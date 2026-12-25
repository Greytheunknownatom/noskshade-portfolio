'use client';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import s from '../admin.module.css';

// LEARN (mobile menu): on phones and small tablets the side menu is hidden and this bar takes its place.
// The Menu button slides the same menu in from the left. It closes when you tap a link, tap outside it,
// press Escape or tap Close, and focus goes back to the Menu button so keyboard and screen reader users
// don't get lost. While it is open the page behind can't scroll and is hidden from screen readers (inert).
export default function MobileMenu({ brand, children }: { brand: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useCallback((refocus = true) => { setOpen(false); if (refocus) button.current?.focus(); }, []);

  useEffect(() => { setOpen(false); }, [path]); // a link was followed
  useEffect(() => {
    if (!open) return;
    const main = document.getElementById('admin-main');
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    main?.setAttribute('inert', '');
    panel.current?.querySelector<HTMLElement>('a, button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab' || !panel.current) return;
      // Keep Tab inside the menu while it is open.
      const f = [...panel.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; main?.removeAttribute('inert'); document.removeEventListener('keydown', onKey); };
  }, [open, close]);

  // The drawer sits outside the bar: the bar's blur effect would otherwise trap the fixed panel inside it.
  return (
    <div className={s.mobileOnly}>
      <div className={s.mobileBar}>
        <div className={s.mobileBrand}>{brand}</div>
        <button ref={button} type="button" className={s.menuBtn} aria-expanded={open} aria-controls="admin-drawer" onClick={() => setOpen(true)}>
          <Icon name="menu" size={20} /><span>Menu</span>
        </button>
      </div>
      <div className={`${s.scrim} ${open ? s.scrimOn : ''}`} onClick={() => close(false)} aria-hidden="true" />
      <div id="admin-drawer" ref={panel} className={`${s.drawer} ${open ? s.drawerOn : ''}`} role="dialog" aria-modal="true" aria-label="Admin menu" hidden={!open}>
        <div className={s.drawerHead}>
          {brand}
          <button type="button" className={s.closeBtn} onClick={() => close()} aria-label="Close menu"><Icon name="close" size={20} /></button>
        </div>
        <div className={s.drawerBody} onClick={(e) => { if ((e.target as HTMLElement).closest('a')) close(false); }}>{children}</div>
      </div>
    </div>
  );
}
