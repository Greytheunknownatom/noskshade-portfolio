'use client';
// LEARN (lesson 4): only the share buttons need the browser (clipboard, opening apps, the phone's share menu),
// so only they ship JavaScript.
// LEARN (lesson 15): Instagram and TikTok don't accept posts from a website, so each post has ready-made files
// (carousel slides, a vertical video, a LinkedIn PDF) in /assets/social/<slug>/. The panel saves them to the phone
// (or opens the phone's share menu with them), copies the caption, and opens the app. Ported from the old site.
import React, { useEffect, useRef, useState, useTransition } from 'react';
import { ownerStatus } from './owner';
import { postToLinkedInAction } from '@/app/admin/actions';

// perPost: images[i] belongs to thread post i (one picture per post, matching what that post says).
export interface XThread { images: string[]; thread: string[]; perPost?: boolean }
export interface SocialEntry { slides: string[]; video: string; seconds: number; instagram: string; tiktok: string; url: string; pdf?: string; linkedin?: string; x?: XThread }
type Kind = 'ig' | 'tt' | 'li' | 'x';
type Fmt = '' | 'pdf' | 'video' | 'link';

const APP: Record<Kind, string> = { ig: 'Instagram', tt: 'TikTok', li: 'LinkedIn', x: 'X' };
// X counts every link as 23 characters.
const xLen = (t: string) => t.replace(/https?:\/\/\S+/g, 'x'.repeat(23)).length;
const xIntent = (t: string) => `https://x.com/intent/post?text=${encodeURIComponent(t)}`;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const mime = (u: string) => (u.endsWith('.mp4') ? 'video/mp4' : u.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
const copy = (t: string) => { try { navigator.clipboard?.writeText(t).catch(() => {}); } catch { /* clipboard blocked */ } };

export default function ShareBar({ url, title, liText, slug, social }: { url: string; title: string; liText: string; slug: string; social: SocialEntry | null }) {
  const d = social;
  const base = `/assets/social/${slug}/`;
  const [copied, setCopied] = useState(false);
  const [kind, setKind] = useState<Kind | null>(null);
  const [liFmt, setLiFmt] = useState<Fmt>('pdf');
  const [msg, setMsg] = useState('');
  const [capCopied, setCapCopied] = useState(false);
  const [xCopied, setXCopied] = useState(-1);
  // When you (the owner) are signed in, LinkedIn can be posted straight from here, carousel included.
  const [owner, setOwner] = useState<{ owner: boolean; linkedin: boolean }>({ owner: false, linkedin: false });
  const [liBusy, startLi] = useTransition();
  const [liDone, setLiDone] = useState<{ ok: boolean; message?: string } | null>(null);
  // Asked only when the LinkedIn panel opens, so ordinary page visits cost no server calls.
  const asked = useRef(false);
  useEffect(() => { if (kind === 'li' && !asked.current) { asked.current = true; ownerStatus().then(setOwner).catch(() => {}); } }, [kind]);
  const cache = useRef<Record<string, File[] | null>>({});

  const fmt: Fmt = kind === 'li' ? liFmt : '';
  const text = (k: Kind | null) => (!d ? '' : k === 'x' ? (d.x?.thread[0] ?? '') : k === 'tt' ? d.tiktok : k === 'li' ? (d.linkedin || liText) : d.instagram);
  const urls = (k: Kind, f: Fmt) => {
    if (!d) return [] as string[];
    if (k === 'ig') return d.slides.map((s) => base + s);
    if (k === 'x') return (d.x?.images ?? []).map((s) => base + s);
    if (k === 'tt' || f === 'video') return [base + d.video];
    if (f === 'pdf' && d.pdf) return [base + d.pdf];
    return [];
  };

  // Load the files as soon as a panel opens, so a tap can open the phone's share menu straight away
  // (phones block a share menu that opens seconds after the tap).
  const prefetch = (k: Kind, f: Fmt) => {
    const list = urls(k, f); const key = `${k}:${f}`;
    if (!list.length || key in cache.current) return;
    cache.current[key] = null;
    Promise.all(list.map((u) => fetch(u).then((r) => r.blob())))
      .then((blobs) => { cache.current[key] = blobs.map((b, i) => new File([b], `${slug}-${list[i].split('/').pop()}`, { type: mime(list[i]) })); })
      .catch(() => { delete cache.current[key]; });
  };
  const files = (k: Kind, f: Fmt) => cache.current[`${k}:${f}`] || null;

  const download = (k: Kind, f: Fmt, only?: number) => {
    let list = urls(k, f); if (typeof only === 'number') list = [list[only]];
    list.forEach((u, i) => setTimeout(() => { const a = document.createElement('a'); a.href = u; a.download = `${slug}-${u.split('/').pop()}`; document.body.appendChild(a); a.click(); a.remove(); }, i * 350));
  };

  // Step 1: save the files to the phone (iPhone: share menu "Save"; others: download) and copy the text.
  const save = () => {
    if (!kind) return; const app = APP[kind];
    copy(text(kind));
    if (kind === 'li' && fmt === 'link') { setMsg('Post text copied. Tap Open LinkedIn: the text and the picture card are ready to post.'); return; }
    const fl = files(kind, fmt);
    let can = false;
    try { can = !!(isIOS() && fl && fmt !== 'pdf' && navigator.canShare?.({ files: fl })); } catch { /* not supported */ }
    if (can && fl) {
      navigator.share({ files: fl }).then(() => setMsg(`Saved. Text copied. Now tap Open ${app}.`)).catch((e) => { if (e?.name !== 'AbortError') download(kind, fmt); });
      setMsg(`Choose “Save ${fl[0].type.startsWith('video') ? 'Video' : fl.length > 1 ? `${fl.length} Images` : 'Image'}” in the menu. The text is copied.`);
      return;
    }
    download(kind, fmt);
    setMsg(`Saving to your downloads${fmt === 'pdf' ? '' : ' (they show in your gallery)'}. The text is copied. Now tap Open ${app}.`);
  };

  // The phone's share menu with the files (and the text where the app accepts it).
  const share = (k: Kind, f: Fmt, only?: number) => {
    const app = APP[k]; const t = text(k);
    copy(t);
    let fl = files(k, f);
    if (!fl) { prefetch(k, f); setMsg('Still loading. Tap again in a second.'); return; }
    if (typeof only === 'number') fl = [fl[only]];
    const data: ShareData = k === 'ig' ? { files: fl } : { files: fl, text: t };
    let can = false;
    try { can = !!navigator.canShare?.(data); } catch { /* not supported */ }
    if (!can) { download(k, f, only); setMsg(`This browser can’t share files (computers usually can’t), so they’re downloading. The text is copied: open ${app}, attach the file and paste.`); return; }
    navigator.share(data).then(() => setMsg('Done. If the text didn’t come through, paste it: it’s copied.')).catch((e) => {
      if (e?.name === 'AbortError') return;
      setMsg(`Your phone wouldn’t share that. Use step 1 to save it, then post from the ${app} app.`);
    });
  };

  const open = (k: Kind) => { prefetch(k, k === 'li' ? liFmt : ''); setKind(k); setMsg(''); setCapCopied(false); setXCopied(-1); };
  const copyX = (i: number) => { const done = () => setXCopied(i); navigator.clipboard?.writeText(d?.x?.thread[i] ?? '').then(done, done); };
  const close = () => { setKind(null); setMsg(''); };
  useEffect(() => {
    if (!kind) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [kind]);

  const liUrl = `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent((d?.linkedin || liText) || `${title}\n\n${url}`)}`;
  // Posts without ready-made social files keep the simple LinkedIn button.
  const openLi = () => (d ? open('li') : window.open(liUrl, '_blank', 'noopener'));
  const copyLink = () => { const done = () => { setCopied(true); setTimeout(() => setCopied(false), 2200); }; navigator.clipboard?.writeText(url).then(done, done); };

  const ig = kind === 'ig', tt = kind === 'tt', li = kind === 'li', xx = kind === 'x';
  const thread = d?.x?.thread ?? [];
  const perPost = !!d?.x?.perPost;
  const app = kind ? APP[kind] : '';
  const nSlides = d?.slides.length ?? 0, secs = d?.seconds ?? 0;
  const FM: { id: Fmt; label: string; sub: string }[] = [
    ...(d?.pdf ? [{ id: 'pdf' as Fmt, label: 'Carousel', sub: `${nSlides} slides as a PDF` }] : []),
    { id: 'video', label: 'Video', sub: `${secs} seconds, vertical` },
    { id: 'link', label: 'Link only', sub: 'Text + picture card' },
  ];
  const step3 = xx ? (perPost
      ? 'Post 1’s text is filled in: attach image 1 and post. Then tap Reply under your own post, paste post 2 (Copy below) and attach image 2. Keep going in order. Each post is under 280 characters, so it fits a free X account.'
      : 'In X, attach the 4 images to the first post. Then tap + under it to add each next post below in order: copy them one by one from the list. Post all.')
    : ig ? 'Tap + › Post, pick the slides from your gallery in order, then paste the caption. It’s already copied.'
    : tt ? 'Tap + › Upload, pick the video from your gallery, then paste the caption. It’s already copied.'
    : fmt === 'pdf' ? 'In the post box, tap + › Add a document, choose the PDF and give it a title. Your text is filled in (if not, paste it: it’s copied). Post.'
    : fmt === 'video' ? 'In the post box, tap the video icon and choose the video. Your text is filled in (if not, paste it: it’s copied). Post.'
    : 'Your text is filled in, with the picture card that links to the post. If the text is missing, paste it: it’s copied. Post.';
  const accent = xx ? '#111111' : ig ? '#be185d' : tt ? '#111111' : '#0a66c2';
  const btnBg = xx ? '#111111' : ig ? 'linear-gradient(135deg,#f58529,#dd2a7b 50%,#8134af)' : tt ? '#111111' : '#0a66c2';
  const saveLabel = xx ? (perPost ? `Save the ${thread.length} images (one per post)` : 'Save the 4 images to your phone') : ig ? `Save all ${nSlides} slides to your phone` : tt ? 'Save the video to your phone' : fmt === 'pdf' ? 'Save the carousel (PDF)' : fmt === 'video' ? 'Save the video' : 'Copy the post text';
  const appUrl = xx ? xIntent(thread[0] ?? '') : ig ? 'https://www.instagram.com/' : tt ? 'https://www.tiktok.com/upload' : liUrl;
  const showSlides = ig || fmt === 'pdf', showX = xx, showVideo = tt || fmt === 'video', showLink = fmt === 'link';
  const showMore = tt || (li && fmt !== 'link');
  const pill: React.CSSProperties = { cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '7px', height: '38px', padding: '0 16px', borderRadius: '50px', border: 'none', fontSize: '12px', fontWeight: 800, color: '#ffffff' };

  return (
    <>
      <div data-blogshare="1" style={{ marginTop: '28px', padding: '18px 0', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '14px', borderTop: '1px solid rgba(0,0,0,0.08)', borderBottom: '1px solid rgba(0,0,0,0.08)' }}>
        <div style={{ fontSize: '13px', fontWeight: 800, color: '#111111' }}>Share this post</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button data-blogbtn="1" type="button" onClick={openLi} style={{ ...pill, background: '#0a66c2' }}><svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path fill="#ffffff" d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.5h4V21H3V9.5Zm7 0h3.8v1.6h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5.1c0-1.2 0-2.8-1.7-2.8s-2 1.3-2 2.7V21h-4V9.5Z"></path></svg>LinkedIn</button>
          {d?.x ? (
            <button data-blogbtn="1" type="button" onClick={() => open('x')} style={{ ...pill, background: '#111111' }}><svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path fill="#ffffff" d="M18.2 2h3.4l-7.4 8.5L23 22h-6.8l-5.3-7-6.1 7H1.4l7.9-9.1L1 2h7l4.8 6.4L18.2 2Zm-1.2 18h1.9L7.1 3.9H5.1L17 20Z"></path></svg>X</button>
          ) : (
            <a href={`https://x.com/intent/post?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noopener" style={{ display: 'inline-flex', alignItems: 'center', height: '38px', padding: '0 16px', borderRadius: '50px', background: 'rgba(255,255,255,0.75)', border: '1.5px solid rgba(0,0,0,0.08)', fontSize: '12px', fontWeight: 700, color: '#111111', textDecoration: 'none' }}>X</a>
          )}
          {d && (<>
            <button data-blogbtn="1" type="button" onClick={() => open('ig')} style={{ ...pill, background: 'linear-gradient(135deg,#f58529,#dd2a7b 50%,#8134af)' }}><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="#fff" strokeWidth="2"></rect><circle cx="12" cy="12" r="4.2" fill="none" stroke="#fff" strokeWidth="2"></circle><circle cx="17.3" cy="6.7" r="1.3" fill="#fff"></circle></svg>Instagram</button>
            <button data-blogbtn="1" type="button" onClick={() => open('tt')} style={{ ...pill, background: '#111111' }}><svg width="13" height="14" viewBox="0 0 24 26" aria-hidden="true"><path d="M17 1c.4 3.1 2.2 5 5 5.3v4c-1.9.1-3.6-.5-5-1.5v8.4c0 4.3-3.4 7.8-7.6 7.8S1.8 21.5 1.8 17.2c0-4.6 4-8.1 8.6-7.6v4.2c-.4-.1-.8-.2-1.2-.2-1.9 0-3.4 1.6-3.4 3.6s1.5 3.6 3.4 3.6c2 0 3.6-1.6 3.6-3.7V1h4.2Z" fill="#25F4EE" transform="translate(-0.6,-0.4)"></path><path d="M17 1c.4 3.1 2.2 5 5 5.3v4c-1.9.1-3.6-.5-5-1.5v8.4c0 4.3-3.4 7.8-7.6 7.8S1.8 21.5 1.8 17.2c0-4.6 4-8.1 8.6-7.6v4.2c-.4-.1-.8-.2-1.2-.2-1.9 0-3.4 1.6-3.4 3.6s1.5 3.6 3.4 3.6c2 0 3.6-1.6 3.6-3.7V1h4.2Z" fill="#FE2C55" transform="translate(0.6,0.4)"></path><path d="M17 1c.4 3.1 2.2 5 5 5.3v4c-1.9.1-3.6-.5-5-1.5v8.4c0 4.3-3.4 7.8-7.6 7.8S1.8 21.5 1.8 17.2c0-4.6 4-8.1 8.6-7.6v4.2c-.4-.1-.8-.2-1.2-.2-1.9 0-3.4 1.6-3.4 3.6s1.5 3.6 3.4 3.6c2 0 3.6-1.6 3.6-3.7V1h4.2Z" fill="#ffffff"></path></svg>TikTok</button>
          </>)}
          <button data-blogbtn="1" type="button" onClick={copyLink} style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px', height: '38px', padding: '0 16px', borderRadius: '50px', background: copied ? 'rgba(34,197,94,0.12)' : 'rgba(255,255,255,0.75)', border: `1.5px solid ${copied ? 'rgba(34,197,94,0.4)' : 'rgba(0,0,0,0.08)'}`, fontSize: '12px', fontWeight: 700, color: copied ? '#15803d' : '#111111', transition: 'all 0.2s ease' }}>{copied ? '✓ Link copied' : 'Copy link'}</button>
        </div>
      </div>

      {d && kind && (
        <div onClick={close} style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(15,23,42,0.55)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
          <div role="dialog" aria-modal="true" aria-label={`Share to ${app}`} onClick={(e) => e.stopPropagation()} style={{ position: 'relative', width: '100%', maxWidth: '720px', maxHeight: 'calc(100vh - 32px)', overflow: 'auto', borderRadius: '28px', background: '#f8f8f6', boxShadow: '0 30px 80px rgba(0,0,0,0.35)', padding: 'clamp(20px, 3vw, 32px)', boxSizing: 'border-box', fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', color: accent }}>{xx ? `X thread · ${thread.length} posts` : ig ? `Instagram carousel · ${nSlides} slides` : tt ? `TikTok video · ${secs} seconds` : 'LinkedIn post'}</div>
                <h2 style={{ margin: '6px 0 0', fontSize: '24px', fontWeight: 800, letterSpacing: '-0.02em', color: '#111111' }}>Share to {app}</h2>
                <p style={{ margin: '6px 0 0', fontSize: '14px', lineHeight: 1.6, color: '#4b5563' }}>{xx ? (perPost ? `A ready-made thread of ${thread.length} short posts. Each one has its own picture that matches what it says, and the last links here.` : 'A ready-made thread. The first post carries 4 images, the rest are short follow-ups, and the last one links here. Every post fits X’s 280 characters.') : ig ? 'A ready-made carousel. Instagram doesn’t accept a full carousel from a website, so save the slides, then post them from the app. Tap any single slide to send just that one to Instagram.' : tt ? 'A ready-made vertical video. TikTok only takes uploads inside its app, so save the video, then post it from TikTok.' : 'Choose what to post with the story. LinkedIn carousels are PDFs people swipe through.'}</p>
              </div>
              <button data-blogbtn="1" type="button" aria-label="Close" onClick={close} style={{ flex: '0 0 auto', cursor: 'pointer', width: '40px', height: '40px', borderRadius: '50%', border: '1.5px solid rgba(0,0,0,0.1)', background: '#ffffff', fontSize: '18px', fontWeight: 700, color: '#111111' }}>✕</button>
            </div>

            {li && owner.owner && (
              <div style={{ marginTop: '18px', padding: '16px', borderRadius: '16px', background: 'rgba(10,102,194,0.08)', border: '1.5px solid rgba(10,102,194,0.25)' }}>
                <div style={{ fontSize: '14px', fontWeight: 800, color: '#0a3d73' }}>Post it on your LinkedIn now</div>
                <p style={{ margin: '4px 0 12px', fontSize: '13px', lineHeight: 1.6, color: '#334155' }}>{owner.linkedin ? 'One tap: the post text and the swipeable PDF carousel go straight to your LinkedIn. Only you see this.' : 'LinkedIn isn’t connected yet (LINKEDIN_TOKEN in Netlify). Until then this saves the post in Autopilot, ready to copy.'}</p>
                <button data-blogbtn="1" type="button" disabled={liBusy} onClick={() => { if (!confirm('Post this on your LinkedIn now?')) return; startLi(async () => setLiDone(await postToLinkedInAction(slug))); }}
                  style={{ cursor: liBusy ? 'wait' : 'pointer', height: '44px', padding: '0 20px', borderRadius: '50px', border: 'none', background: '#0a66c2', color: '#ffffff', fontSize: '14px', fontWeight: 800 }}>
                  {liBusy ? 'Posting…' : owner.linkedin ? 'Post to LinkedIn with the carousel' : 'Save it in Autopilot'}
                </button>
                {liDone && <p role="status" style={{ margin: '10px 0 0', fontSize: '13px', fontWeight: 700, color: liDone.ok ? '#15803d' : '#b91c1c' }}>{liDone.message}</p>}
              </div>
            )}

            {li && (
              <div role="group" aria-label="What to post" style={{ marginTop: '18px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {FM.map((m) => { const on = fmt === m.id; return (
                  <button key={m.id} data-blogbtn="1" type="button" aria-pressed={on} onClick={() => { prefetch('li', m.id); setLiFmt(m.id); setMsg(''); }} style={{ cursor: 'pointer', flex: '1 1 140px', minHeight: '56px', padding: '8px 14px', borderRadius: '16px', border: `1.5px solid ${on ? '#0a66c2' : 'rgba(0,0,0,0.12)'}`, background: on ? '#0a66c2' : '#ffffff', color: on ? '#ffffff' : '#111111', textAlign: 'left' }}><span style={{ display: 'block', fontSize: '14px', fontWeight: 800 }}>{m.label}</span><span style={{ display: 'block', marginTop: '2px', fontSize: '11.5px', fontWeight: 600, opacity: 0.8 }}>{m.sub}</span></button>
                ); })}
              </div>
            )}

            {showX && !perPost && (
              <div style={{ marginTop: '20px', display: 'flex', flexWrap: 'wrap', gap: '6px', maxWidth: '420px', borderRadius: '18px', overflow: 'hidden' }}>
                {(d.x?.images ?? []).map((s, i) => (
                  <button key={s} data-blogbtn="1" type="button" aria-label={`Share image ${i + 1} on its own`} onClick={() => share('x', '', i)} style={{ flex: '0 0 calc(50% - 3px)', padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}>
                    <img src={base + s} alt="" draggable={false} loading="lazy" style={{ display: 'block', width: '100%', aspectRatio: '1 / 1', objectFit: 'cover' }} />
                  </button>
                ))}
              </div>
            )}
            {showSlides && (
              <div style={{ marginTop: '20px', display: 'flex', gap: '12px', overflowX: 'auto', paddingBottom: '8px', scrollSnapType: 'x mandatory' }}>
                {d.slides.map((s, i) => (
                  <button key={s} data-blogbtn="1" type="button" aria-label={ig ? `Share slide ${i + 1} on its own` : `Slide ${i + 1}`} onClick={() => ig && share('ig', '', i)} style={{ flex: '0 0 auto', padding: 0, border: 'none', background: 'none', cursor: ig ? 'pointer' : 'default', scrollSnapAlign: 'start' }}>
                    <img src={base + s} alt="" draggable={false} loading="lazy" style={{ display: 'block', width: 'min(62vw, 240px)', aspectRatio: '4 / 5', objectFit: 'cover', borderRadius: '16px', boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }} />
                  </button>
                ))}
              </div>
            )}
            {showLink && (
              <div style={{ marginTop: '20px', borderRadius: '16px', overflow: 'hidden', background: '#ffffff', border: '1.5px solid rgba(0,0,0,0.1)' }}>
                <img src={`/assets/og/${slug}.jpg`} alt="" draggable={false} style={{ display: 'block', width: '100%', aspectRatio: '1200 / 627', objectFit: 'cover' }} />
                <div style={{ padding: '12px 16px' }}><div style={{ fontSize: '14px', fontWeight: 800, color: '#111111' }}>{title}</div><div style={{ marginTop: '2px', fontSize: '12px', fontWeight: 600, color: '#6b7280' }}>thenoskshade.netlify.app</div></div>
              </div>
            )}
            {showVideo && (
              // playsInline keeps the preview inside the panel on phones instead of jumping to full screen.
              <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'center' }}><video key={base + d.video} src={base + d.video} controls muted autoPlay loop playsInline preload="metadata" style={{ width: 'min(70vw, 270px)', aspectRatio: '9 / 16', borderRadius: '18px', background: '#111', boxShadow: '0 12px 30px rgba(0,0,0,0.2)' }}></video></div>
            )}

            <ol style={{ margin: '18px 0 0', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <li style={{ display: 'flex', alignItems: 'center', gap: '12px' }}><span aria-hidden="true" style={{ flex: '0 0 auto', width: '30px', height: '30px', borderRadius: '50%', background: btnBg, color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 800 }}>1</span><button data-blogbtn="1" type="button" onClick={save} style={{ cursor: 'pointer', flex: 1, minHeight: '48px', borderRadius: '50px', border: 'none', background: btnBg, color: '#ffffff', fontSize: '14px', fontWeight: 800, padding: '0 18px' }}>{saveLabel}</button></li>
              <li style={{ display: 'flex', alignItems: 'center', gap: '12px' }}><span aria-hidden="true" style={{ flex: '0 0 auto', width: '30px', height: '30px', borderRadius: '50%', background: '#111111', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 800 }}>2</span><a href={appUrl} target="_blank" rel="noopener" style={{ flex: 1, minHeight: '48px', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50px', border: '1.5px solid rgba(0,0,0,0.14)', background: '#ffffff', color: '#111111', fontSize: '14px', fontWeight: 800, textDecoration: 'none', padding: '0 18px' }}>Open {app} ↗</a></li>
              <li style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}><span aria-hidden="true" style={{ flex: '0 0 auto', width: '30px', height: '30px', borderRadius: '50%', background: '#e5e7eb', color: '#111111', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 800 }}>3</span><p style={{ margin: '5px 0 0', fontSize: '14px', lineHeight: 1.55, fontWeight: 600, color: '#374151' }}>{step3}</p></li>
            </ol>
            {showMore && <button data-blogbtn="1" type="button" onClick={() => share(kind, fmt)} style={{ marginTop: '12px', cursor: 'pointer', border: 'none', background: 'none', padding: '4px 0', fontSize: '13px', fontWeight: 700, color: '#0369a1', textDecoration: 'underline' }}>{li ? 'Or share straight to the LinkedIn app (phone)' : 'More share options (WhatsApp, Instagram Reels…)'}</button>}

            {xx ? (
              <ol aria-label="The thread" style={{ margin: '18px 0 0', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {thread.map((p, i) => (
                  <li key={i} style={{ padding: '14px 16px', borderRadius: '16px', border: '1.5px solid rgba(0,0,0,0.1)', background: '#ffffff' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#374151' }}>Post {i + 1} of {thread.length}{perPost ? (i === 0 ? ' · start here' : ' · reply') : i === 0 ? ' · with the 4 images' : ''}</span>
                      <button data-blogbtn="1" type="button" onClick={() => copyX(i)} style={{ flex: '0 0 auto', cursor: 'pointer', height: '32px', padding: '0 14px', borderRadius: '50px', border: '1.5px solid rgba(0,0,0,0.12)', background: xCopied === i ? 'rgba(34,197,94,0.12)' : '#ffffff', fontSize: '12px', fontWeight: 800, color: xCopied === i ? '#15803d' : '#111111' }}>{xCopied === i ? '✓ Copied' : 'Copy'}</button>
                    </div>
                    <div style={{ marginTop: '8px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                      <p style={{ flex: 1, minWidth: 0, margin: 0, whiteSpace: 'pre-line', fontSize: '14px', lineHeight: 1.55, color: '#1f2937', overflowWrap: 'anywhere', textAlign: 'left' }}>{p}</p>
                      {perPost && d.x?.images[i] && (
                        <button data-blogbtn="1" type="button" aria-label={`Save or share the image for post ${i + 1}`} onClick={() => share('x', '', i)} style={{ flex: '0 0 auto', width: '84px', padding: 0, border: 'none', background: 'none', cursor: 'pointer', textAlign: 'center' }}>
                          <img src={base + d.x.images[i]} alt="" draggable={false} loading="lazy" style={{ display: 'block', width: '84px', aspectRatio: '4 / 5', objectFit: 'cover', borderRadius: '10px', boxShadow: '0 4px 12px rgba(0,0,0,0.12)' }} />
                          <span style={{ display: 'block', marginTop: '4px', fontSize: '11px', fontWeight: 800, color: '#374151' }}>Image {i + 1}</span>
                        </button>
                      )}
                    </div>
                    <div style={{ marginTop: '6px', fontSize: '11.5px', fontWeight: 700, color: xLen(p) > 280 ? '#b91c1c' : '#6b7280' }}>{xLen(p)} / 280{xLen(p) <= 280 ? ' · fits a free account' : ' · too long for a free account'}</div>
                  </li>
                ))}
              </ol>
            ) : (
            <div style={{ marginTop: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <label htmlFor="socCaption" style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#374151' }}>{li ? 'Post text' : 'Caption'}</label>
                <button data-blogbtn="1" type="button" onClick={() => { const done = () => setCapCopied(true); navigator.clipboard?.writeText(text(kind)).then(done, done); }} style={{ cursor: 'pointer', height: '32px', padding: '0 14px', borderRadius: '50px', border: '1.5px solid rgba(0,0,0,0.12)', background: '#ffffff', fontSize: '12px', fontWeight: 800, color: '#111111' }}>{capCopied ? '✓ Copied' : li ? 'Copy text' : 'Copy caption'}</button>
              </div>
              <textarea id="socCaption" readOnly value={text(kind)} rows={li ? 10 : 6} style={{ marginTop: '8px', width: '100%', boxSizing: 'border-box', padding: '14px 16px', borderRadius: '16px', border: '1.5px solid rgba(0,0,0,0.1)', background: '#ffffff', fontFamily: "'Plus Jakarta Sans', sans-serif", fontSize: '13px', lineHeight: 1.6, color: '#1f2937', resize: 'vertical' }}></textarea>
              {(() => { const n = text(kind).length; const max = li ? 3000 : ig ? 2200 : 0; return max ? <div style={{ marginTop: '6px', fontSize: '11.5px', fontWeight: 700, color: n > max ? '#b91c1c' : '#6b7280' }}>{n.toLocaleString()} / {max.toLocaleString()} characters{n > max ? ' · too long' : ` · fits ${app}`}</div> : null; })()}
            </div>
            )}
            {msg && <p role="status" style={{ margin: '12px 0 0', padding: '12px 14px', borderRadius: '12px', background: 'rgba(14,165,233,0.1)', fontSize: '13px', lineHeight: 1.55, fontWeight: 600, color: '#0c4a6e' }}>{msg}</p>}
          </div>
        </div>
      )}
    </>
  );
}
