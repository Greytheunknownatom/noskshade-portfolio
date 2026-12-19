'use client';
// LEARN (Autopilot feedback): the parts of the page that react while something is working.
// - Submit: any button shows a spinner and a "…ing" label, and can't be pressed twice.
// - RunPanel: the two big buttons, a step list while they work, then a message saying what happened.
// - SectionForm: one settings section with its own Save bar and "Saved" message.
import React, { useActionState, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFormStatus } from 'react-dom';
import type { RunResult } from './actions';
import u from './autopilot.module.css';

const Spinner = () => <span className={u.spin} aria-hidden="true" />;

export function Submit({ children, pending: pendingText, kind = 'primary', small, icon }: { children: React.ReactNode; pending?: string; kind?: 'primary' | 'ghost' | 'danger'; small?: boolean; icon?: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button className={`${u.b} ${u['b_' + kind]} ${small ? u.bs : ''}`} disabled={pending} aria-busy={pending}>
      {pending ? <Spinner /> : icon}{pending ? pendingText || 'Working…' : children}
    </button>
  );
}

type Act = (s: RunResult) => Promise<RunResult>;
const STEPS = {
  draft: ['Reading your published posts and case studies', 'Writing a draft for each platform', 'Spreading them across your posting days', 'Saving them for your OK'],
  scan: ['Searching seven remote job boards and your feeds', 'Keeping design roles open to Nigeria, matched to your skills', 'Checking new briefs from your Services page', 'Saving what’s new'],
};

function Steps({ list, running }: { list: string[]; running: boolean }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setAt((x) => Math.min(x + 1, list.length - 1)), 1400);
    return () => clearInterval(t);
  }, [running, list.length]);
  return (
    <ol className={u.steps} aria-live="polite">
      {list.map((s, i) => {
        const state = !running || i < at ? 'done' : i === at ? 'now' : 'next';
        return <li key={s} className={u['st_' + state]}><span className={u.stDot}>{state === 'done' ? '✓' : state === 'now' ? <Spinner /> : i + 1}</span>{s}</li>;
      })}
    </ol>
  );
}

function Run({ action, steps, label, busy, kind, icon, onState }: { action: Act; steps: string[]; label: string; busy: string; kind: 'primary' | 'ghost'; icon?: React.ReactNode; onState: (s: { running: boolean; steps: string[]; result: RunResult }) => void }) {
  const [result, run, pending] = useActionState(action, null);
  useEffect(() => { onState({ running: pending, steps, result }); }, [pending, result]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <form action={run} className={u.runForm}>
      <button className={`${u.b} ${u['b_' + kind]} ${u.bl}`} disabled={pending} aria-busy={pending}>{pending ? <Spinner /> : icon}{pending ? busy : label}</button>
    </form>
  );
}

export function RunPanel({ draft, scan, draftIcon, searchIcon }: { draft: Act; scan: Act; draftIcon: React.ReactNode; searchIcon: React.ReactNode }) {
  const [st, setSt] = useState<{ running: boolean; steps: string[]; result: RunResult; who: string } | null>(null);
  const [shown, setShown] = useState(true);
  const track = (who: string) => (s: { running: boolean; steps: string[]; result: RunResult }) => {
    if (s.running || s.result) setSt((cur) => (s.running || !cur || cur.who === who ? { ...s, who } : cur));
    if (s.running) setShown(true);
  };
  return (
    <div className={u.run}>
      <div className={u.runBtns}>
        <Run action={draft} steps={STEPS.draft} label="Draft posts now" busy="Drafting…" kind="primary" icon={draftIcon} onState={track('draft')} />
        <Run action={scan} steps={STEPS.scan} label="Find clients & jobs" busy="Searching…" kind="ghost" icon={searchIcon} onState={track('scan')} />
      </div>
      {st && shown && (st.running || st.result) && (
        <div className={u.runOut}>
          {st.running && <Steps list={st.steps} running />}
          {!st.running && st.result && (
            <div className={`${u.note} ${st.result.ok ? u.noteOk : u.noteErr}`} role="status">
              <span>{st.result.ok ? '✓' : '!'}</span><p>{st.result.message}</p>
              <button type="button" aria-label="Close" onClick={() => setShown(false)}>✕</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SectionForm({ action, section, children, saveLabel = 'Save changes' }: { action: (s: RunResult, f: FormData) => Promise<RunResult>; section: string; children: React.ReactNode; saveLabel?: string }) {
  const [result, save] = useActionState(action, null);
  const [changedAt, setChangedAt] = useState(0);
  const dirty = changedAt > (result?.ok ? result.at : 0); // a change made after the last successful save
  const [scrolling, setScrolling] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const onScroll = () => { setScrolling(true); clearTimeout(t); t = setTimeout(() => setScrolling(false), 500); };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); clearTimeout(t); };
  }, []);
  return (
    <form action={save} className={u.secForm} onChange={() => setChangedAt(Date.now())}>
      <input type="hidden" name="section" value={section} />
      {children}
      <div className={`${u.saveBar} ${dirty ? u.saveDirty : ''} ${scrolling ? u.saveFaded : ''}`}>
        <span className={u.saveMsg} role="status">
          {dirty ? 'You have changes that aren’t saved yet.' : result ? (result.ok ? '✓ Saved. Autopilot uses this from now on.' : result.message) : 'Changes apply after you save.'}
        </span>
        <Submit pending="Saving…">{saveLabel}</Submit>
      </div>
    </form>
  );
}

/** A button that runs a server action and shows what happened right under it (used for Approve & send). */
export function ResultForm({ action, id, label, pending, icon, wide, kind = 'primary' }: { action: (s: RunResult, f: FormData) => Promise<RunResult>; id?: string; label: string; pending: string; icon?: React.ReactNode; wide?: boolean; kind?: 'primary' | 'ghost' | 'danger' }) {
  const [result, run] = useActionState(action, null);
  return (
    <form action={run} className={`${u.resultForm} ${wide ? u.wide : ''}`}>
      {id && <input type="hidden" name="id" value={id} />}
      <Submit small kind={kind} pending={pending} icon={icon}>{label}</Submit>
      {result && <span className={result.ok ? u.resultOk : u.resultErr} role="status">{result.ok ? '✓ ' : ''}{result.message}</span>}
    </form>
  );
}

/** The roomy box on a job page where you paste questions the form asks that Autopilot didn't have. */
export function PasteForm({ action, id }: { action: (s: RunResult, f: FormData) => Promise<RunResult>; id: string }) {
  const [result, run] = useActionState(action, null);
  return (
    <form action={run} className={u.secForm} key={result?.ok ? result.at : 'paste'}>
      <input type="hidden" name="id" value={id} />
      <textarea className={u.input} name="questions" rows={7} maxLength={6000} placeholder={'What AI tools do you use in your work?\nWhy are you leaving your current role?'} aria-label="Questions from the form, one per line" />
      <div><Submit small pending="Answering…" icon={<span aria-hidden="true">✦</span>}>Answer these</Submit></div>
      {result && <span className={result.ok ? u.resultOk : u.resultErr} role="status">{result.ok ? '✓ ' : ''}{result.message}</span>}
    </form>
  );
}

/** Back to where you came from. Uses the browser's own Back (so the list keeps its place), or the list if you opened the page directly. */
export function BackButton({ fallback }: { fallback: string }) {
  const router = useRouter();
  return (
    <button type="button" className={`${u.b} ${u.b_ghost} ${u.bs} ${u.back}`} onClick={() => {
      const ref = typeof document !== 'undefined' ? document.referrer : '';
      if (ref.startsWith(`${location.origin}/admin/autopilot`) && window.history.length > 1) router.back();
      else router.push(fallback);
    }}>
      <span aria-hidden="true">←</span>Back
    </button>
  );
}
