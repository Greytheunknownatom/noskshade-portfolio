import 'server-only';
import { randomBytes } from 'node:crypto';
import services from '../../../content/services.json';
import { SITE_URL } from '../site';
import { db, type Auth, type Row } from './db';
import { loadItems } from './content';
import { mergeSettings, type APSettings } from './defaults';
import { assetName, buildPitch, pickCases, pickFormat, validToken, type PitchData } from './pitch';
import { pngToA4Pdf, renderCard, renderOnePagerPng, withImages } from './pitch-render';

// LEARN (Autopilot, one-pagers): the server side of client pitches. It gathers your real facts (the message
// you approved, your case studies, your 5D process, your contact details), draws the file, and makes or
// switches the private pitch link. Links and their codes are only ever set here, with the server key.

const SVC: Auth = { service: true };
const STEPS = ((services as Row).processes?.[0]?.steps || []) as { name: string; desc: string }[];
const EMAIL = String((services as Row).contact?.email || '');

export type AssetKind = 'card' | 'onepager';
export interface Asset { name: string; type: 'image/png' | 'application/pdf'; bytes: Uint8Array }

/** Everything the one-pager, the card and the pitch page show for one client. `origin` is where pictures are read from. */
export async function pitchFor(you: Auth, lead: Row, origin: string, withPictures = true): Promise<PitchData> {
  const [raw, items] = await Promise.all([db.getSettingsRaw(you), loadItems(you)]);
  const s = mergeSettings(raw as Partial<APSettings>);
  const cases = items.filter((i) => i.kind === 'work').map((i) => ({ slug: i.slug, title: i.title, description: i.description, kind: i.tag || '', image: i.image, url: i.url }));
  const ordered = pickCases(lead, cases, cases.length);
  const chosen = withPictures ? await withImages(ordered.slice(0, 6), origin, 3) : ordered.slice(0, 3);
  return buildPitch({ lead, cases: chosen, steps: STEPS, who: s.signature, site: SITE_URL, email: EMAIL, linkedin: s.linkedin || '' });
}

/** Draws one file for one client. */
export async function renderAsset(d: PitchData, kind: AssetKind, ext: 'png' | 'pdf'): Promise<Asset> {
  if (kind === 'card') return { name: assetName(d.company, 'card', 'png'), type: 'image/png', bytes: await renderCard(d) };
  const png = await renderOnePagerPng(d);
  if (ext === 'png') return { name: assetName(d.company, 'onepager', 'png'), type: 'image/png', bytes: png };
  return { name: assetName(d.company, 'onepager', 'pdf'), type: 'application/pdf', bytes: await pngToA4Pdf(png, `Product design for ${d.company}`) };
}

/** The file that goes with an email to this client, by the format rule (or your pick). The pitch page goes as a link instead. */
export async function attachmentFor(you: Auth, lead: Row, origin: string): Promise<Asset | null> {
  const { fmt } = pickFormat(lead);
  if (fmt === 1) return null;
  const d = await pitchFor(you, lead, origin);
  if (!d.cases.length) return null; // no picture could be read: send the email without a file rather than an empty one
  return renderAsset(d, fmt === 0 ? 'onepager' : 'card', fmt === 0 ? 'pdf' : 'png');
}

export const pitchUrl = (token: string) => `${SITE_URL}/p/${token}`;
const hasPitchColumns = (l: Row) => 'pitch_token' in l;

/** Turns this client's pitch link on (making the code the first time) or off. Your sign-in is checked first:
 *  the client is read with YOUR login, so only an admin gets this far; the change itself uses the server key. */
export async function setPitchLink(you: Auth, id: string, on: boolean): Promise<string | null> {
  const l = await db.get(you, 'ap_leads', id);
  if (!l) throw new Error('Client not found');
  if (!hasPitchColumns(l)) throw new Error('Run update 18 in Supabase first (see AUTOPILOT.md), then try again.');
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Add the server key (SUPABASE_SERVICE_ROLE_KEY) in Netlify first.');
  const token = validToken(l.pitch_token) ? l.pitch_token : randomBytes(24).toString('base64url');
  await db.update(SVC, 'ap_leads', id, { pitch_token: token, pitch_on: on });
  return on ? pitchUrl(token) : null;
}

/** The pitch link for an email in the pitch-page format: made and switched on as the email goes. */
export async function ensurePitchLink(you: Auth, lead: Row): Promise<string | null> {
  if (pickFormat(lead).fmt !== 1 || !hasPitchColumns(lead)) return null;
  if (lead.pitch_on && validToken(lead.pitch_token)) return pitchUrl(lead.pitch_token);
  return setPitchLink(you, lead.id, true);
}

/** What a visitor with the link sees. Read with the server key, only while the link is on, and only these fields. */
export async function publicPitch(token: string): Promise<PitchData | null> {
  if (!validToken(token) || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const rows = await db.rawPublic(SVC, `ap_leads?pitch_token=eq.${token}&pitch_on=is.true&select=id,name,msg,signal,why,approach,case_study_slug&limit=1`).catch(() => []);
  const l = rows[0];
  if (!l) return null;
  return pitchFor(SVC, l, SITE_URL, false);
}
