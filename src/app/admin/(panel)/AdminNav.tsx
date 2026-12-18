'use client';
import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import Icon from './Icon';
import s from '../admin.module.css';

const LINKS = [
  { href: '/admin', label: 'Overview', icon: 'overview' },
  { href: '/admin/visits', label: 'Visits', icon: 'chart' },
  { href: '/admin/enquiries', label: 'Enquiries', icon: 'mail' },
  { href: '/admin/cases', label: 'Case studies', icon: 'layers' },
  { href: '/admin/posts', label: 'Journal posts', icon: 'pen' },
  { href: '/admin/autopilot', label: 'Autopilot', icon: 'send' },
  { href: '/admin/home', label: 'Homepage & links', icon: 'home' },
  { href: '/admin/services', label: 'Services & prices', icon: 'tag' },
];

// A small spinner inside the link you tapped, while that page is on its way.
function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className={s.navSpin} aria-hidden /> : null;
}

const isOn = (href: string, path: string) => (href === '/admin' ? path === '/admin' : path.startsWith(href));

export default function AdminNav() {
  const path = usePathname();
  // The tapped item lights up straight away, before the new page arrives.
  const [tapped, setTapped] = useState<string | null>(null);
  useEffect(() => setTapped(null), [path]);
  return (
    <nav className={s.nav}>
      {LINKS.map((l) => {
        const on = tapped ? tapped === l.href : isOn(l.href, path);
        return (
          <Link key={l.href} href={l.href} onClick={() => setTapped(l.href)} className={`${s.navLink} ${on ? s.navActive : ''}`} aria-current={on ? 'page' : undefined}>
            <Icon name={l.icon} />{l.label}<Pending />
          </Link>
        );
      })}
    </nav>
  );
}
