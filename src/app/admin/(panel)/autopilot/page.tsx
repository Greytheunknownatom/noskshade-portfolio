import Link from 'next/link';
import { requireSessionForPage } from '@/lib/admin/page';
import { autopilotReady, db, type Row } from '@/lib/autopilot/db';
import { getSettings, sendingReady } from '@/lib/autopilot/engine';
import { cleanAnswers } from '@/lib/autopilot/apply';
import { loadItems } from '@/lib/autopilot/content';
import { aiProvider } from '@/lib/autopilot/ai';
import { canPublish } from '@/lib/autopilot/platforms';
import { PLATFORMS, TONES, LEVELS, FORMATS, CHANNELS, DAYS, LIMITS, type APSettings } from '@/lib/autopilot/defaults';
import { ROLE_GROUPS, LEVEL_IDS, LEVEL_LABEL, BOARDS } from '@/lib/autopilot/jobsearch';
import * as A from './actions';
import { Submit, RunPanel, SectionForm, ResultForm } from './ui';
import CopyButton from '../enquiries/CopyButton';
import Icon from '../Icon';
import u from './autopilot.module.css';

// LEARN (Autopilot page): one screen, four tabs. Everything a button does is in actions.ts;
// the spinners, step list and "Saved" messages are the small client parts in ui.tsx.

const when = (d?: string) => (d ? new Date(d).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' }) : '');
const STATUS: Record<string, [string, string]> = {
  pending: ['Needs your OK', '#c2410c'], scheduled: ['Scheduled', '#0369a1'], prepared: ['Ready for you to post', '#6d28d9'], published: ['Posted', '#15803d'],
  rejected: ['Rejected', '#64748b'], failed: ['Didn’t post', '#b91c1c'], new: ['New', '#c2410c'], approved: ['Approved', '#0369a1'], skipped: ['Skipped', '#64748b'], sent: ['Sent', '#15803d'], applied: ['Applied', '#15803d'],
};
const Pill = ({ v }: { v: string }) => { const [t, c] = STATUS[v] || [v, '#64748b']; return <span className={u.pill} style={{ background: c + '1a', color: c }}>{t}</span>; };
const PLAT: Record<string, { c: string; t: string }> = {
  LinkedIn: { c: '#0a66c2', t: 'in' }, Instagram: { c: 'linear-gradient(135deg,#f58529,#dd2a7b 55%,#8134af)', t: 'IG' }, X: { c: '#111111', t: 'X' },
  TikTok: { c: 'linear-gradient(135deg,#111 60%,#fe2c55)', t: 'TT' }, Behance: { c: '#1769ff', t: 'Bē' }, Dribbble: { c: '#ea4c89', t: 'Dr' },
};
const Plat = ({ p }: { p: string }) => <span className={u.plat} style={{ background: PLAT[p]?.c || '#64748b' }}>{PLAT[p]?.t || p.slice(0, 2)}</span>;
const Hidden = ({ id, op }: { id: string; op?: string }) => <><input type="hidden" name="id" value={id} />{op && <input type="hidden" name="op" value={op} />}</>;
const TONE_HINT = ['Friendly and personal', 'Short and to the point', 'Light, a bit of fun', 'Polished and professional'];
const LEVEL_HINT = ['Autopilot writes nothing.', 'Writes drafts. After you approve, you copy and post them yourself.', 'Writes drafts. After you approve, it posts at the planned time where it’s connected (others you copy).', 'Writes and schedules without asking, and posts where it’s connected.'];
const SECTIONS = [['schedule', 'Schedule', 'calendar'], ['permissions', 'What it may do', 'shield'], ['jobs', 'Jobs', 'briefcase'], ['privacy', 'What it may share', 'lock'], ['sources', 'Where it looks', 'rss'], ['connections', 'Connections', 'plug']] as const;

export default async function Autopilot({ searchParams }: { searchParams: Promise<{ tab?: string; sec?: string }> }) {
  const session = await requireSessionForPage();
  const sp = await searchParams;
  const tab = ['posts', 'leads', 'jobs', 'settings'].includes(sp.tab || '') ? sp.tab! : 'posts';
  if (!autopilotReady) return <div className={u.empty}><b>Autopilot needs your Supabase connection</b><p>Add the Supabase settings to your host (see AUTOPILOT.md), then deploy again.</p></div>;
  const a = { token: session.token };
  let posts: Row[] = [], leads: Row[] = [], jobs: Row[] = [], sources: Row[] = [], activity: Row[] = [], st: APSettings;
  try {
    // Everything the page needs, fetched at the same time.
    [posts, leads, jobs, sources, activity, st] = await Promise.all([
      db.list(a, 'ap_posts', {}, { order: 'scheduled_for.asc', limit: 80 }), db.list(a, 'ap_leads', {}, { order: 'created_at.desc', limit: 60 }),
      db.list(a, 'ap_jobs', {}, { order: 'match.desc', limit: 60 }), db.list(a, 'ap_sources', {}), db.list(a, 'ap_activity', {}, { order: 'at.desc', limit: 6 }),
      getSettings(a),
    ]);
  } catch (e) {
    return <div className={u.empty}><b>One step left</b><p>The Autopilot tables aren’t in your database yet. In Supabase open SQL Editor, paste supabase/update-4-autopilot.sql and press Run. ({String((e as Error).message || e).slice(0, 120)})</p></div>;
  }

  const pending = posts.filter((p) => p.status === 'pending');
  const queued = posts.filter((p) => ['scheduled', 'prepared', 'failed'].includes(p.status));
  const done = posts.filter((p) => p.status === 'published').slice(-6).reverse();
  const newLeads = leads.filter((l) => l.status === 'new').length, newJobs = jobs.filter((j) => j.status === 'new').length;
  const open = (x: Row) => ['new', 'approved'].includes(x.status) && x.send_state !== 'sent';
  const jobsEmail = jobs.filter((j) => open(j) && j.apply_method === 'email'), jobsYours = jobs.filter((j) => open(j) && j.apply_method !== 'email'), jobsDone = jobs.filter((j) => !open(j));
  const leadsEmail = leads.filter((l) => open(l) && l.contact_method === 'email'), leadsYours = leads.filter((l) => open(l) && l.contact_method !== 'email'), leadsDone = leads.filter((l) => !open(l));
  const link = (t: string) => `/admin/autopilot?tab=${t}`;
  const TABS: [string, string, string, number][] = [['posts', 'Posts', 'pen', pending.length], ['leads', 'Clients', 'users', newLeads], ['jobs', 'Jobs', 'briefcase', newJobs], ['settings', 'Settings', 'shield', 0]];

  return (
    <>
      <section className={u.hero}>
        <div>
          <h1>Autopilot</h1>
          <p>Turns your journal posts and case studies into social posts, and finds clients and jobs that match your skills. You stay in charge: drafts wait for your OK.</p>
          <span className={u.safe}><Icon name="shield" size={14} />Posting: {LEVELS[st.autonomy.publish]} · emails go only when you press Approve</span>
        </div>
        <RunPanel draft={A.generateAction} scan={A.scanAction} draftIcon={<Icon name="pen" size={17} />} searchIcon={<Icon name="search" size={17} />} />
      </section>

      <div className={u.stats}>
        <Link href={link('posts')} className={u.stat}><span className={`${u.statIco} ${u.g1}`}><Icon name="pen" size={19} /></span><span><b>{pending.length}</b><small>Posts waiting for your OK</small></span></Link>
        <Link href={link('posts')} className={u.stat}><span className={`${u.statIco} ${u.g2}`}><Icon name="calendar" size={19} /></span><span><b>{queued.length}</b><small>Scheduled or ready</small></span></Link>
        <Link href={link('leads')} className={u.stat}><span className={`${u.statIco} ${u.g3}`}><Icon name="users" size={19} /></span><span><b>{newLeads}</b><small>New clients to look at</small></span></Link>
        <Link href={link('jobs')} className={u.stat}><span className={`${u.statIco} ${u.g4}`}><Icon name="briefcase" size={19} /></span><span><b>{newJobs}</b><small>New matching jobs</small></span></Link>
      </div>

      <nav className={u.tabs} aria-label="Autopilot sections">
        {TABS.map(([k, l, ic, n]) => <Link key={k} href={link(k)} className={`${u.tab} ${tab === k ? u.tabOn : ''}`} aria-current={tab === k ? 'page' : undefined}><Icon name={ic} size={16} />{l}{n > 0 && <span className={u.count}>{n}</span>}</Link>)}
      </nav>

      {tab === 'posts' && (
        <>
          {posts.filter((p) => p.status !== 'rejected').length === 0 && <div className={u.empty}><b>No posts yet</b><p>Press “Draft posts now”. Autopilot writes a post for each platform you picked in Settings, from your published journal posts and case studies, and plans them across your posting days.</p></div>}
          {pending.length > 0 && <PostGroup title="Waiting for your OK" note="Approve to keep, edit the text, or reject." list={pending} />}
          {queued.length > 0 && <PostGroup title="Scheduled and ready" note="Ready ones are for you to copy and post." list={queued} />}
          {done.length > 0 && <PostGroup title="Recently posted" note="" list={done} />}
          {activity.length > 0 && <div className={u.activity}><b>Recent activity</b>{activity.map((x) => <div key={x.id}>{when(x.at)} · {x.text}</div>)}</div>}
        </>
      )}

      {tab === 'leads' && (leads.length === 0
        ? <div className={u.empty}><b>No clients yet</b><p>Briefs from your Services page show up here when you press “Find clients & jobs”. Add a clients feed in Settings → Where it looks to find more.</p></div>
        : <>
          {leadsYours.length > 0 && <div className={u.now}>{leadsYours.length === 1 ? '1 client has' : `${leadsYours.length} clients have`} no email address, so you reach out yourself. The message is ready to copy.</div>}
          <LeadGroup title="Send by email" note="Approve sends it from your Gmail with your portfolio link and closest case study." list={leadsEmail} st={st} />
          <LeadGroup title="Reach out yourself" note="Open their page, paste the message, then press I sent it." list={leadsYours} st={st} />
          <LeadGroup title="Done" note="" list={leadsDone} st={st} />
        </>)}

      {tab === 'jobs' && (jobs.length === 0
        ? <div className={u.empty}><b>No jobs yet</b><p>Press “Find clients & jobs”. Autopilot searches seven remote job boards for design roles open to Nigeria. Choose roles and boards in Settings → Jobs.</p></div>
        : <>
          {jobsYours.length > 0 && <div className={u.now}>{jobsYours.length === 1 ? '1 job needs' : `${jobsYours.length} jobs need`} you to apply on the company’s site. Press “Write cover letter & answers”, then copy them into the form.</div>}
          <JobGroup title="Send by email" note="Approve sends your cover letter, CV and portfolio link from your Gmail." list={jobsEmail} />
          <JobGroup title="Apply yourself" note="Open the application, paste the answers, upload your CV, then press I applied." list={jobsYours} />
          <JobGroup title="Done" note="" list={jobsDone} />
        </>)}

      {tab === 'settings' && <Settings st={st} sources={sources} a={a} sec={SECTIONS.some(([k]) => k === sp.sec) ? sp.sec! : 'schedule'} />}
    </>
  );
}

function PostGroup({ title, note, list }: { title: string; note: string; list: Row[] }) {
  return (
    <>
      <div className={u.group}><h2>{title}</h2><span>{list.length}{note ? ` · ${note}` : ''}</span></div>
      <div className={u.list}>{list.map((p) => <PostCard key={p.id} p={p} />)}</div>
    </>
  );
}

function PostCard({ p }: { p: Row }) {
  const over = p.text.length > (LIMITS[p.platform] || 9999);
  const open = ['pending', 'scheduled', 'prepared'].includes(p.status);
  return (
    <article className={u.item}>
      <div className={u.itemTop}><Plat p={p.platform} /><div className={u.itemTitle}><b>{p.platform}</b><small>{when(p.scheduled_for)}</small></div><Pill v={p.status} /></div>
      <div className={u.textBox}><p className={u.text}>{p.text}</p></div>
      <div className={u.media}>
        {p.art_url && /\.(png|jpe?g|webp)/i.test(p.art_url) && <img src={p.art_url} alt="" loading="lazy" />}
        <p className={u.why}>{p.why}{over && <span className={u.warn}> Too long for {p.platform}: shorten it before posting.</span>}{p.error && <span className={u.warn}> {p.error}</span>}</p>
      </div>
      <div className={u.actions}>
        {p.status === 'pending' && <form action={A.approvePostAction}><Hidden id={p.id} /><Submit small pending="Approving…" icon={<Icon name="check" size={15} />}>Approve</Submit></form>}
        {['prepared', 'failed'].includes(p.status) && <><CopyButton text={p.text} label="Copy text" /><form action={A.postedAction}><Hidden id={p.id} /><Submit small kind="ghost" pending="Saving…">I posted it</Submit></form></>}
        {p.status === 'failed' && <form action={A.approvePostAction}><Hidden id={p.id} /><Submit small kind="ghost" pending="Retrying…">Try again</Submit></form>}
        {open && <form action={A.rejectPostAction}><Hidden id={p.id} /><Submit small kind="danger" pending="Rejecting…">Reject</Submit></form>}
        {p.external_url && <a className={`${u.b} ${u.b_ghost} ${u.bs}`} href={p.external_url} target="_blank" rel="noopener"><Icon name="external" size={14} />Open</a>}
      </div>
      {open && (
        <details className={u.more}><summary>Edit the text</summary>
          <form action={A.editPostAction} className={u.secForm}><Hidden id={p.id} /><textarea className={u.input} name="text" defaultValue={p.text} rows={7} /><div><Submit small pending="Saving…">Save text</Submit></div></form>
        </details>
      )}
    </article>
  );
}

function LeadGroup({ title, note, list, st }: { title: string; note: string; list: Row[]; st: APSettings }) {
  if (!list.length) return null;
  return (<><div className={u.group}><h2>{title}</h2><span>{list.length}{note ? ` · ${note}` : ''}</span></div><div className={u.list}>{list.map((l) => <LeadCard key={l.id} l={l} st={st} />)}</div></>);
}
function JobGroup({ title, note, list }: { title: string; note: string; list: Row[] }) {
  if (!list.length) return null;
  return (<><div className={u.group}><h2>{title}</h2><span>{list.length}{note ? ` · ${note}` : ''}</span></div><div className={u.list}>{list.map((j) => <JobCard key={j.id} j={j} />)}</div></>);
}
const httpsOnly = (v: unknown) => (typeof v === 'string' && /^https:\/\//.test(v) ? v : '');
const SetupNote = () => (sendingReady() ? null : <p className={u.why}>Email sending isn’t set up yet, so Approve will tell you what’s missing (Settings → Connections).</p>);

function LeadCard({ l, st }: { l: Row; st: APSettings }) {
  const fmt = l.fmt ?? st.pitchFmt, chan = l.chan ?? st.pitchChan;
  const byEmail = l.contact_method === 'email', isOpen = ['new', 'approved'].includes(l.status) && l.send_state !== 'sent';
  const link = httpsOnly(l.contact_url) || httpsOnly(l.source_url);
  return (
    <article className={u.item}>
      <div className={u.itemTop}><span className={`${u.plat} ${u.g3}`}><Icon name="users" size={17} /></span><div className={u.itemTitle}><b>{l.name}</b><small>{l.kind} · from {l.source}</small></div><Pill v={l.status} /></div>
      <div><small style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>Fit {l.fit}%</small><div className={u.meter}><i style={{ width: `${Math.min(100, l.fit)}%` }} /></div></div>
      {l.signal && <p className={u.why}>{l.signal}</p>}
      {l.why && <p className={u.why}><b>Why them:</b> {l.why}<br /><b>How to approach:</b> {l.approach}</p>}
      {l.msg && <div className={u.textBox}><p className={u.text}>{l.msg}</p></div>}
      {byEmail && <p className={u.sendTo}>{l.send_state === 'sent' ? `Sent to ${l.contact} · ${when(l.sent_at)}` : `Sends to ${l.contact}${l.case_study_slug ? ` · with your ${String(l.case_study_slug).replace(/-/g, ' ')} case study` : ''}`}</p>}
      {l.send_state === 'failed' && l.send_error && <p className={u.sendErr}>Not sent: {l.send_error}</p>}
      {byEmail && isOpen && l.msg && <SetupNote />}
      <div className={u.actions}>
        {isOpen && <form action={A.leadAction}><Hidden id={l.id} op="prepare" /><Submit small kind={l.msg ? 'ghost' : 'primary'} pending="Writing…" icon={<Icon name="pen" size={14} />}>{l.msg ? 'Rewrite message' : 'Write a message'}</Submit></form>}
        {l.msg && <CopyButton text={l.msg} label="Copy message" />}
        {byEmail && isOpen && l.msg && <ResultForm action={A.sendLeadAction} id={l.id} label={`Approve & send to ${l.contact}`} pending="Sending…" icon={<Icon name="check" size={15} />} />}
        {!byEmail && isOpen && l.msg && <form action={A.leadAction}><Hidden id={l.id} op="sent" /><Submit small pending="Saving…">I sent it</Submit></form>}
        {isOpen && <form action={A.leadAction}><Hidden id={l.id} op="skip" /><Submit small kind="danger" pending="Skipping…">Skip</Submit></form>}
        {byEmail && l.status !== 'skipped' && <form action={A.leadAction}><Hidden id={l.id} op="optout" /><Submit small kind="ghost" pending="Saving…">Mark opted out</Submit></form>}
        {link && <a className={`${u.b} ${u.b_ghost} ${u.bs}`} href={link} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />{byEmail ? 'Source' : 'Open'}</a>}
      </div>
      {l.msg && isOpen && (
        <details className={u.more}><summary>Edit message{byEmail ? '' : ' and how to send it'}</summary>
          <form action={A.leadAction} className={u.secForm}>
            <Hidden id={l.id} op="save" />
            <textarea className={u.input} name="msg" defaultValue={l.msg} rows={6} />
            {!byEmail && <>
              <div className={u.q}><b>Pitch format</b><div className={u.chips}>{FORMATS.map((f, i) => <label key={f.name} className={u.chip}><input type="radio" name="fmt" value={i} defaultChecked={fmt === i} />{f.short}</label>)}</div></div>
              <div className={u.q}><b>How to reach them</b><div className={u.chips}>{CHANNELS.map((c, i) => <label key={c.name} className={u.chip}><input type="radio" name="chan" value={i} defaultChecked={chan === i} />{c.short}</label>)}</div><small>{CHANNELS[chan]?.note}</small></div>
            </>}
            <input className={u.input} name="notes" defaultValue={l.notes || ''} placeholder="Your notes (only you see these)" />
            <div><Submit small pending="Saving…">Save</Submit></div>
          </form>
        </details>
      )}
    </article>
  );
}

function JobCard({ j }: { j: Row }) {
  const byEmail = j.apply_method === 'email', isOpen = ['new', 'approved'].includes(j.status) && j.send_state !== 'sent';
  const applyAt = httpsOnly(j.apply_url) || httpsOnly(j.source_url);
  const answers = cleanAnswers(j.form_answers);
  return (
    <article className={u.item}>
      <div className={u.itemTop}><span className={`${u.plat} ${u.g4}`}><Icon name="briefcase" size={17} /></span><div className={u.itemTitle}><b>{j.title}</b><small>{j.company || 'Company not listed'} · {j.source}</small></div><Pill v={j.status} /></div>
      <div><small style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>Matches your skills {j.match}%</small><div className={u.meter}><i style={{ width: `${Math.min(100, j.match)}%` }} /></div></div>
      {String(j.description || '').startsWith('Open to:') && <p className={u.why} style={{ fontWeight: 700, color: '#0f172a' }}>{String(j.description).split('\n')[0]}</p>}
      {j.cover ? <div className={u.textBox}><p className={u.text}>{j.cover}</p></div> : <p className={u.why}>{String(j.description || '').replace(/^Open to:[^\n]*\n+/, '').slice(0, 220)}</p>}
      {byEmail && <p className={u.sendTo}>{j.send_state === 'sent' ? `Sent to ${j.apply_email} with your CV · ${when(j.sent_at)}` : `Sends to ${j.apply_email} with your CV and portfolio link`}</p>}
      {j.send_state === 'failed' && j.send_error && <p className={u.sendErr}>Not sent: {j.send_error}</p>}
      {byEmail && isOpen && j.cover && <SetupNote />}
      <div className={u.actions}>
        {isOpen && <form action={A.jobAction}><Hidden id={j.id} op="prepare" /><Submit small kind={j.cover ? 'ghost' : 'primary'} pending="Writing…" icon={<Icon name="pen" size={14} />}>{j.cover ? 'Rewrite' : byEmail ? 'Write cover letter' : 'Write cover letter & answers'}</Submit></form>}
        {j.cover && <CopyButton text={j.cover} label="Copy letter" />}
        {byEmail && isOpen && j.cover && <ResultForm action={A.sendJobAction} id={j.id} label={`Approve & send to ${j.apply_email}`} pending="Sending…" icon={<Icon name="check" size={15} />} />}
        {!byEmail && isOpen && applyAt && <a className={`${u.b} ${u.b_primary} ${u.bs}`} href={applyAt} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />Open application</a>}
        {!byEmail && isOpen && <a className={`${u.b} ${u.b_ghost} ${u.bs}`} href="/admin/autopilot/cv" download><Icon name="download" size={14} />Download CV</a>}
        {!byEmail && isOpen && <form action={A.jobAction}><Hidden id={j.id} op="applied" /><Submit small kind="ghost" pending="Saving…">I applied</Submit></form>}
        {isOpen && <form action={A.jobAction}><Hidden id={j.id} op="skip" /><Submit small kind="danger" pending="Skipping…">Skip</Submit></form>}
        {(byEmail || !isOpen) && j.source_url && <a className={`${u.b} ${u.b_ghost} ${u.bs}`} href={j.source_url} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />Open listing</a>}
      </div>
      {!byEmail && answers.length > 0 && isOpen && (
        <details className={u.more} open><summary>Answers for the form ({answers.filter((x) => !x.yours).length} ready to copy)</summary>
          <ul className={u.answers}>
            {answers.map((x) => <li key={x.q}><b>{x.q}</b>{x.yours ? <span className={u.yours}>Answer this one yourself</span> : <><p>{x.a}</p><CopyButton text={x.a} label="Copy" /></>}</li>)}
          </ul>
        </details>
      )}
      {j.cover && isOpen && (
        <details className={u.more}><summary>Edit subject and cover letter</summary>
          <form action={A.jobAction} className={u.secForm}><Hidden id={j.id} op="save" /><input className={u.input} style={{ maxWidth: 'none' }} name="subject" defaultValue={j.subject} /><textarea className={u.input} name="cover" defaultValue={j.cover} rows={8} /><div><Submit small pending="Saving…">Save</Submit></div></form>
        </details>
      )}
    </article>
  );
}

async function Settings({ st, sources, a, sec }: { st: APSettings; sources: Row[]; a: { token: string }; sec: string }) {
  const days = DAYS.filter((d) => st.days[d]);
  const plats = PLATFORMS.filter((p) => st.platforms[p]);
  return (
    <div className={u.setWrap}>
      <nav className={u.subnav} aria-label="Settings sections">
        {SECTIONS.map(([k, l, ic]) => <Link key={k} href={`/admin/autopilot?tab=settings&sec=${k}`} className={`${u.sub} ${sec === k ? u.subOn : ''}`} aria-current={sec === k ? 'page' : undefined}><Icon name={ic} size={16} />{l}</Link>)}
      </nav>
      <div className={u.panel}>
        {sec === 'schedule' && (<>
          <Head icon="calendar" title="Schedule" text="When Autopilot plans your posts, how many, where, and in what voice." />
          <SectionForm action={A.saveSettingsAction} section="schedule">
            <div className={u.now}>Right now: {st.perWeek} post{st.perWeek === 1 ? '' : 's'} a week on {days.join(', ') || 'no days'} at {st.postTime} (Abuja time), for {plats.length ? plats.join(', ') : 'no platforms'}.</div>
            <div className={u.q}><b>Posts per week</b><small>How many of your journal posts and case studies to turn into posts each week.</small>
              <div className={u.chips}>{[1, 2, 3, 4, 5, 6, 7].map((n) => <label key={n} className={`${u.chip} ${u.num}`}><input type="radio" name="perWeek" value={n} defaultChecked={st.perWeek === n} />{n}</label>)}</div></div>
            <div className={u.q}><b>Which days</b>
              <div className={u.chips}>{DAYS.map((d) => <label key={d} className={u.chip}><input type="checkbox" name={'day_' + d} defaultChecked={st.days[d]} />{d}</label>)}</div></div>
            <div className={u.two}>
              <label className={u.q}><b>Time (Abuja)</b><input className={u.input} type="time" name="postTime" defaultValue={st.postTime} /></label>
              <label className={u.q}><b>Words never to use</b><input className={u.input} name="avoid" defaultValue={st.avoid} placeholder="e.g. game-changer, unlock" /></label>
            </div>
            <div className={u.q}><b>Platforms</b><small>LinkedIn, X and Instagram can post for you once connected. The rest are written for you to copy.</small>
              <div className={u.chips}>{PLATFORMS.map((p) => <label key={p} className={`${u.chip} ${u.pchip}`}><input type="checkbox" name={'plat_' + p} defaultChecked={st.platforms[p]} /><i style={{ background: PLAT[p].c }} />{p}</label>)}</div></div>
            <div className={u.q}><b>Voice</b>
              <div className={u.opts}>{TONES.map((t, i) => <label key={t} className={u.opt}><input type="radio" name="tone" value={i} defaultChecked={st.tone === i} /><b>{t}</b><span>{TONE_HINT[i]}</span></label>)}</div></div>
          </SectionForm>
        </>)}

        {sec === 'permissions' && (<>
          <Head icon="shield" title="What Autopilot may do" text="How far it goes on its own. Messages to clients and job applications are never sent for you: you always copy and send them." />
          <SectionForm action={A.saveSettingsAction} section="permissions">
            <div className={u.q}><b>Posting</b>
              <div className={u.opts}>{LEVELS.map((l, i) => <label key={l} className={u.opt}><input type="radio" name="a_publish" value={i} defaultChecked={st.autonomy.publish === i} /><b>{l}</b><span>{LEVEL_HINT[i]}</span></label>)}</div></div>
            <div className={u.q}><b>Default pitch for new clients</b>
              <div className={u.opts}>{FORMATS.map((f, i) => <label key={f.name} className={u.opt}><input type="radio" name="pitchFmt" value={i} defaultChecked={st.pitchFmt === i} /><b>{f.short}</b><span>{f.desc}</span></label>)}</div></div>
            <div className={u.q}><b>Default way to reach them</b>
              <div className={u.opts}>{CHANNELS.map((c, i) => <label key={c.name} className={u.opt}><input type="radio" name="pitchChan" value={i} defaultChecked={st.pitchChan === i} /><b>{c.name}</b><span>{c.note}</span></label>)}</div></div>
          </SectionForm>
        </>)}

        {sec === 'jobs' && (<>
          <Head icon="briefcase" title="Jobs" text="Which roles, levels and boards Autopilot searches, what counts as a match, and how your cover notes are signed." />
          <SectionForm action={A.saveSettingsAction} section="jobs">
            <div className={u.q}><b>Roles to look for</b><small>Only these job titles are kept. Remote jobs open to Nigeria (worldwide, Africa or EMEA) only.</small>
              <div className={u.opts}>{ROLE_GROUPS.map((r) => <label key={r.id} className={u.opt}><input type="checkbox" name={'role_' + r.id} defaultChecked={st.roles[r.id]} /><b>{r.label}</b><span>{r.hint}</span></label>)}</div></div>
            <div className={u.q}><b>Levels</b>
              <div className={u.chips}>{LEVEL_IDS.map((l) => <label key={l} className={u.chip}><input type="checkbox" name={'lvl_' + l} defaultChecked={st.levels[l]} />{LEVEL_LABEL[l]}</label>)}</div></div>
            <div className={u.q}><b>Job boards</b><small>Read through the public APIs and feeds each board publishes. Every job links back to its board.</small>
              <div className={u.opts}>{BOARDS.map((b) => <label key={b.id} className={u.opt}><input type="checkbox" name={'board_' + b.id} defaultChecked={st.boards[b.id]} /><b>{b.label}</b><span>{b.note}{st.boardRuns[b.id] ? ` Last read ${new Date(st.boardRuns[b.id]).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.` : ''}</span></label>)}</div></div>
            <label className={u.q}><b>Your skills</b><small>Separate with commas. A matching role starts at 70%; each skill the job mentions adds more.</small><textarea className={u.input} name="skills" rows={3} defaultValue={st.skills.join(', ')} /></label>
            <div className={u.q}><b>Only keep jobs that match at least</b>
              <div className={u.chips}>{[40, 50, 60, 70, 80].map((n) => <label key={n} className={`${u.chip} ${u.num}`}><input type="radio" name="minMatch" value={n} defaultChecked={st.minMatch === n || (n === 60 && ![40, 50, 60, 70, 80].includes(st.minMatch))} />{n}%</label>)}</div></div>
            <label className={u.q}><b>Sign-off</b><input className={u.input} name="signature" defaultValue={st.signature} /></label>
            <div className={u.q}><b>Your answers for application forms</b><small>Used exactly as you write them. Leave one empty and that question is marked “answer yourself”.</small></div>
            <label className={u.q}><b>Salary expectation</b><input className={u.input} name="salary" defaultValue={st.salary} placeholder="For example: open to discuss, or a range in USD" /></label>
            <label className={u.q}><b>Notice period / earliest start</b><input className={u.input} name="notice" defaultValue={st.notice} /></label>
            <label className={u.q}><b>Location, time zone and availability</b><input className={u.input} name="availability" defaultValue={st.availability} /></label>
            <label className={u.q}><b>LinkedIn</b><input className={u.input} name="linkedin" defaultValue={st.linkedin} /></label>
            <label className={u.q}><b>CV file name in emails</b><small>The PDF itself is uploaded once in Supabase (see Connections).</small><input className={u.input} name="cvName" defaultValue={st.cvName} /></label>
            <label className={u.q}><b>Postal address for cold pitches</b><small>Business emails to people who didn’t contact you first carry a postal address (US law expects one). A P.O. box works. Until this is filled in, cold pitches don’t send.</small><textarea className={u.input} name="postalAddress" rows={2} defaultValue={st.postalAddress} /></label>
          </SectionForm>
        </>)}

        {sec === 'privacy' && <Privacy st={st} a={a} />}

        {sec === 'sources' && (<>
          <Head icon="rss" title="Where Autopilot looks" text="Seven job boards are already built in and searched automatically (Settings → Jobs). Add more here: a company’s careers page on Greenhouse, Lever or Ashby (e.g. https://jobs.lever.co/company), or any RSS or Atom feed. No scraping and no logins. Briefs from your Services page are always included." />
          <div className={u.secForm}>
            {sources.length === 0 && <div className={u.now}>Nothing added yet. Paste a company’s careers page (Greenhouse, Lever or Ashby) or an RSS feed below.</div>}
            {sources.map((x) => <div key={x.id} className={u.srcRow}><span className={u.pill} style={{ background: x.kind === 'jobs' ? '#16a34a1a' : '#6366f11a', color: x.kind === 'jobs' ? '#15803d' : '#4f46e5' }}>{x.kind === 'jobs' ? 'Jobs' : 'Clients'}</span><span title={x.url}>{x.label || x.url}</span><form action={A.removeSourceAction}><Hidden id={x.id} /><Submit small kind="danger" pending="Removing…">Remove</Submit></form></div>)}
            <form action={A.addSourceAction} className={u.secForm}>
              <div className={u.q}><b>Add a careers page or feed</b>
                <div className={u.chips}><label className={u.chip}><input type="radio" name="kind" value="jobs" defaultChecked />Jobs</label><label className={u.chip}><input type="radio" name="kind" value="leads" />Clients</label></div></div>
              <div className={u.two}>
                <input className={u.input} name="label" placeholder="Name, e.g. Remote design jobs" />
                <input className={u.input} name="url" type="url" placeholder="Careers page or feed link, https://…" required pattern="https://.*" />
              </div>
              <div><Submit pending="Adding…" icon={<Icon name="plus" size={16} />}>Add</Submit></div>
            </form>
          </div>
        </>)}

        {sec === 'connections' && (<>
          <Head icon="plug" title="Connections" text="Set once as secret settings in Netlify, never on this page. Where one is missing, Autopilot still writes the post and you copy it." />
          <div>
            <Conn icon="clock" title="Runs by itself 3 times a day" note="Needs SUPABASE_SERVICE_ROLE_KEY and CRON_SECRET in Netlify, and AUTOPILOT_URL and CRON_SECRET in GitHub." on={!!process.env.SUPABASE_SERVICE_ROLE_KEY && !!process.env.CRON_SECRET} />
            <Conn icon="plug" title={`AI writing${aiProvider() !== 'none' ? ` (${aiProvider()})` : ''}`} note="Without it, posts use your own captions and simple templates." on={aiProvider() !== 'none'} />
            {(['LinkedIn', 'X', 'Instagram'] as const).map((p) => <Conn key={p} plat={p} title={`${p} posting`} note={p === 'LinkedIn' ? 'New journal posts go out by themselves with their PDF carousel, and approved drafts at the planned time. Needs LINKEDIN_TOKEN in Netlify.' : 'Lets approved posts go out by themselves at the planned time.'} on={canPublish(p)} />)}
            <Conn icon="mail" title="Sending from your Gmail" note="Approve sends job applications (with your CV) and client pitches from your Gmail. Needs GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN and SUPABASE_SERVICE_ROLE_KEY in Netlify." on={sendingReady()} />
            <Conn icon="file" title="Your CV" note="Upload it once in Supabase → Storage → private-docs, named cv.pdf. Only you and the server can read it." on={null} />
            <Conn icon="copy" title="TikTok, Behance, Dribbble" note="These don’t allow posting from other apps. Autopilot writes the post; you copy it." on={null} />
          </div>
        </>)}
      </div>
    </div>
  );
}

async function Privacy({ st, a }: { st: APSettings; a: { token: string } }) {
  const items = await loadItems(a).catch(() => []);
  return (<>
    <Head icon="lock" title="What Autopilot may share" text="Share uses the title, text and image. Blur leaves the image out. Never skips it completely: use it for client work under NDA." />
    <SectionForm action={A.saveSettingsAction} section="privacy">
      <div>
        {items.length === 0 && <div className={u.now}>Nothing published yet.</div>}
        {items.map((i) => { const v = st.privacy[i.key] || 'share'; return (
          <div key={i.key} className={u.privRow}>
            <div style={{ minWidth: 0 }}><b>{i.title}</b><small>{i.kind === 'work' ? 'Case study' : 'Journal post'}</small></div>
            <div className={u.seg} role="radiogroup" aria-label={i.title}>{(['share', 'blur', 'never'] as const).map((o) => <label key={o} className={o === 'never' ? u.never : ''}><input type="radio" name={'priv_' + i.key} value={o} defaultChecked={v === o} />{o[0].toUpperCase() + o.slice(1)}</label>)}</div>
          </div>
        ); })}
      </div>
    </SectionForm>
  </>);
}

function Head({ icon, title, text }: { icon: string; title: string; text: string }) {
  return <div className={u.secHead}><span className={`${u.statIco} ${u.g2}`}><Icon name={icon} size={19} /></span><div><h2>{title}</h2><p>{text}</p></div></div>;
}
function Conn({ icon, plat, title, note, on }: { icon?: string; plat?: string; title: string; note: string; on: boolean | null }) {
  return (
    <div className={u.conn}>
      {plat ? <Plat p={plat} /> : <span className={u.connIco}><Icon name={icon || 'plug'} size={17} /></span>}
      <div><b>{title}</b><small>{note}</small></div>
      <span className={`${u.pill} ${on === null ? u.off : on ? u.on : u.off}`}>{on === null ? 'Copy & post' : on ? 'Connected' : 'Not set up'}</span>
    </div>
  );
}
