import Link from 'next/link';
import { requireSessionForPage } from '@/lib/admin/page';
import { autopilotReady, db, type Row } from '@/lib/autopilot/db';
import { getSettings, sendingReady } from '@/lib/autopilot/engine';
import { JobRow, LeadRow, OppsTab, Pill, Hidden, when, groupSimilar, inJobView, inLeadView, jobView, leadView, oppView, isOpen, JOB_VIEWS, LEAD_VIEWS } from './items';
import { unfitOf } from '@/lib/autopilot/engine';
import { loadItems } from '@/lib/autopilot/content';
import { aiProvider } from '@/lib/autopilot/ai';
import { canPublish } from '@/lib/autopilot/platforms';
import { PLATFORMS, TONES, LEVELS, CHANNELS, DAYS, LIMITS, type APSettings } from '@/lib/autopilot/defaults';
import { ROLE_GROUPS, LEVEL_IDS, LEVEL_LABEL, BOARDS, joobleReady } from '@/lib/autopilot/jobsearch';
import * as A from './actions';
import { Submit, RunPanel, SectionForm, ResultForm } from './ui';
import CopyButton from '../enquiries/CopyButton';
import PostButton from './PostButton';
import Icon from '../Icon';
import u from './autopilot.module.css';
import { goneAt, daysLeft, TRASH_DAYS } from '@/lib/autopilot/trash';

// The Posts tab's categories. A deleted post leaves its category and waits under Deleted for 30 days.
const POST_VIEWS = [['all', 'All'], ['waiting', 'Needs your OK'], ['approved', 'Approved, not posted'], ['posted', 'Posted'], ['deleted', 'Deleted']] as const;
type PostView = typeof POST_VIEWS[number][0];
const postView = (v?: string): PostView => (POST_VIEWS.some(([k]) => k === v) ? v as PostView : 'all');
const dayOf = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' });

// LEARN (Autopilot page): one screen, four tabs. Everything a button does is in actions.ts;
// the spinners, step list and "Saved" messages are the small client parts in ui.tsx.

const PLAT: Record<string, { c: string; t: string }> = {
  LinkedIn: { c: '#0a66c2', t: 'in' }, Instagram: { c: 'linear-gradient(135deg,#f58529,#dd2a7b 55%,#8134af)', t: 'IG' }, X: { c: '#111111', t: 'X' },
  TikTok: { c: 'linear-gradient(135deg,#111 60%,#fe2c55)', t: 'TT' }, Behance: { c: '#1769ff', t: 'Bē' }, Dribbble: { c: '#ea4c89', t: 'Dr' },
};
const Plat = ({ p }: { p: string }) => <span className={u.plat} style={{ background: PLAT[p]?.c || '#64748b' }}>{PLAT[p]?.t || p.slice(0, 2)}</span>;
const TONE_HINT = ['Friendly and personal', 'Short and to the point', 'Light, a bit of fun', 'Polished and professional'];
const LEVEL_HINT = ['Autopilot writes nothing.', 'Writes drafts. After you approve, you copy and post them yourself.', 'Writes drafts. After you approve, it posts at the planned time where it’s connected (others you copy).', 'Writes and schedules without asking, and posts where it’s connected.'];
const SECTIONS = [['schedule', 'Schedule', 'calendar'], ['permissions', 'What it may do', 'shield'], ['jobs', 'Jobs', 'briefcase'], ['privacy', 'What it may share', 'lock'], ['sources', 'Where it looks', 'rss'], ['connections', 'Connections', 'plug']] as const;

export default async function Autopilot({ searchParams }: { searchParams: Promise<{ tab?: string; sec?: string; view?: string }> }) {
  const session = await requireSessionForPage();
  const sp = await searchParams;
  const tab = ['posts', 'leads', 'jobs', 'opps', 'settings'].includes(sp.tab || '') ? sp.tab! : 'posts';
  if (!autopilotReady) return <div className={u.empty}><b>Autopilot needs your Supabase connection</b><p>Add the Supabase settings to your host (see AUTOPILOT.md), then deploy again.</p></div>;
  const a = { token: session.token };
  let posts: Row[] = [], leads: Row[] = [], allJobs: Row[] = [], sources: Row[] = [], activity: Row[] = [], st: APSettings;
  try {
    // Everything the page needs, fetched at the same time.
    [posts, leads, allJobs, sources, activity, st] = await Promise.all([
      db.list(a, 'ap_posts', {}, { order: 'scheduled_for.asc', limit: 300 }), db.list(a, 'ap_leads', {}, { order: 'created_at.desc', limit: 150 }),
      db.list(a, 'ap_jobs', {}, { order: 'match.desc', limit: 400 }), db.list(a, 'ap_sources', {}), db.list(a, 'ap_activity', {}, { order: 'at.desc', limit: 6 }),
      getSettings(a),
    ]);
  } catch (e) {
    return <div className={u.empty}><b>One step left</b><p>The Autopilot tables aren’t in your database yet. In Supabase open SQL Editor, paste supabase/update-4-autopilot.sql and press Run. ({String((e as Error).message || e).slice(0, 120)})</p></div>;
  }

  // Design jobs and Opportunities (beginner software roles) share one table; `track` says which list each is in.
  const jobs = allJobs.filter((j) => j.track !== 'learn'), opps = allJobs.filter((j) => j.track === 'learn');
  const live = posts.filter((p) => !p.deleted_at && p.status !== 'rejected');
  const pending = live.filter((p) => p.status === 'pending');
  const queued = live.filter((p) => ['scheduled', 'prepared', 'failed'].includes(p.status));
  const done = live.filter((p) => p.status === 'published').sort((x, y) => String(y.published_at || '').localeCompare(String(x.published_at || '')));
  const binned = posts.filter((p) => p.deleted_at).sort((x, y) => String(x.deleted_at).localeCompare(String(y.deleted_at)));
  const soon = binned.filter((p) => daysLeft(p.deleted_at) <= 7);
  const pv = postView(sp.view);
  const postCount: Record<PostView, number> = { all: pending.length + queued.length + done.length, waiting: pending.length, approved: queued.length, posted: done.length, deleted: binned.length };
  const newLeads = leads.filter((l) => l.status === 'new').length, newJobs = jobs.filter((j) => j.status === 'new').length;
  const jv = jobView(sp.view), lv = leadView(sp.view), ov = oppView(sp.view);
  const newOpps = opps.filter((j) => j.status === 'new').length;
  const jobsShown = groupSimilar(jobs.filter((j) => inJobView(j, jv))), leadsShown = leads.filter((l) => inLeadView(l, lv));
  const jobsYours = jobs.filter((j) => isOpen(j) && j.apply_method !== 'email').length, leadsYours = leads.filter((l) => isOpen(l) && l.contact_method !== 'email').length;
  const unfitCount = jobs.filter((j) => isOpen(j) && unfitOf(j)).length;
  const link = (t: string) => `/admin/autopilot?tab=${t}`;
  const TABS: [string, string, string, number][] = [['posts', 'Posts', 'pen', pending.length], ['leads', 'Clients', 'users', newLeads], ['jobs', 'Jobs', 'briefcase', newJobs], ['opps', 'Opportunities', 'grad', newOpps], ['settings', 'Settings', 'shield', 0]];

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
          {soon.length > 0 && pv !== 'deleted' && <div className={u.now}><span>{soon.length} deleted post{soon.length === 1 ? ' goes' : 's go'} for good by {dayOf(goneAt(soon[soon.length - 1].deleted_at))}. Restore {soon.length === 1 ? 'it' : 'them'} under Deleted if you still need {soon.length === 1 ? 'it' : 'them'}.</span><Link className={`${u.b} ${u.b_ghost} ${u.bs}`} href="/admin/autopilot?tab=posts&view=deleted" scroll={false}>See deleted</Link></div>}
          {posts.length > 0 && <nav className={u.views} aria-label="Show posts">{POST_VIEWS.map(([k, label]) => <Link key={k} href={`/admin/autopilot?tab=posts&view=${k}`} className={`${u.view} ${pv === k ? u.viewOn : ''}`} aria-current={pv === k ? 'page' : undefined} scroll={false}>{label}<span>{postCount[k]}</span></Link>)}</nav>}
          {postCount.all === 0 && pv !== 'deleted' && <div className={u.empty}><b>No posts yet</b><p>Press “Draft posts now”. Autopilot writes a post for each platform you picked in Settings, from your published journal posts and case studies, and plans them across your posting days.</p></div>}
          {(pv === 'all' || pv === 'waiting') && pending.length > 0 && <PostGroup title="Needs your OK" note="Approve to get the Post button, edit the text, or delete." list={pending} />}
          {(pv === 'all' || pv === 'approved') && queued.length > 0 && <PostGroup title="Approved, not posted yet" note="Press Post: it copies the text and opens that network with your post ready. Then press I posted it." list={queued} />}
          {(pv === 'all' || pv === 'posted') && done.length > 0 && <PostGroup title="Posted" note="" list={done} />}
          {pv !== 'all' && pv !== 'deleted' && postCount[pv] === 0 && <div className={u.empty}><b>Nothing here</b><p>Try another category above.</p></div>}
          {pv === 'deleted' && (binned.length
            ? <PostGroup title="Deleted" note={`Kept ${TRASH_DAYS} days, then gone for good. I email you 7 and 3 days before. Deleting a posted one only removes it from this list, not from the network.`} list={binned} />
            : <div className={u.empty}><b>Nothing deleted</b><p>Posts you delete wait here for {TRASH_DAYS} days, so you can restore them.</p></div>)}
          {activity.length > 0 && <div className={u.activity}><b>Recent activity</b>{activity.map((x) => <div key={x.id}>{when(x.at)} · {x.text}</div>)}</div>}
        </>
      )}

      {tab === 'leads' && (leads.length === 0
        ? <div className={u.empty}><b>No clients yet</b><p>Briefs from your Services page and newly funded startups show up here when you press “Find clients & jobs”. Job openings always go under Jobs.</p></div>
        : <>
          <p className={u.listNote}>Clients are people or companies who might hire you for a project. Job openings, contract roles included, are under Jobs.{leadsYours ? ` ${leadsYours} have no email, so you reach out yourself.` : ''}</p>
          <nav className={u.views} aria-label="Show clients">{LEAD_VIEWS.map(([k, label]) => { const n = leads.filter((l) => inLeadView(l, k)).length; return <Link key={k} href={`/admin/autopilot?tab=leads&view=${k}`} className={`${u.view} ${lv === k ? u.viewOn : ''}`} aria-current={lv === k ? 'page' : undefined} scroll={false}>{label}<span>{n}</span></Link>; })}</nav>
          {leadsShown.length ? <div className={u.rows}>{leadsShown.map((l) => <LeadRow key={l.id} l={l} view={lv} />)}</div> : <div className={u.empty}><b>Nothing here</b><p>Try another filter above.</p></div>}
        </>)}

      {tab === 'jobs' && (jobs.length === 0
        ? <div className={u.empty}><b>No jobs yet</b><p>Press “Find clients & jobs”. Autopilot searches remote job boards for design roles you can take from Nigeria. Choose roles and boards in Settings → Jobs.</p></div>
        : <>
          <p className={u.listNote}>Remote roles open to Nigeria only.{jobsYours ? ` ${jobsYours} need you to apply on the company’s site; each one’s page has the answers ready.` : ''}</p>
          {unfitCount > 0 && <div className={u.now}><span>{unfitCount} open job{unfitCount === 1 ? ' doesn’t' : 's don’t'} pass the remote-only rule (US or Canada only, or not fully remote).</span><ResultForm action={A.hideUnfitAction} label={`Hide ${unfitCount === 1 ? 'it' : 'them'}`} pending="Hiding…" kind="ghost" /></div>}
          <nav className={u.views} aria-label="Show jobs">{JOB_VIEWS.map(([k, label]) => { const n = groupSimilar(jobs.filter((j) => inJobView(j, k))).length; return <Link key={k} href={`/admin/autopilot?tab=jobs&view=${k}`} className={`${u.view} ${jv === k ? u.viewOn : ''}`} aria-current={jv === k ? 'page' : undefined} scroll={false}>{label}<span>{n}</span></Link>; })}</nav>
          {jobsShown.length ? <div className={u.rows}>{jobsShown.map((j) => <JobRow key={j.id} j={j} view={jv} />)}</div> : <div className={u.empty}><b>Nothing here</b><p>Try another filter above.</p></div>}
        </>)}

      {tab === 'opps' && <OppsTab opps={opps} view={ov} learnOn={st.learn} />}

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
  const gone = !!p.deleted_at;
  const open = !gone && ['pending', 'scheduled', 'prepared'].includes(p.status);
  return (
    <article className={u.item}>
      <div className={u.itemTop}><Plat p={p.platform} /><div className={u.itemTitle}><b>{p.platform}</b><small>{gone ? `Deleted · gone for good on ${dayOf(goneAt(p.deleted_at))}` : p.status === 'published' ? `Posted ${when(p.published_at)}` : when(p.scheduled_for)}</small></div><Pill v={gone ? 'deleted' : p.status} /></div>
      <div className={u.textBox}><p className={u.text}>{p.text}</p></div>
      <div className={u.media}>
        {p.art_url && /\.(png|jpe?g|webp)/i.test(p.art_url) && <img src={p.art_url} alt="" loading="lazy" />}
        <p className={u.why}>{p.why}{over && <span className={u.warn}> Too long for {p.platform}: shorten it before posting.</span>}{p.error && <span className={u.warn}> {p.error}</span>}</p>
      </div>
      {gone ? (
        <div className={u.pairs}>
          <form action={A.restorePostAction}><Hidden id={p.id} /><Submit small pending="Restoring…" icon={<Icon name="check" size={15} />}>Restore</Submit></form>
          <span className={`${u.why} ${u.left}`}>{daysLeft(p.deleted_at) === 0 ? 'Goes for good today.' : `${daysLeft(p.deleted_at)} day${daysLeft(p.deleted_at) === 1 ? '' : 's'} left.`}</span>
        </div>
      ) : <div className={u.pairs}>
        {p.status === 'pending' && <form action={A.approvePostAction}><Hidden id={p.id} /><Submit small pending="Approving…" icon={<Icon name="check" size={15} />}>Approve</Submit></form>}
        {['prepared', 'failed', 'scheduled'].includes(p.status) && <><PostButton platform={p.platform} text={p.text} link={p.link} art={p.art_url} /><CopyButton text={p.text} label="Copy text" /><form action={A.postedAction}><Hidden id={p.id} /><Submit small kind="ghost" pending="Saving…">I posted it</Submit></form></>}
        {p.external_url && <a className={`${u.b} ${u.b_ghost} ${u.bs}`} href={p.external_url} target="_blank" rel="noopener"><Icon name="external" size={14} />Open</a>}
        <form action={A.deletePostAction}><Hidden id={p.id} /><Submit small kind="danger" pending="Deleting…">Delete</Submit></form>
      </div>}
      {open && (
        <details className={u.more}><summary>Edit the text</summary>
          <form action={A.editPostAction} className={u.secForm}><Hidden id={p.id} /><textarea className={u.input} name="text" defaultValue={p.text} rows={7} /><div><Submit small pending="Saving…">Save text</Submit></div></form>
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
          <Head icon="shield" title="What Autopilot may do" text="How far it goes on its own. Emails to clients and job applications go only when you press Approve on that item; nothing is sent on a schedule." />
          <SectionForm action={A.saveSettingsAction} section="permissions">
            <div className={u.q}><b>Posting</b>
              <div className={u.opts}>{LEVELS.map((l, i) => <label key={l} className={u.opt}><input type="radio" name="a_publish" value={i} defaultChecked={st.autonomy.publish === i} /><b>{l}</b><span>{LEVEL_HINT[i]}</span></label>)}</div></div>
            <div className={u.q}><b>What each client gets</b><small>Picked per client by who they are, and shown with the reason on the client’s page. You can change it there.</small>
              <ul className={u.ruleList}>
                <li><b>Sent you a brief, with an email:</b> the one-pager, as a PDF with your reply.</li>
                <li><b>Sent a brief, no email:</b> a private pitch page link, for a DM.</li>
                <li><b>Just raised money, or from your feed:</b> the intro card, one image with your closest case study.</li>
              </ul></div>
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
            <div className={u.q}><b>Job boards</b><small>Read through the public APIs and feeds each board publishes. Every job links back to its board. Under each board: how many jobs it had last time and how many passed your filters.</small>
              <div className={u.opts}>{BOARDS.map((b) => { const stat = st.boardStats[b.id]; const noKey = b.id === 'jooble' && !joobleReady(); return <label key={b.id} className={u.opt}><input type="checkbox" name={'board_' + b.id} defaultChecked={st.boards[b.id]} /><b>{b.label}</b><span>{b.note}{noKey ? ' No key added yet, so it is skipped.' : ''}{st.boardRuns[b.id] ? ` Last read ${new Date(st.boardRuns[b.id]).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.` : ''}{stat ? <span className={u.boardStat}>Last time: {stat.read} found, {stat.kept} new and matching</span> : null}</span></label>; })}</div></div>
            <div className={u.q}><b>Jobs that don’t say who can apply</b><small>Many listings only say “Remote”. These may be open to Nigeria or not.</small>
              <div className={u.opts}><label className={u.opt}><input type="checkbox" name="openUnknown" defaultChecked={st.openUnknown} /><b>Keep them, marked “See listing”</b><span>You check who can apply before you spend time on it. Listings that name another region (US only, Europe only) are still left out.</span></label></div></div>
            <div className={u.q}><b>Company careers pages found for you</b><small>When a job post links to a company’s own careers page (Greenhouse, Lever or Ashby), Autopilot also reads that company’s other open roles. {st.companyBoards.length ? `${st.companyBoards.length} found so far${st.boardStats.companies ? `; last time ${st.boardStats.companies.read} roles read, ${st.boardStats.companies.kept} new and matching` : ''}.` : 'None found yet; they build up as Autopilot reads more jobs.'}</small></div>
            <div className={u.q}><b>Opportunities</b><small>Paid beginner software engineering roles (internships, apprenticeships, fellowships, junior roles) for your move into code. They show under their own tab.</small>
              <div className={u.opts}><label className={u.opt}><input type="checkbox" name="learn" defaultChecked={st.learn} /><b>Look for Opportunities</b><span>Checked every 6 hours on Himalayas, Remotive, Real Work From Anywhere and Working Nomads (and Jooble with a key). Unpaid roles are left out.</span></label></div></div>
            <label className={u.q}><b>Your skills</b><small>Separate with commas. Product design roles start highest and graphic roles lowest; each skill a job mentions adds a little, more when it is in the title.</small><textarea className={u.input} name="skills" rows={3} defaultValue={st.skills.join(', ')} /></label>
            <div className={u.q}><b>Only keep jobs that match at least</b>
              <div className={u.chips}>{[40, 50, 60, 70, 80].map((n) => <label key={n} className={`${u.chip} ${u.num}`}><input type="radio" name="minMatch" value={n} defaultChecked={st.minMatch === n || (n === 60 && ![40, 50, 60, 70, 80].includes(st.minMatch))} />{n}%</label>)}</div></div>
            <label className={u.q}><b>Sign-off</b><input className={u.input} name="signature" defaultValue={st.signature} /></label>
            <div className={u.q}><b>Your answers for application forms</b><small>Used exactly as you write them. Leave one empty and that question is marked “answer yourself”.</small></div>
            <label className={u.q}><b>AI tools you use, and how they changed your work</b><small>Used for “What AI tools do you use?” questions. Autopilot never names a tool you didn’t write here; leave it empty and that answer is yours to write.</small><textarea className={u.input} name="aiTools" rows={3} maxLength={600} defaultValue={st.aiTools} /></label>
            <label className={u.q}><b>Your background, in a few lines</b><small>What Autopilot may say about your experience. Leave empty to use: 3 years in industry, freelance since 2021, fintech, edtech and consumer products.</small><textarea className={u.input} name="background" rows={3} maxLength={800} defaultValue={st.background} /></label>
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
          <Head icon="rss" title="Where Autopilot looks" text="Fourteen job boards and careers pages are built in and searched automatically (Settings → Jobs), plus careers pages Autopilot finds inside job posts. Add more here: a company’s careers page on Greenhouse, Lever or Ashby (e.g. https://jobs.lever.co/company), or any RSS or Atom feed. No scraping and no logins. Briefs from your Services page are always included." />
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
