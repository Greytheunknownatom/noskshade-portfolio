'use client';
import { useRouter } from 'next/navigation';
import LegacyShell from '../LegacyShell';
import Section from '../sections/Work';

// Case studies made in the admin (custom ones) join the top of the main list, in the same big card style.
export interface ExtraCase { slug: string; title: string; kind: string; intro: string; cover: string; live?: string }
const TAG = [{ bc: 'rgba(14,165,233,0.35)', tc: '#0284c7' }, { bc: 'rgba(16,185,129,0.35)', tc: '#059669' }, { bc: 'rgba(139,92,246,0.35)', tc: '#7c3aed' }];

export default function WorkPage({ ov, extra = [] }: { ov?: any; extra?: ExtraCase[] }) {
  const router = useRouter();
  const cards = extra.map((c) => {
    const [eyebrow, rest = ''] = c.kind.split('·').map((s) => s.trim());
    const tags = rest.split(/,|&/).map((s) => s.trim()).filter(Boolean).slice(0, 3).map((label, i) => ({ label, ...TAG[i % TAG.length] }));
    let url = 'thenoskshade.netlify.app/work/' + c.slug;
    try { if (c.live) url = new URL(c.live).host; } catch { /* keep the default */ }
    return { title: c.title, eyebrow, year: '2026', yr: '', hasYr: false, desc: c.intro, tags, url, img: c.cover, slotPh: c.title,
      hasVideo: false, noVideo: true, video: '', open: () => router.push('/work/' + c.slug) };
  });
  return <LegacyShell page="work" ov={ov}>{(v) => <Section v={v} extra={cards as any} />}</LegacyShell>;
}
