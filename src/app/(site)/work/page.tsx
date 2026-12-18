import type { Metadata } from 'next';
import WorkPage from '@/legacy/pages/Work';
import { getSite, getCases } from '@/lib/content';
import { MoreWork } from '@/components/CaseExtras';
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
  return <><WorkPage ov={{ links }} /><MoreWork cases={cases} />{STORY_MODE_ON && <StoryMode exhibits={buildExhibits(cases)} />}</>;
}
