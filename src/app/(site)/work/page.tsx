import type { Metadata } from 'next';
import WorkPage from '@/legacy/pages/Work';
import { getSite, getCases } from '@/lib/content';
import StoryMode from '@/components/story/StoryMode';
import { buildExhibits } from '@/components/story/exhibits';

// Story mode (the 3D hall) is switched off while it's being refined. Set to true to bring the button back.
const STORY_MODE_ON = false;

export const metadata: Metadata = {
  title: 'Product design case studies: fintech, edtech, web and brand',
  description: 'Case studies by Philip Nosike, a product designer in Abuja, Nigeria: fintech and edtech apps, dashboards, websites, brand identity and design systems.',
  alternates: { canonical: '/work' },
};

export default async function Page() {
  const [{ links }, cases] = await Promise.all([getSite(), getCases()]);
  // New case studies (made in the admin) go first in the main list, newest order first.
  const extra = cases.filter((c) => c.card.custom && !c.card.hidden && c.card.cover)
    .sort((a, b) => (a.sort_order ?? 99) - (b.sort_order ?? 99))
    .map((c) => ({ slug: c.slug, title: c.title, kind: c.kind || '', intro: c.card.intro || c.card.desc || '', cover: c.card.cover as string, live: c.card.live }));
  return <><WorkPage ov={{ links }} extra={extra} />{STORY_MODE_ON && <StoryMode exhibits={buildExhibits(cases)} />}</>;
}
