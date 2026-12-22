import 'server-only';
import { ImageResponse } from 'next/og';
import { PDFDocument } from 'pdf-lib';
import { FONT_B64 } from './pitch-fonts';
import { clamp, imageSize, imageType, imageUrlFor, type PitchData } from './pitch';

// LEARN (Autopilot, one-pagers): the one-pager and the intro card are drawn on the server as PNG images
// with Next's ImageResponse (the same engine that draws link previews). It understands a small part of
// CSS: every box is a flexbox, and pictures must be JPEG or PNG. The PDF is that PNG placed on an A4 page.

const font = (b64: string) => { const b = Buffer.from(b64, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
const FONTS = [
  { name: 'Jakarta', data: font(FONT_B64.w500), weight: 500 as const, style: 'normal' as const },
  { name: 'Jakarta', data: font(FONT_B64.w700), weight: 700 as const, style: 'normal' as const },
  { name: 'Jakarta', data: font(FONT_B64.w800), weight: 800 as const, style: 'normal' as const },
];
const C = { bg: '#f1f1ef', ink: '#111111', muted: '#4b5563', soft: '#6b7280', line: '#e2e2de', accent: '#0ea5e9', deep: '#0c1d3d', card: '#ffffff' };

/** Reads one of your own case-study pictures and returns it ready to draw, or null if it isn't a usable photo. */
export async function loadImage(path: string, origin: string): Promise<{ src: string; w: number; h: number } | null> {
  const url = imageUrlFor(path, origin);
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8_000), redirect: 'error' });
    if (!res.ok) return null;
    const b = new Uint8Array(await res.arrayBuffer());
    if (b.byteLength > 5 * 1024 * 1024) return null;
    const t = imageType(b), size = imageSize(b);
    return t && size ? { src: `data:${t};base64,${Buffer.from(b).toString('base64')}`, ...size } : null;
  } catch { return null; }
}

/** Keeps the case studies whose picture loaded, with the picture inlined. */
export async function withImages<T extends { image: string }>(cases: T[], origin: string, n: number): Promise<T[]> {
  const loaded = await Promise.all(cases.map(async (c) => { const i = await loadImage(c.image, origin); return { ...c, image: i?.src || '', imgW: i?.w, imgH: i?.h }; }));
  return loaded.filter((c) => c.image).slice(0, n);
}

async function png(el: React.ReactElement, width: number, height: number): Promise<Uint8Array> {
  const res = new ImageResponse(el, { width, height, fonts: FONTS });
  return new Uint8Array(await res.arrayBuffer());
}

const firstName = (who: string) => who.split(/[ ,]/)[0] || 'Philip';

/** A case-study picture. Wide shots fill the frame; tall phone shots sit whole on a soft panel. */
function Photo({ c, w, h, r = 24 }: { c: { image: string; imgW?: number; imgH?: number }; w: number; h: number; r?: number }) {
  const tall = (c.imgH || 1) / (c.imgW || 1) > (h / w) * 1.6;
  return (
    <div style={{ display: 'flex', width: w, height: h, borderRadius: r, overflow: 'hidden', border: `1px solid ${C.line}`, background: '#e8e8e5', justifyContent: 'center', flexShrink: 0 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={c.image} width={w} height={h} style={{ width: w, height: h, objectFit: tall ? 'contain' : 'cover', objectPosition: tall ? 'center' : 'top' }} alt="" />
    </div>
  );
}

const S = { flexShrink: 0 } as const; // the renderer would otherwise squeeze boxes into each other

/** The intro card: 1080 x 1350, for a DM or a short email. */
export async function renderCard(d: PitchData): Promise<Uint8Array> {
  const c = d.cases[0];
  return png(
    <div style={{ width: 1080, height: 1350, display: 'flex', flexDirection: 'column', background: C.bg, padding: 64, fontFamily: 'Jakarta', color: C.ink }}>
      <div style={{ ...S, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', fontSize: 26, fontWeight: 800, letterSpacing: 4 }}>NOSKSHADE</div>
        <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, color: '#fff', background: C.accent, padding: '10px 22px', borderRadius: 999 }}>For {d.company}</div>
      </div>
      <div style={{ ...S, display: 'flex', marginTop: 40 }}>{c ? <Photo c={c} w={952} h={560} r={28} /> : null}</div>
      {c ? <div style={{ ...S, display: 'flex', flexWrap: 'wrap', marginTop: 18, fontSize: 24, lineHeight: 1.35, color: C.soft, fontWeight: 500, maxHeight: 68, overflow: 'hidden' }}>{c.title} · {c.kind}</div> : null}
      <div style={{ ...S, display: 'flex', marginTop: 34, fontSize: 58, fontWeight: 800, lineHeight: 1.1 }}>Hi {d.company}, I’m {firstName(d.who)}.</div>
      <div style={{ ...S, display: 'flex', marginTop: 18, fontSize: 31, lineHeight: 1.4, color: C.muted, fontWeight: 500, maxHeight: 175, overflow: 'hidden' }}>{clamp(d.intro, 170)}</div>
      {/* Chips hold the short name only (KOYNX, not its full title), and wrap to a second row if they must,
          so none runs past the card's edge. */}
      <div style={{ ...S, display: 'flex', flexWrap: 'wrap', marginTop: 'auto', gap: 12, width: 952 }}>
        {d.cases.map((x) => <div key={x.slug} style={{ display: 'flex', fontSize: 23, fontWeight: 700, padding: '10px 20px', borderRadius: 999, background: C.card, border: `1px solid ${C.line}`, whiteSpace: 'nowrap', maxWidth: 952 }}>{x.short}</div>)}
      </div>
      <div style={{ ...S, display: 'flex', marginTop: 24, justifyContent: 'space-between', alignItems: 'center', background: C.deep, color: '#fff', borderRadius: 24, padding: '26px 32px' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 28, fontWeight: 800 }}>{d.who}</div>
          <div style={{ display: 'flex', fontSize: 24, color: '#bae6fd', marginTop: 4 }}>{d.contact.site}</div>
        </div>
        <div style={{ display: 'flex', fontSize: 24, fontWeight: 700, color: C.deep, background: '#fff', padding: '12px 22px', borderRadius: 999 }}>See the work</div>
      </div>
    </div>,
    1080, 1350,
  );
}

function CaseCaption({ c, size = 26 }: { c: PitchData['cases'][number]; size?: number }) {
  return (
    <div style={{ ...S, display: 'flex', flexDirection: 'column', marginTop: 12 }}>
      <div style={{ display: 'flex', fontSize: size, fontWeight: 800, lineHeight: 1.25 }}>{c.title}</div>
      <div style={{ display: 'flex', fontSize: size - 4, color: C.soft, fontWeight: 500, marginTop: 4 }}>{c.kind}</div>
      <div style={{ display: 'flex', fontSize: size - 4, color: C.muted, fontWeight: 500, marginTop: 6, lineHeight: 1.35, maxHeight: (size - 4) * 1.35 * 2 + 2, overflow: 'hidden' }}>{c.description}</div>
    </div>
  );
}

const Label = ({ children }: { children: string }) => <div style={{ ...S, display: 'flex', fontSize: 18, fontWeight: 800, letterSpacing: 3, color: C.accent }}>{children}</div>;

/** The one-pager: an A4 page at 150 dpi (1240 x 1754). */
export async function renderOnePagerPng(d: PitchData): Promise<Uint8Array> {
  const [a, ...rest] = d.cases;
  return png(
    <div style={{ width: 1240, height: 1754, display: 'flex', flexDirection: 'column', background: C.bg, padding: '64px 72px', fontFamily: 'Jakarta', color: C.ink }}>
      <div style={{ ...S, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', fontSize: 24, fontWeight: 800, letterSpacing: 4 }}>NOSKSHADE</div>
        <div style={{ display: 'flex', fontSize: 20, color: C.soft, fontWeight: 500 }}>Prepared for {d.company} · {d.date}</div>
      </div>
      <div style={{ ...S, display: 'flex', marginTop: 44, fontSize: 56, fontWeight: 800, lineHeight: 1.1 }}>Product design for {d.company}</div>
      <div style={{ ...S, display: 'flex', marginTop: 16, fontSize: 26, lineHeight: 1.45, color: C.muted, fontWeight: 500, maxHeight: 115, overflow: 'hidden' }}>{d.intro}</div>

      <div style={{ ...S, display: 'flex', marginTop: 40 }}><Label>WORK CLOSEST TO YOURS</Label></div>
      {a ? <div style={{ ...S, display: 'flex', flexDirection: 'column', marginTop: 16 }}><Photo c={a} w={1096} h={350} /><CaseCaption c={a} /></div> : null}
      <div style={{ ...S, display: 'flex', gap: 32, marginTop: 26 }}>
        {rest.map((x) => <div key={x.slug} style={{ display: 'flex', flexDirection: 'column', width: 532 }}><Photo c={x} w={532} h={220} r={20} /><CaseCaption c={x} size={23} /></div>)}
      </div>

      <div style={{ ...S, display: 'flex', flexDirection: 'column', marginTop: 'auto', background: C.card, borderRadius: 24, padding: '26px 28px', border: `1px solid ${C.line}` }}>
        <Label>HOW WE’D WORK</Label>
        <div style={{ display: 'flex', gap: 20, marginTop: 14 }}>
          {d.steps.map((s, i) => (
            <div key={s.name} style={{ display: 'flex', flexDirection: 'column', width: 191 }}>
              <div style={{ display: 'flex', fontSize: 20, fontWeight: 800 }}>{i + 1}. {s.name}</div>
              <div style={{ display: 'flex', fontSize: 17, color: C.muted, fontWeight: 500, marginTop: 6, lineHeight: 1.35 }}>{s.desc}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ ...S, display: 'flex', marginTop: 24, justifyContent: 'space-between', alignItems: 'center', background: C.deep, color: '#fff', borderRadius: 24, padding: '24px 32px' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 24, fontWeight: 800 }}>{d.who}</div>
          <div style={{ display: 'flex', fontSize: 18, color: '#bae6fd', marginTop: 4, fontWeight: 500 }}>Write to me any time</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', fontSize: 20, color: '#bae6fd', fontWeight: 500 }}>
          <div style={{ display: 'flex' }}>{d.contact.site}</div>
          <div style={{ display: 'flex', marginTop: 2 }}>{[d.contact.email, d.contact.linkedin].filter(Boolean).join('  ·  ')}</div>
        </div>
      </div>
    </div>,
    1240, 1754,
  );
}

/** The same one-pager as an A4 PDF, for email. */
export async function pngToA4Pdf(png: Uint8Array, title: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title); doc.setAuthor('Philip Nosike'); doc.setCreator('Noskshade'); doc.setProducer('Noskshade');
  const img = await doc.embedPng(png);
  const page = doc.addPage([595.28, 841.89]);
  page.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
  return doc.save();
}
