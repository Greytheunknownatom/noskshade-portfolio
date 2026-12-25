'use server';
// LEARN (Autopilot): every button on the Autopilot page lands here. Same pattern as the rest of your admin:
// check you are signed in, do the work with YOUR token, then refresh the page.
import { revalidatePath } from 'next/cache';
import { requireSession } from '@/lib/admin/auth';
import { db, type Auth } from '@/lib/autopilot/db';
import * as engine from '@/lib/autopilot/engine';
import { PLATFORMS, DAYS, mergeSettings, readJobsForm, readLeadForm, type APSettings } from '@/lib/autopilot/defaults';
import { setPitchLink } from '@/lib/autopilot/pitch-server';
import { readStepForm } from '@/lib/autopilot/sequence';
import { imageOrigin } from '@/lib/autopilot/origin';

const PATH = '/admin/autopilot';
async function auth(): Promise<Auth> { return { token: (await requireSession()).token }; }
// Only accept ids that look like ids, short text, and whole numbers in range (never the raw request).
const id = (f: FormData) => { const v = String(f.get('id') || ''); if (!/^[\w-]{1,64}$/.test(v)) throw new Error('Bad id'); return v; };
const txt = (f: FormData, k: string, max: number) => String(f.get(k) || '').slice(0, max);
const int = (f: FormData, k: string, max: number) => Math.min(max, Math.max(0, Math.round(Number(f.get(k)) || 0)));
// 'layout' refreshes the list and every job and client page under it.
const done = () => revalidatePath(PATH, 'layout');
const log = (a: Auth, s: string) => db.log(a, s).catch(() => {});

export type RunResult = { ok: boolean; message: string; at: number } | null;
const plural = (n: number, w: string) => `${n} ${n === 1 ? w : w.endsWith('y') ? w.slice(0, -1) + 'ies' : w + 's'}`;
// The two big buttons report back what happened, so the page can show it.
export async function generateAction(_: RunResult): Promise<RunResult> {
  try {
    const a = await auth(); const r = await engine.generate(a, { note: 'you asked' }); done();
    return { ok: true, at: Date.now(), message: r.created ? `Done: ${plural(r.created, 'draft')} written. They're in Posts, waiting for your OK.` : r.reason || 'Nothing new to draft.' };
  } catch (e) { return { ok: false, at: Date.now(), message: `Couldn't draft posts: ${(e as Error).message.slice(0, 160)}` }; }
}
export async function generateForAction(f: FormData) { const a = await auth(); await engine.generate(a, { itemKey: String(f.get('key') || ''), note: 'you picked it' }); done(); }
export async function scanAction(_: RunResult): Promise<RunResult> {
  try {
    const a = await auth(); const r = await engine.scan(a); done();
    const found = r.jobs || r.leads || r.opps ? `Done: found ${plural(r.leads, 'client')}, ${plural(r.jobs, 'job')} and ${plural(r.opps, 'opportunity')}.` : 'Done: nothing new this time.';
    const hint = r.failed.length ? ` Couldn't read: ${r.failed.slice(0, 4).join(', ')}. It will try again next time.` : r.boards === 0 && r.sources === 0 ? ' The job boards were read recently; they are read again within a few hours.' : '';
    return { ok: true, at: Date.now(), message: found + hint };
  } catch (e) { return { ok: false, at: Date.now(), message: `Couldn't search: ${(e as Error).message.slice(0, 160)}` }; }
}

export async function approvePostAction(f: FormData) { const a = await auth(); await engine.approvePost(a, id(f)); await log(a, 'You approved a post'); done(); }
export async function rejectPostAction(f: FormData) { const a = await auth(); await engine.rejectPost(a, id(f)); done(); }
// Delete and Restore read only the post's id from the form; the time is stamped by the database.
export async function deletePostAction(f: FormData) { const a = await auth(); await engine.deletePost(a, id(f)); await log(a, 'You deleted a post (kept 30 days)'); done(); }
export async function restorePostAction(f: FormData) { const a = await auth(); await engine.restorePost(a, id(f)); await log(a, 'You restored a deleted post'); done(); }
export async function postedAction(f: FormData) { const a = await auth(); await engine.markPosted(a, id(f), /^https:\/\/\S{1,500}$/.test(String(f.get('url') || '')) ? String(f.get('url')) : ''); await log(a, 'You marked a post as posted'); done(); }
export async function editPostAction(f: FormData) { const a = await auth(); await engine.editPost(a, id(f), String(f.get('text') || '').trim().slice(0, 3000)); done(); }
export async function publishNowAction() { const a = await auth(); await engine.publishDue(a); done(); }

export async function leadAction(f: FormData) {
  const a = await auth(); const i = id(f); const op = String(f.get('op'));
  if (op === 'prepare') await engine.prepareLead(a, i);
  else if (op === 'approve') await db.update(a, 'ap_leads', i, { status: 'approved' });
  else if (op === 'skip') await db.update(a, 'ap_leads', i, { status: 'skipped' });
  else if (op === 'sent') await db.update(a, 'ap_leads', i, { status: 'sent' });
  else if (op === 'optout') { await engine.optOut(a, i); await log(a, 'You marked a lead as opted out'); }
  // Message and notes, or the pitch format ("auto" lets the rule pick; 0-2 is your own pick). Allow-listed fields only.
  else if (op === 'save' || op === 'format') await db.update(a, 'ap_leads', i, readLeadForm(op, f));
  // The pitch link is switched on the server with the server key, after your login has read the client.
  else if (op === 'pitch_on' || op === 'pitch_off') { await setPitchLink(a, i, op === 'pitch_on'); await log(a, op === 'pitch_on' ? 'You switched a pitch link on' : 'You switched a pitch link off'); }
  done();
}
export async function jobAction(f: FormData) {
  const a = await auth(); const i = id(f); const op = String(f.get('op'));
  if (op === 'prepare') await engine.prepareJob(a, i);
  else if (op === 'approve') await db.update(a, 'ap_jobs', i, { status: 'approved' });
  else if (op === 'skip') await db.update(a, 'ap_jobs', i, { status: 'skipped' });
  else if (op === 'applied') await db.update(a, 'ap_jobs', i, { status: 'applied' });
  else if (op === 'save') await db.update(a, 'ap_jobs', i, { cover: txt(f, 'cover', 4000), subject: txt(f, 'subject', 200) });
  else if (op === 'notes') await db.update(a, 'ap_jobs', i, { notes: txt(f, 'notes', 2000) });
  done();
}

// Approve on a job or lead with an email address: the server sends it from your Gmail and reports back.
// Only the id is read from the form; where it goes and what it says come from the saved row.
export async function sendJobAction(_: RunResult, f: FormData): Promise<RunResult> {
  try { const a = await auth(); await engine.sendJob(a, id(f)); done(); return { ok: true, at: Date.now(), message: 'Sent from your Gmail with your CV and portfolio link.' }; }
  catch (e) { done(); return { ok: false, at: Date.now(), message: (e as Error).message.slice(0, 200) }; }
}
// Outreach steps. Each op reads only the fields it needs; the step a client is on is moved by the server only.
export async function stepAction(f: FormData) {
  const a = await auth(); const i = id(f); const op = String(f.get('op'));
  if (op === 'prepare') await engine.prepareStep(a, i);
  else if (op === 'sent') await engine.markStepSent(a, i);
  else if (op === 'replied' || op === 'stop') await engine.stopSteps(a, i, op === 'replied' ? 'replied' : 'stopped');
  else if (op === 'draft') { const r = readStepForm(f); if (!r) throw new Error('Bad step'); await engine.saveStepDraft(a, i, r.n, r.draft); }
  else if (op === 'website') await engine.saveWebsite(a, i, txt(f, 'website', 200));
  done();
}
export async function sendStepAction(_: RunResult, f: FormData): Promise<RunResult> {
  try { const a = await auth(); await engine.sendStep(a, id(f), await imageOrigin()); done(); return { ok: true, at: Date.now(), message: 'Sent from your Gmail.' }; }
  catch (e) { done(); return { ok: false, at: Date.now(), message: (e as Error).message.slice(0, 200) }; }
}

export async function sendLeadAction(_: RunResult, f: FormData): Promise<RunResult> {
  try { const a = await auth(); await engine.sendLead(a, id(f), await imageOrigin()); done(); return { ok: true, at: Date.now(), message: 'Sent from your Gmail.' }; }
  catch (e) { done(); return { ok: false, at: Date.now(), message: (e as Error).message.slice(0, 200) }; }
}

// Questions you pasted from a form. Only the id and the text are read; the text is untrusted and length-limited.
export async function pasteQuestionsAction(_: RunResult, f: FormData): Promise<RunResult> {
  try {
    const a = await auth(); const r = await engine.answerPasted(a, id(f), txt(f, 'questions', 6000)); done();
    if (!r.added) return { ok: false, at: Date.now(), message: 'No new questions found. Paste one question per line.' };
    return { ok: true, at: Date.now(), message: `Added ${r.added} question${r.added === 1 ? '' : 's'}${r.answered !== r.added ? `; ${r.added - (r.answered || 0)} marked for you to answer` : ', all answered'}.` };
  } catch (e) { return { ok: false, at: Date.now(), message: (e as Error).message.slice(0, 200) }; }
}
export async function hideUnfitAction(_: RunResult): Promise<RunResult> {
  try { const a = await auth(); const n = await engine.hideUnfit(a); done(); return { ok: true, at: Date.now(), message: n ? `Hid ${n} job${n === 1 ? '' : 's'}. They're under Done, marked Skipped.` : 'Every open job already fits.' }; }
  catch (e) { return { ok: false, at: Date.now(), message: (e as Error).message.slice(0, 200) }; }
}

export async function addSourceAction(f: FormData) {
  const a = await auth();
  const url = String(f.get('url') || '').trim().slice(0, 500);
  if (!/^https:\/\//.test(url)) return; // public https feeds only
  await db.insertIfNew(a, 'ap_sources', 'url', { kind: f.get('kind') === 'leads' ? 'leads' : 'jobs', url, label: String(f.get('label') || '').trim().slice(0, 80), enabled: true });
  done();
}
export async function removeSourceAction(f: FormData) { const a = await auth(); await db.remove(a, 'ap_sources', id(f)); done(); }

// Settings are saved one section at a time: only the fields of that section change, the rest stay as they were.
export async function saveSettingsAction(_: RunResult, f: FormData): Promise<RunResult> {
  try {
    const a = await auth();
    const cur = await engine.getSettings(a);
    const sec = String(f.get('section') || '');
    const n: APSettings = { ...cur };
    if (sec === 'schedule') {
      n.tone = int(f, 'tone', 3); n.avoid = String(f.get('avoid') || '').slice(0, 300);
      n.perWeek = Math.min(7, Math.max(1, Number(f.get('perWeek')) || 3));
      n.days = Object.fromEntries(DAYS.map((d) => [d, f.get('day_' + d) === 'on']));
      n.postTime = /^\d{2}:\d{2}$/.test(String(f.get('postTime'))) ? String(f.get('postTime')) : cur.postTime;
      n.platforms = Object.fromEntries(PLATFORMS.map((p) => [p, f.get('plat_' + p) === 'on']));
    } else if (sec === 'permissions') {
      n.autonomy = { ...cur.autonomy, publish: int(f, 'a_publish', 3) }; // messages and applications are always sent by you
      n.pitchChan = int(f, 'pitchChan', 2);
    } else if (sec === 'jobs') {
      Object.assign(n, readJobsForm(f));
    } else if (sec === 'privacy') {
      n.privacy = Object.fromEntries([...f.entries()].filter(([k]) => k.startsWith('priv_')).map(([k, v]) => [k.slice(5, 200), (['share', 'blur', 'never'].includes(String(v)) ? v : 'share') as 'share']));
    } else return { ok: false, at: Date.now(), message: 'Unknown section.' };
    await engine.saveSettings(a, mergeSettings(n));
    await log(a, 'Settings saved');
    done();
    return { ok: true, at: Date.now(), message: 'Saved.' };
  } catch (e) { return { ok: false, at: Date.now(), message: `Couldn't save: ${(e as Error).message.slice(0, 160)}` }; }
}
