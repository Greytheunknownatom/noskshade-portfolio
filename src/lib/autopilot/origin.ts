import 'server-only';
import { headers } from 'next/headers';
import { SITE_URL } from '../site';
import { safeOrigin } from './pitch';

/** Where the one-pager reads your case-study pictures from: this deploy (so a preview uses its own files)
 *  when the address is one of your Netlify sites, otherwise the live site. Never an address a request made up. */
export async function imageOrigin(): Promise<string> {
  const h = await headers();
  return safeOrigin(h.get('x-forwarded-host') || h.get('host'), h.get('x-forwarded-proto'), SITE_URL, process.env.NODE_ENV !== 'production');
}
