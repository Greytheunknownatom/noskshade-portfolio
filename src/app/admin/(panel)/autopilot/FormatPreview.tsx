'use client';
// LEARN (What they get): you pick the format first, and the preview and download buttons below follow your
// pick straight away, before you save it. "Use this format" stores it for this client; until then the
// client keeps the format shown as saved. Pitch page is a web page, so it previews the same content as
// the one-pager and is sent as a link (the link box sits under this).
import { useState } from 'react';
import { leadAction } from './actions';
import { Submit } from './ui';
import Icon from '../Icon';
import u from './autopilot.module.css';

const NAMES = ['One-pager', 'Pitch page', 'Intro card'] as const;
type Fmt = 0 | 1 | 2;

export default function FormatPreview({ id, saved, chosen, autoFmt, base, pitchUrl }: {
  id: string; saved: Fmt; chosen: boolean; autoFmt: Fmt; base: string; pitchUrl: string;
}) {
  const [pick, setPick] = useState<'auto' | Fmt>(chosen ? saved : 'auto');
  const fmt: Fmt = pick === 'auto' ? autoFmt : pick;
  const changed = pick !== (chosen ? saved : 'auto');
  const file = fmt === 2 ? 'card' : 'onepager';
  const src = `${base}?kind=${file}`;

  return (
    <>
      <form action={leadAction} className={u.fmtBar}>
        <input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="format" />
        <fieldset className={u.q} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
          <legend style={{ padding: 0 }}><b>Format</b></legend>
          <div className={u.chips} role="radiogroup" aria-label="Format">
            <label className={u.chip}><input type="radio" name="fmt" value="auto" checked={pick === 'auto'} onChange={() => setPick('auto')} />Auto ({NAMES[autoFmt]})</label>
            {NAMES.map((n, i) => (
              <label key={n} className={u.chip}><input type="radio" name="fmt" value={i} checked={pick === i} onChange={() => setPick(i as Fmt)} />{n}</label>
            ))}
          </div>
          <small>Auto picks by who they are: a brief gets the one-pager, a founder who just raised gets the card.</small>
        </fieldset>
        <div className={u.fmtSave}>
          <Submit small kind={changed ? 'primary' : 'ghost'} pending="Saving…">Use this format</Submit>
          <small aria-live="polite">{changed ? 'Previewing. Press Use this format to keep it.' : 'Saved for this client.'}</small>
        </div>
      </form>

      <a className={u.pitchPreview} href={src} target="_blank" rel="noopener">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={src} src={src} alt={`Preview of the ${NAMES[fmt].toLowerCase()}`} loading="lazy" decoding="async"
          width={file === 'card' ? 1080 : 1240} height={file === 'card' ? 1350 : 1754} />
      </a>

      {fmt === 2 && (
        <div className={u.pairs}>
          <a className={`${u.b} ${u.b_primary} ${u.bs}`} href={`${base}?kind=card&dl=1`}><Icon name="download" size={14} />Download card (PNG)</a>
        </div>
      )}
      {fmt === 0 && (
        <div className={u.pairs}>
          <a className={`${u.b} ${u.b_primary} ${u.bs}`} href={`${base}?kind=onepager&format=pdf&dl=1`}><Icon name="download" size={14} />One-pager (PDF)</a>
          <a className={`${u.b} ${u.b_ghost} ${u.bs}`} href={`${base}?kind=onepager&format=png&dl=1`}><Icon name="file" size={14} />As an image</a>
        </div>
      )}
      {fmt === 1 && (
        <div className={u.pitchPage}>
          <p>The pitch page is a private web page with this same content. You send its link, so there is nothing to download.</p>
          {pitchUrl
            ? <div className={u.pairs}><a className={`${u.b} ${u.b_primary} ${u.bs}`} href={pitchUrl} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />Open the pitch page</a></div>
            : <p>Make the link in “Pitch page link” below.</p>}
        </div>
      )}
    </>
  );
}
