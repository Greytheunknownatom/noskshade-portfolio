'use client';
// LEARN (Autopilot, posting by hand): after you approve a post, Post works like the share buttons on your journal
// posts. It copies the text, saves the picture where the app needs one, and opens that network's own post box in
// a new tab (LinkedIn and X fill the text in for you). You post it yourself, then press "I posted it".
import { useState } from 'react';
import u from './autopilot.module.css';

const copy = (t: string) => { try { return navigator.clipboard?.writeText(t) ?? Promise.resolve(); } catch { return Promise.resolve(); } };

/** The post box to open for each network. Only fixed, official addresses: nothing from the post decides where it goes. */
export function composeUrl(platform: string, text: string): string {
  const t = encodeURIComponent(text);
  switch (platform) {
    case 'LinkedIn': return `https://www.linkedin.com/feed/?shareActive=true&text=${t}`;
    case 'X': return `https://x.com/intent/post?text=${t}`;
    case 'Instagram': return 'https://www.instagram.com/';
    case 'TikTok': return 'https://www.tiktok.com/upload';
    case 'Behance': return 'https://www.behance.net/';
    case 'Dribbble': return 'https://dribbble.com/';
    default: return '';
  }
}

/** The text to post. LinkedIn and X get the link added at the end if it isn't in it already; Instagram and TikTok
 *  captions are left as written (links there can't be tapped). */
export const postText = (platform: string, text: string, link?: string) =>
  ((platform === 'LinkedIn' || platform === 'X') && link && /^https:\/\/[^\s]+$/.test(link) && !text.includes(link) ? `${text.trim()}\n\n${link}` : text.trim());

/** Your own picture as a path on this site (so the browser can save it), or '' for anything else. */
export function ownPicture(art: string | undefined, origin: string): string {
  if (!art) return '';
  try {
    const u = new URL(art, origin);
    const ours = u.origin === origin || u.hostname === 'thenoskshade.netlify.app';
    return ours && u.protocol === 'https:' && /^\/assets\/[\w\-./]+\.(png|jpe?g|webp)$/i.test(u.pathname) && !u.pathname.includes('..') ? u.pathname : '';
  } catch { return ''; }
}

const FILLS = new Set(['LinkedIn', 'X']); // these fill the text in for you; the rest need it pasted
const NEEDS_PICTURE = new Set(['Instagram', 'Behance', 'Dribbble']);

export default function PostButton({ platform, text, link, art }: { platform: string; text: string; link?: string; art?: string }) {
  const [msg, setMsg] = useState('');
  const full = postText(platform, text, link);
  const url = composeUrl(platform, full);
  if (!url) return null;

  const go = () => {
    const picture = NEEDS_PICTURE.has(platform) ? ownPicture(art, window.location.origin) : '';
    copy(full).then(() => {}, () => {});
    if (picture) { const a = document.createElement('a'); a.href = picture; a.download = picture.split('/').pop() || 'picture'; document.body.appendChild(a); a.click(); a.remove(); }
    window.open(url, '_blank', 'noopener');
    setMsg(FILLS.has(platform)
      ? `${platform} opened with your text filled in. If it’s missing, paste it: it’s copied. After posting, press I posted it.`
      : `Text copied${picture ? ' and the picture is downloading' : ''}. In ${platform}, ${platform === 'TikTok' ? 'upload your video' : 'add the picture'}, paste the text and post. Then press I posted it.`);
  };

  return (
    <div className={u.postWrap}>
      <button type="button" className={`${u.b} ${u.b_primary} ${u.bs}`} onClick={go}>
        Post on {platform} <span aria-hidden="true">↗</span><span className={u.srOnly}> (opens in a new tab)</span>
      </button>
      {msg && <p role="status" className={u.postMsg}>{msg}</p>}
    </div>
  );
}
