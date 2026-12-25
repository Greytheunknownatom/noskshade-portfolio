// LEARN (client brief): a found client is only worth your time if you can say, in a sentence each, why them, what
// they would hire you for, how to pitch it and how to reach them. This file works that out from what Autopilot
// knows (the news headline, how much they raised, whether an email was found). It is plain rules, no AI, so it is
// fast, free and the same every time. It says "likely" because a headline can't tell you everything: open the
// news and their website before you send anything.
import { raiseUsd, moneyLabel } from './sequence';

export type Sector = 'fintech' | 'edtech' | 'consumer' | 'saas' | 'health' | 'climate' | 'public' | 'crypto' | 'deeptech' | 'other';

interface SectorRule { id: Sector; label: string; rx: RegExp; fit: number; need: string; pitch: string; skipIf: string }
// Order matters: the first rule that matches wins. Fit is how close the field is to work you have shipped.
const RULES: SectorRule[] = [
  { id: 'fintech', label: 'Fintech', rx: /\b(fintech|payments?|bank(ing)?|neobank|lending|loans?|credit|wallet|remittance|insur\w*|wealth|invest\w*|savings|accounting|payroll|treasury)\b/i, fit: 88,
    need: 'a clearer app and dashboard: onboarding that builds trust, payments flows, an admin back office for their team',
    pitch: 'Lead with your fintech and admin dashboard work: fewer steps to the first payment and a back office their ops team can use.',
    skipIf: 'they already show a polished app and a design team on LinkedIn' },
  { id: 'edtech', label: 'Education', rx: /\b(edtech|education|learning|school|students?|tutor\w*|courses?|university|teachers?|skills)\b/i, fit: 86,
    need: 'a student app or course workspace, and a dashboard for teachers or admins',
    pitch: 'Lead with your HillCross and course workspace work: students find what is due fast, admins run the school from one place.',
    skipIf: 'the product is offline training or physical schools only' },
  { id: 'public', label: 'Defence / public safety', rx: /\b(military|defen[cs]e|special forces|veterans?|disasters?|emergency|first responders?|police|security forces|government|public sector|civic)\b/i, fit: 55,
    need: 'an operations dashboard for teams in the field (maps, tasks, status) and a clear website for government and NGO buyers',
    pitch: 'Lead with your admin systems work: complex operations made readable under pressure. Keep it to the software, not the field work.',
    skipIf: 'their product is weapons, hardware or training with no software, or you prefer not to work in defence' },
  { id: 'deeptech', label: 'Hardware / deep tech', rx: /\b(chips?|semiconductors?|diamonds?|hardware|robot\w*|satellites?|rockets?|space|materials|quantum|fusion|lab-grown|biotech|drones?|manufactur\w*)\b/i, fit: 45,
    need: 'mostly a website and investor or sales visuals; the product itself has few screens',
    pitch: 'Offer a fixed-price website and pitch visuals, not product design.',
    skipIf: 'their site already looks polished (most of these need little design)' },
  { id: 'health', label: 'Health', rx: /\b(health\w*|clinic\w*|medical|patients?|care|hospital|pharma\w*|telehealth|wellness|mental|doctors?|nurs\w*)\b/i, fit: 72,
    need: 'a patient app or booking flow, and dashboards for clinic staff',
    pitch: 'Lead with your admin and booking work: patients book in a few taps, staff see the day at a glance.',
    skipIf: 'they make drugs, devices or lab research with no app' },
  { id: 'crypto', label: 'Crypto / web3', rx: /\b(crypto|blockchain|web3|defi|stablecoins?|tokens?|nft|bitcoin|ethereum|onchain)\b/i, fit: 62,
    need: 'wallet and trading screens that feel safe to first-time users, and a clear marketing site',
    pitch: 'Lead with your fintech flows: plain-language screens that make an unfamiliar product feel safe.',
    skipIf: 'you would rather not work in crypto' },
  { id: 'climate', label: 'Energy / climate', rx: /\b(solar|energy|climate|battery|batteries|grid|power|carbon|ev|electric|water|agri\w*|farm\w*)\b/i, fit: 64,
    need: 'a monitoring dashboard for customers or field teams, and a website that explains the offer simply',
    pitch: 'Lead with your dashboard work: usage, payments and alerts in one clear screen.',
    skipIf: 'they sell hardware or projects with no software for customers' },
  { id: 'consumer', label: 'Consumer app', rx: /\b(app|marketplace|delivery|e-?commerce|shop\w*|retail|creators?|social|dating|travel|food|fashion|fitness|sports?|gaming|music|events?|tickets?)\b/i, fit: 80,
    need: 'a mobile app and website people enjoy using, and a brand that stands out at launch',
    pitch: 'Lead with your mobile app and brand identity work: a launch-ready app and brand while the money is fresh.',
    skipIf: 'they sell to businesses only and have no app' },
  { id: 'saas', label: 'Software / AI tools', rx: /\b(ai|agents?|software|saas|platform|developers?|api|data|analytics|automation|cloud|security|search|llms?|coding|workflow|crm|b2b|enterprise|infrastructure)\b/i, fit: 74,
    need: 'dashboard UX, onboarding that gets users to value quickly, a design system, and a sharper marketing site',
    pitch: 'Lead with your design systems and admin dashboard work: a product that is easier to learn and faster to build on.',
    skipIf: 'they are a large company that already lists several product designers' },
];
const OTHER: SectorRule = { id: 'other', label: 'Other', rx: /$^/, fit: 60, need: 'a website and brand refresh, and product screens if they have an app',
  pitch: 'Open their website first and find one thing to fix; lead with that.', skipIf: 'you can\'t find what they sell after a minute on their site' };

const AFRICA = /\b(nigeria\w*|lagos|abuja|africa\w*|kenya\w*|nairobi|ghana\w*|accra|egypt\w*|cairo|south africa\w*|rwanda\w*|senegal\w*|ivory coast|côte d’ivoire|morocc\w*)\b/i;

export interface LeadBrief {
  sector: Sector; sectorLabel: string; fit: number; why: string; need: string; pitch: string; skipIf: string;
  reach: string[]; stage: string; state: { label: string; tone: 'gray' | 'blue' | 'green' | 'amber' };
}

/** Where a client stands, in plain words. Comes from what you have already done on the client page. */
export function leadState(l: { status?: string; seq_step?: number | null; seq_stopped?: string | null; website?: string | null; send_state?: string }): LeadBrief['state'] {
  if (l.status === 'skipped') return { label: 'Skipped', tone: 'gray' };
  if (l.seq_stopped === 'They replied') return { label: 'They replied', tone: 'green' };
  if (l.seq_stopped) return { label: 'Stopped', tone: 'gray' };
  const n = Number(l.seq_step) || 0;
  if (n >= 4) return { label: 'All steps sent', tone: 'gray' };
  if (n >= 2) return { label: 'Following up', tone: 'blue' };
  if (n === 1 || l.send_state === 'sent') return { label: 'Reached out', tone: 'blue' };
  if (l.website) return { label: 'Researched', tone: 'amber' };
  return { label: 'New', tone: 'amber' };
}

/** The brief for one client. `l` is the saved lead (name, kind, signal, contact method and step fields). */
export function leadBrief(l: { name?: string; kind?: string; signal?: string; source?: string; contact_method?: string; status?: string; seq_step?: number | null; seq_stopped?: string | null; website?: string | null; send_state?: string }): LeadBrief {
  const text = `${l.name || ''} ${l.signal || ''}`;
  const rule = RULES.find((r) => r.rx.test(text)) || OTHER;
  const usd = raiseUsd(text);
  let fit = rule.fit;
  let stage: string;
  if (usd === null) stage = l.kind === 'Just launched' ? 'Just launched a product' : 'Stage unknown';
  else if (usd < 5e6) { stage = `Early (raised ${moneyLabel(usd)})`; fit += 4; }
  else if (usd <= 50e6) stage = `Growing (raised ${moneyLabel(usd)})`;
  else { stage = `Large (raised ${moneyLabel(usd)})`; fit -= 8; }
  const africa = AFRICA.test(`${text} ${l.source || ''}`);
  if (africa) fit += 6;
  fit = Math.max(20, Math.min(97, fit));

  const money = usd === null ? '' : usd < 5e6 ? 'Small teams at this stage rarely have a designer yet, so a fixed-price package (MVP screens or brand) is easiest to say yes to.'
    : usd <= 50e6 ? 'Teams this size are hiring fast and often take a contract designer to move the roadmap while they hire.'
    : 'A company this size likely has a design team: pitch one clear project (website, design system audit) or ask about contract work.';
  const why = [
    l.kind === 'Just launched' ? `They just launched${l.source ? ` on ${l.source}` : ''}, so first impressions matter now.` : usd !== null ? `They just raised ${moneyLabel(usd)}; new money usually goes into product and hiring.` : '',
    money, africa ? 'They work in Africa, where your local market knowledge is a real plus.' : '',
  ].filter(Boolean).join(' ');

  const byEmail = l.contact_method === 'email';
  const reach = byEmail
    ? ['Email the published address (Autopilot sends each step only when you approve it).', 'Also connect with the founder on LinkedIn with a one-line note.']
    : ['Find the founder or head of product on LinkedIn (buttons below).', 'Comment on their funding or launch post first, then send the short message a day later.', 'If they list a contact email on their own website, save the website and use that.'];

  return { sector: rule.id, sectorLabel: rule.label, fit, why: why || 'Found in the news. Open the article to see what they do.', need: rule.need, pitch: rule.pitch,
    skipIf: rule.skipIf, reach, stage, state: leadState(l) };
}

/** Leads below this fit are not added by the search (they rarely need design work). */
export const MIN_LEAD_FIT = 50;
