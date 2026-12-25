// LEARN (Jobs and Clients layout): the list is short rows that never jump around, and each row opens its own
// page with everything for that job or client: details, cover letter or message, the answers, and the actions.
// The page's Back button returns you to the same list and the same row.
import Link from 'next/link';
import type { Row } from '@/lib/autopilot/db';
import { sendingReady } from '@/lib/autopilot/engine';
import { cleanAnswers, openToSummary, similarKey } from '@/lib/autopilot/apply';
import { FORMATS, CHANNELS, type APSettings } from '@/lib/autopilot/defaults';
import { pickFormat, validToken, companyOf } from '@/lib/autopilot/pitch';
import { SEQ, nextStep, cleanDrafts, raiseUsd, companySize, moneyLabel } from '@/lib/autopilot/sequence';
import { contactInPost, peopleSearches, followUpNote } from '@/lib/autopilot/contacts';
import { leadBrief } from '@/lib/autopilot/leadbrief';
import { PROGRAMS } from '@/lib/autopilot/jobsearch';
import { SITE_URL } from '@/lib/site';
import { pitchUrl } from '@/lib/autopilot/pitch-server';
import * as A from './actions';
import { Submit, ResultForm, PasteForm, BackButton } from './ui';
import CopyButton from '../enquiries/CopyButton';
import FormatPreview from './FormatPreview';
import Icon from '../Icon';
import u from './autopilot.module.css';

export const when = (d?: string) => (d ? new Date(d).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' }) : '');
const STATUS: Record<string, [string, string]> = {
  pending: ['Needs your OK', '#c2410c'], scheduled: ['Scheduled', '#0369a1'], prepared: ['Ready for you to post', '#6d28d9'], published: ['Posted', '#15803d'],
  rejected: ['Rejected', '#64748b'], failed: ['Didn’t post', '#b91c1c'], new: ['New', '#c2410c'], approved: ['Approved', '#0369a1'], skipped: ['Skipped', '#64748b'], sent: ['Sent', '#15803d'], applied: ['Applied', '#15803d'], deleted: ['Deleted', '#64748b'],
};
export const Pill = ({ v }: { v: string }) => { const [t, c] = STATUS[v] || [v, '#64748b']; return <span className={u.pill} style={{ background: c + '1a', color: c }}>{t}</span>; };
const Tag = ({ children, tone = 'gray' }: { children: React.ReactNode; tone?: 'gray' | 'blue' | 'violet' | 'amber' | 'green' }) => <span className={`${u.tag} ${u['tag_' + tone]}`}>{children}</span>;
export const Hidden = ({ id, op }: { id: string; op?: string }) => <><input type="hidden" name="id" value={id} />{op && <input type="hidden" name="op" value={op} />}</>;
const httpsOnly = (v: unknown) => (typeof v === 'string' && /^https:\/\//.test(v) ? v : '');
const SetupNote = () => (sendingReady() ? null : <p className={u.why}>Email sending isn’t set up yet, so Approve will say what’s missing (Settings → Connections).</p>);

export const isOpen = (x: Row) => ['new', 'approved'].includes(x.status) && x.send_state !== 'sent' && !x.seq_stopped;
export const JOB_VIEWS = [['todo', 'To do'], ['email', 'Send by email'], ['form', 'Apply yourself'], ['done', 'Done']] as const;
export const LEAD_VIEWS = [['todo', 'To do'], ['email', 'Send by email'], ['manual', 'Reach out yourself'], ['done', 'Done']] as const;
export const jobView = (v?: string) => (JOB_VIEWS.some(([k]) => k === v) ? v! : 'todo');
export const leadView = (v?: string) => (LEAD_VIEWS.some(([k]) => k === v) ? v! : 'todo');
export function inJobView(j: Row, v: string) {
  if (v === 'done') return !isOpen(j);
  if (!isOpen(j)) return false;
  return v === 'todo' || (v === 'email' ? j.apply_method === 'email' : j.apply_method !== 'email');
}
export function inLeadView(l: Row, v: string) {
  if (v === 'done') return !isOpen(l);
  if (!isOpen(l)) return false;
  return v === 'todo' || (v === 'email' ? l.contact_method === 'email' : l.contact_method !== 'email');
}

/** What kind of client this is, in plain words, so it never reads like a job opening. */
export const clientKind = (kind: string) => ({ 'Brief from your site': 'Brief from your site', 'Just raised money': 'Just raised money', 'Possible client': 'From your feed' } as Record<string, string>)[kind] || kind;

/** One row per listing; repeats of the same role from the same company (e.g. "(PCS946)", "(PCS947)") share a row. */
export function groupSimilar(jobs: Row[]) {
  const seen = new Map<string, Row & { _similar: number }>();
  const out: (Row & { _similar: number })[] = [];
  for (const j of jobs) {
    const k = similarKey(j.title, j.company);
    const first = seen.get(k);
    if (first) { first._similar++; continue; }
    const r = { ...j, _similar: 0 }; seen.set(k, r); out.push(r);
  }
  return out;
}

export function JobRow({ j, view }: { j: Row & { _similar?: number }; view: string }) {
  const open = openToSummary(String(j.description || '').split('\n')[0]);
  return (
    <Link id={`j-${j.id}`} href={`/admin/autopilot/jobs/${j.id}?from=${view}`} className={u.row} scroll>
      <span className={`${u.plat} ${u.g4}`}><Icon name="briefcase" size={16} /></span>
      <span className={u.rowMain}>
        <b>{j.title}</b>
        <small>{j.company || 'Company not listed'} · {j.source}{open ? ` · ${open.short}` : ''}</small>
        <span className={u.tags}>
          <Tag tone="blue">Job</Tag>
          {j.job_type === 'contract' && <Tag tone="violet">Contract</Tag>}
          <Tag tone={j.apply_method === 'email' ? 'green' : 'amber'}>{j.apply_method === 'email' ? 'Apply by email' : 'Apply on their site'}</Tag>
          {j._similar ? <Tag>+{j._similar} similar</Tag> : null}
        </span>
      </span>
      <span className={u.rowEnd}><Pill v={j.send_state === 'sent' ? 'sent' : j.status} /><small>{j.match}% match</small></span>
    </Link>
  );
}

export function LeadRow({ l, view }: { l: Row; view: string }) {
  const b = l.kind === 'Brief from your site' ? null : leadBrief(l);
  return (
    <Link id={`l-${l.id}`} href={`/admin/autopilot/clients/${l.id}?from=${view}`} className={u.row} scroll>
      <span className={`${u.plat} ${u.g3}`}><Icon name="users" size={16} /></span>
      <span className={u.rowMain}>
        <b>{l.name}</b>
        <small>{l.source}{l.signal ? ` · ${String(l.signal).slice(0, 90)}` : ''}</small>
        {b && <small className={u.rowNeed}>Likely needs {b.need.split(',')[0]}</small>}
        <span className={u.tags}>
          <Tag tone="violet">Client</Tag>
          <Tag>{clientKind(l.kind)}</Tag>
          {b && <Tag tone="blue">{b.sectorLabel}</Tag>}
          {b && <Tag tone={b.state.tone}>{b.state.label}</Tag>}
          <Tag tone={l.contact_method === 'email' ? 'green' : 'amber'}>{l.contact_method === 'email' ? 'Has email' : 'Reach out yourself'}</Tag>
          {(() => { const s = stepLabel(l); return s.text ? <Tag tone={s.tone}>{s.text}</Tag> : null; })()}
        </span>
      </span>
      <span className={u.rowEnd}><Pill v={l.status} /><small>Fit {b ? b.fit : l.fit}%</small></span>
    </Link>
  );
}

// ---------- Opportunities (beginner software roles and programs) ----------
export const OPP_VIEWS = [['todo', 'To do'], ['done', 'Applied or skipped']] as const;
export const oppView = (v?: string) => (OPP_VIEWS.some(([k]) => k === v) ? v! : 'todo');
export const inOppView = (j: Row, v: string) => (v === 'done' ? !['new', 'approved'].includes(j.status) : ['new', 'approved'].includes(j.status));
const paidOf = (j: Row) => (/Says it is paid/.test(String(j.description || '')) ? 'paid' : 'check');
export function OppRow({ j, view }: { j: Row; view: string }) {
  const open = openToSummary(String(j.description || '').split('\n')[0]);
  return (
    <Link id={`j-${j.id}`} href={`/admin/autopilot/jobs/${j.id}?from=opps-${view}`} className={u.row} scroll>
      <span className={`${u.plat} ${u.g2}`}><Icon name="grad" size={16} /></span>
      <span className={u.rowMain}>
        <b>{j.title}</b>
        <small>{j.company || 'Company not listed'} · {j.source}{open ? ` · ${open.short}` : ''}</small>
        <span className={u.tags}>
          <Tag tone="violet">Opportunity</Tag>
          <Tag tone={paidOf(j) === 'paid' ? 'green' : 'amber'}>{paidOf(j) === 'paid' ? 'Says it is paid' : 'Check the pay'}</Tag>
        </span>
      </span>
      <span className={u.rowEnd}><Pill v={j.status} /><small>{j.match}% fit</small></span>
    </Link>
  );
}

/** The Opportunities tab: paid programs to keep an eye on, then the open roles Autopilot found. */
export function OppsTab({ opps, view, learnOn }: { opps: Row[]; view: string; learnOn: boolean }) {
  const shown = opps.filter((j) => inOppView(j, view));
  return (<>
    <p className={u.listNote}>Paid internships, apprenticeships, fellowships and junior roles in software engineering, remote and open to Nigeria. They stay apart from your design jobs. Switch this on or off in Settings → Jobs.</p>
    <h2 className={u.groupTitle}>Programs worth a calendar reminder</h2>
    <div className={u.programs}>{PROGRAMS.map((p) => (
      <article key={p.name} className={u.program}>
        <b>{p.name}</b>
        <p><strong>Pay:</strong> {p.pay}</p>
        <p><strong>Who:</strong> {p.who}</p>
        <p><strong>When:</strong> {p.when}</p>
        <a className={`${u.b} ${u.b_ghost} ${u.bs}`} href={p.url} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />Official page</a>
      </article>))}
    </div>
    <h2 className={u.groupTitle}>Open roles</h2>
    {opps.length === 0
      ? <div className={u.empty}><b>No opportunities yet</b><p>Press “Find clients & jobs”. Autopilot checks for paid beginner software roles every 6 hours.{learnOn ? '' : ' Opportunities are switched off in Settings → Jobs.'}</p></div>
      : <>
        <nav className={u.views} aria-label="Show opportunities">{OPP_VIEWS.map(([k, label]) => <Link key={k} href={`/admin/autopilot?tab=opps&view=${k}`} className={`${u.view} ${view === k ? u.viewOn : ''}`} aria-current={view === k ? 'page' : undefined} scroll={false}>{label}<span>{opps.filter((j) => inOppView(j, k)).length}</span></Link>)}</nav>
        {shown.length ? <div className={u.rows}>{shown.map((j) => <OppRow key={j.id} j={j} view={view} />)}</div> : <div className={u.empty}><b>Nothing here</b><p>Try the other filter above.</p></div>}
      </>}
  </>);
}

/** One opportunity: what it is, where to apply, and tips for a designer moving into code. No cover letter is
 *  written here: these are learning roles, so your own words about why you're learning matter most. */
export function OppDetail({ j, back }: { j: Row; back: string }) {
  const applyAt = httpsOnly(j.apply_url) || httpsOnly(j.source_url);
  const first = String(j.description || '').split('\n')[0];
  const ot = openToSummary(first);
  const body = (ot ? String(j.description).split('\n').slice(1).join('\n') : String(j.description || '')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const open = ['new', 'approved'].includes(j.status);
  return (
    <div className={u.detail}>
      <DetailHead icon="grad" tone={u.g2} title={j.title} sub={`${j.company || 'Company not listed'} · found on ${j.source} · ${j.match}% fit`} back={back}>
        <Tag tone="violet">Opportunity</Tag>
        <Tag tone={paidOf(j) === 'paid' ? 'green' : 'amber'}>{paidOf(j) === 'paid' ? 'Says it is paid' : 'Pay not stated: check before applying'}</Tag>
        <Pill v={j.status} />
      </DetailHead>
      <div className={u.detailGrid}>
        <aside className={u.detailSide}>
          <section className={u.card}>
            <h2>Apply</h2>
            <p className={u.why}>Open the listing, check it is paid and open to Nigeria, apply on their site, then press I applied.</p>
            <div className={u.pairs}>
              {applyAt && <a className={`${u.b} ${u.b_primary} ${u.bs}`} href={applyAt} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />Open the listing</a>}
              {open && <form action={A.jobAction}><Hidden id={j.id} op="applied" /><Submit small kind="ghost" pending="Saving…" icon={<Icon name="check" size={14} />}>I applied</Submit></form>}
              {open && <form action={A.jobAction}><Hidden id={j.id} op="skip" /><Submit small kind="danger" pending="Skipping…">Skip</Submit></form>}
            </div>
          </section>
          <section className={u.card}>
            <h2>How to stand out</h2>
            <ul className={u.tips}>
              <li>Lead with what you have built: link HeatSafe and your portfolio, and say which parts you coded.</li>
              <li>Say you are a product designer learning to code, and why: teams value people who can do both.</li>
              <li>Put your GitHub link at the top of the form, even if it is small. Recent commits matter more than size.</li>
              <li>Ask about mentoring and what you would learn in the first 3 months.</li>
            </ul>
          </section>
        </aside>
        <div className={u.detailMain}>
          <section className={u.card}>
            <h2>About this role</h2>
            {ot && <p className={u.why}><b>Who can apply:</b> {ot.full}</p>}
            <p className={u.why} style={{ whiteSpace: 'pre-wrap' }}>{body.slice(0, 1600) || 'No description was given. Open the listing to read it.'}</p>
          </section>
          <section className={u.card}>
            <h2>Your notes</h2>
            <form action={A.jobAction} className={u.secForm}>
              <Hidden id={j.id} op="notes" />
              <textarea className={u.input} name="notes" defaultValue={j.notes || ''} rows={3} placeholder="Only you see these" aria-label="Your notes (only you see these)" />
              <div><Submit small kind="ghost" pending="Saving…">Save notes</Submit></div>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}

function DetailHead({ icon, tone, title, sub, back, children }: { icon: string; tone: string; title: string; sub: string; back: string; children?: React.ReactNode }) {
  return (
    <header className={u.detailHead}>
      <BackButton fallback={back} />
      <div className={u.detailTitle}>
        <span className={`${u.plat} ${tone}`}><Icon name={icon} size={18} /></span>
        <div><h1>{title}</h1><p>{sub}</p></div>
      </div>
      {children && <div className={u.tags}>{children}</div>}
    </header>
  );
}

/** A real person to follow up with after you apply: named in the post when it names one, otherwise found by you
 *  with one-tap LinkedIn searches. The note is ready to copy. Nothing is sent from here. */
function FollowUpCard({ j, caseStudy, firstName }: { j: Row; caseStudy?: { title: string; url: string }; firstName: string }) {
  const who = contactInPost(j.description);
  const note = followUpNote({ title: j.title, company: j.company, contactName: who?.name, caseTitle: caseStudy?.title, caseUrl: caseStudy?.url, siteUrl: SITE_URL, firstName });
  const searches = peopleSearches(j.company, 'job');
  return (
    <section className={u.card}>
      <div className={u.cardHead}><h2>Follow up with a person</h2>{who && <Tag tone="green">Named in the post</Tag>}</div>
      {who ? <p className={u.why}><b>{who.name}</b>, {who.title}. Find them on LinkedIn and send the note after you apply.</p>
        : <p className={u.why}>The post names nobody. Search for the design lead or recruiter at {j.company || 'the company'}, then send the note after you apply.</p>}
      {searches.length > 0 && <div className={u.pairs}>{searches.map((x) => <a key={x.label} className={`${u.b} ${u.b_ghost} ${u.bs}`} href={x.url} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />{x.label}</a>)}</div>}
      <div className={u.noteBox}><p>{note}</p><CopyButton text={note} label="Copy note" /></div>
      <small className={u.why}>Autopilot never guesses anyone’s email. Send this as a LinkedIn message or reply where they posted.</small>
    </section>
  );
}

export function JobDetail({ j, similar, back, caseStudy, firstName = 'Philip' }: { j: Row; similar: Row[]; back: string; caseStudy?: { title: string; url: string }; firstName?: string }) {
  const byEmail = j.apply_method === 'email', open = isOpen(j);
  const applyAt = httpsOnly(j.apply_url) || httpsOnly(j.source_url);
  const answers = cleanAnswers(j.form_answers);
  const first = String(j.description || '').split('\n')[0];
  const ot = openToSummary(first);
  const body = (ot ? String(j.description).split('\n').slice(1).join('\n') : String(j.description || '')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return (
    <div className={u.detail}>
      <DetailHead icon="briefcase" tone={u.g4} title={j.title} sub={`${j.company || 'Company not listed'} · found on ${j.source} · ${j.match}% match`} back={back}>
        <Tag tone="blue">Job</Tag>
        {j.job_type === 'contract' && <Tag tone="violet">Contract</Tag>}
        <Tag tone={byEmail ? 'green' : 'amber'}>{byEmail ? 'Apply by email' : 'Apply on their site'}</Tag>
        <Pill v={j.send_state === 'sent' ? 'sent' : j.status} />
      </DetailHead>

      <div className={u.detailGrid}>
        <aside className={u.detailSide}>
          <section className={u.card}>
            <h2>{byEmail ? 'Send it' : 'Apply'}</h2>
            {byEmail && <p className={u.sendTo}>{j.send_state === 'sent' ? `Sent to ${j.apply_email} with your CV · ${when(j.sent_at)}` : `Goes to ${j.apply_email} with your CV and portfolio link.`}</p>}
            {!byEmail && <p className={u.why}>Open the application, paste the answers below, upload your CV, then press I applied.</p>}
            {j.send_state === 'failed' && j.send_error && <p className={u.sendErr}>Not sent: {j.send_error}</p>}
            {byEmail && open && j.cover && <SetupNote />}
            <div className={u.pairs}>
              {byEmail && open && j.cover && <ResultForm action={A.sendJobAction} id={j.id} label={`Approve & send to ${j.apply_email}`} pending="Sending…" icon={<Icon name="check" size={15} />} wide />}
              {!byEmail && open && applyAt && <a className={`${u.b} ${u.b_primary} ${u.bs}`} href={applyAt} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />Open application</a>}
              {!byEmail && open && <a className={`${u.b} ${u.b_ghost} ${u.bs}`} href="/admin/autopilot/cv" download><Icon name="download" size={14} />Download CV</a>}
              {open && <form action={A.jobAction}><Hidden id={j.id} op="prepare" /><Submit small kind={j.cover ? 'ghost' : 'primary'} pending="Writing…" icon={<Icon name="pen" size={14} />}>{j.cover ? 'Rewrite all' : byEmail ? 'Write cover letter' : 'Write letter & answers'}</Submit></form>}
              {!byEmail && open && <form action={A.jobAction}><Hidden id={j.id} op="applied" /><Submit small kind="ghost" pending="Saving…" icon={<Icon name="check" size={14} />}>I applied</Submit></form>}
              {open && <form action={A.jobAction}><Hidden id={j.id} op="skip" /><Submit small kind="danger" pending="Skipping…">Skip</Submit></form>}
              {j.source_url && <a className={`${u.b} ${u.b_ghost} ${u.bs}`} href={j.source_url} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />Open listing</a>}
            </div>
          </section>

          <FollowUpCard j={j} caseStudy={caseStudy} firstName={firstName} />

          {!byEmail && open && (
            <section className={u.card}>
              <h2>Questions Autopilot missed</h2>
              <p className={u.why}>Paste the form’s questions, one per line. Autopilot answers them for this role and adds them at the top of the answers.</p>
              <PasteForm action={A.pasteQuestionsAction} id={j.id} />
            </section>
          )}

          <section className={u.card}>
            <h2>About the job</h2>
            {ot && <p className={u.why}><b>{ot.short}</b>{ot.meta ? ` · ${ot.meta}` : ''}</p>}
            {ot && ot.short !== `Open to ${ot.full}` && <details className={u.more}><summary>See every country</summary><p className={u.why}>{ot.full}</p></details>}
            {body && <details className={u.more}><summary>Read the description</summary><p className={u.why} style={{ whiteSpace: 'pre-wrap' }}>{body.slice(0, 1600)}</p></details>}
            {similar.length > 0 && <div className={u.similar}><b>Also listed</b>{similar.map((x) => <Link key={x.id} href={`/admin/autopilot/jobs/${x.id}`}>{x.title} <Pill v={x.status} /></Link>)}</div>}
          </section>
        </aside>

        <div className={u.detailMain}>
          <section className={u.card}>
            <div className={u.cardHead}><h2>Cover letter</h2>{j.cover && <CopyButton text={j.cover} label="Copy letter" />}</div>
            {j.cover
              ? <form action={A.jobAction} className={u.secForm}><Hidden id={j.id} op="save" /><input className={u.input} style={{ maxWidth: 'none' }} name="subject" defaultValue={j.subject} aria-label="Email subject" /><textarea className={u.input} name="cover" defaultValue={j.cover} rows={12} aria-label="Cover letter" />{open && <div><Submit small pending="Saving…">Save changes</Submit></div>}</form>
              : <p className={u.why}>Press “{byEmail ? 'Write cover letter' : 'Write letter & answers'}” to write one for this role.</p>}
          </section>

          {!byEmail && (
            <section className={u.card}>
              <div className={u.cardHead}><h2>Answers for the form</h2><span className={u.why}>{answers.filter((x) => !x.yours).length} ready to copy</span></div>
              {answers.length === 0 && <p className={u.why}>Press “Write letter &amp; answers”. Autopilot reads the form where it can and writes answers to about 25 common questions.</p>}
              <ul className={u.answers}>
                {answers.map((x) => (
                  <li key={x.q}>
                    <b>{x.q}{x.from === 'form' ? <Tag tone="blue">From the form</Tag> : x.from === 'pasted' ? <Tag tone="violet">You added</Tag> : null}</b>
                    {x.yours ? <span className={u.yours}>Answer this one yourself</span> : <><p>{x.a}</p><CopyButton text={x.a} label="Copy" /></>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

const ATTACH = ['your one-pager (PDF)', 'a link to your pitch page', 'your intro card (image)'] as const;

/** What this client gets: the format (picked by a rule, or by you) with the reason, a preview, downloads for
 *  DMs, and the private pitch link. */
function PitchCard({ l }: { l: Row }) {
  const pick = pickFormat(l), base = `/admin/autopilot/clients/${l.id}/asset`;
  const autoFmt = pickFormat({ ...l, fmt: null }).fmt;
  const linkReady = 'pitch_token' in l, on = !!l.pitch_on && validToken(l.pitch_token);
  return (
    <section className={u.card}>
      <div className={u.cardHead}><h2>What they get</h2><Tag tone={pick.chosen ? 'violet' : 'blue'}>{pick.chosen ? 'You chose this' : 'Picked for them'}</Tag></div>
      <p className={u.pitchFmt}><b>{FORMATS[pick.fmt].short}</b> {pick.reason}</p>
      <FormatPreview id={l.id} saved={pick.fmt} chosen={pick.chosen} autoFmt={autoFmt} base={base} pitchUrl={on ? pitchUrl(l.pitch_token) : ''} />
      <div className={u.q}>
        <b>Pitch page link</b>
        {!linkReady ? <small>Run update 18 in Supabase to switch on pitch links (see AUTOPILOT.md).</small>
          : on ? <>
              <code className={u.pitchLink}>{pitchUrl(l.pitch_token)}</code>
              <div className={u.pairs}>
                <CopyButton text={pitchUrl(l.pitch_token)} label="Copy link" />
                <form action={A.leadAction}><Hidden id={l.id} op="pitch_off" /><Submit small kind="ghost" pending="Switching off…">Switch off</Submit></form>
              </div>
              <small>Only someone with this link can open it. Switch it off and the page is gone at once.</small>
            </>
          : <>
              <small>A private page with the same content, for a DM. {l.pitch_token ? 'It is switched off.' : 'No link yet.'}</small>
              <form action={A.leadAction}><Hidden id={l.id} op="pitch_on" /><Submit small kind="ghost" pending="Making link…" icon={<Icon name="external" size={14} />}>{l.pitch_token ? 'Switch link on' : 'Make a pitch link'}</Submit></form>
            </>}
      </div>
    </section>
  );
}

const dateOf = (d: Date | string) => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' });

/** Where a client stands in the four steps, in a few words for the list and the page. */
export function stepLabel(l: Row): { text: string; tone: 'green' | 'amber' | 'gray' | 'blue' } {
  if (l.kind === 'Brief from your site') return { text: '', tone: 'gray' };
  if (l.seq_stopped) return { text: l.seq_stopped, tone: 'gray' };
  const x = nextStep(l);
  if (!x.n) return { text: 'All 4 steps done', tone: 'gray' };
  if (x.ready) return { text: `Step ${x.n} ready`, tone: 'green' };
  return { text: `Step ${x.n} on ${dateOf(x.due!)}`, tone: 'blue' };
}

/** Why this client, what they would hire you for, how to pitch, how to reach them, and where it stands. */
function BriefCard({ l }: { l: Row }) {
  const b = leadBrief(l);
  const states = ['New', 'Researched', 'Reached out', 'Following up', 'They replied'];
  const at = states.indexOf(b.state.label);
  return (
    <section className={u.card} aria-labelledby={`brief-${l.id}`}>
      <div className={u.cardHead}><h2 id={`brief-${l.id}`}>Should you reach out?</h2><Tag tone={b.fit >= 70 ? 'green' : b.fit >= 55 ? 'amber' : 'gray'}>Fit {b.fit}% · {b.sectorLabel}</Tag></div>
      {l.signal && <p className={u.why}><b>The news:</b> {l.signal}</p>}
      <dl className={u.brief}>
        <div><dt>Why them</dt><dd>{b.why}</dd></div>
        <div><dt>What they likely need</dt><dd>{b.need[0].toUpperCase() + b.need.slice(1)}.</dd></div>
        <div><dt>How to pitch it</dt><dd>{b.pitch}</dd></div>
        <div><dt>How to reach them</dt><dd><ol className={u.reach}>{b.reach.map((r) => <li key={r}>{r}</li>)}</ol></dd></div>
        <div><dt>Skip them if</dt><dd>{b.skipIf[0].toUpperCase() + b.skipIf.slice(1)}.</dd></div>
        <div><dt>Stage</dt><dd>{b.stage}</dd></div>
      </dl>
      <ol className={u.states} aria-label="Where this client stands">
        {states.map((x, i) => <li key={x} className={i < at ? u.stateDone : i === at ? u.stateNow : ''} aria-current={i === at ? 'step' : undefined}>{x}</li>)}
      </ol>
      {at < 0 && <p className={u.why}><b>Now:</b> {b.state.label}</p>}
      <small className={u.why}>Worked out from the headline, so it says “likely”. Read the news and their website before you send anything.</small>
    </section>
  );
}

/** A client you found (funding news or your feeds): four short steps, each one a draft until you approve it. */
function StepsDetail({ l, back }: { l: Row; back: string }) {
  const byEmail = l.contact_method === 'email', open = l.status !== 'skipped';
  const x = nextStep(l), drafts = cleanDrafts(l.seq_drafts), d = x.n ? drafts[String(x.n)] : undefined;
  const raise = raiseUsd(`${l.signal} ${l.name}`), size = companySize(l), label = stepLabel(l);
  const done = Number(l.seq_step) || 0;
  const news = httpsOnly(l.source_url);
  return (
    <div className={u.detail}>
      <DetailHead icon="users" tone={u.g3} title={l.name} sub={`${clientKind(l.kind)} · from ${l.source}`} back={back}>
        <Tag tone="violet">Client</Tag>
        <Tag>{size === 'big' ? 'Bigger company' : 'Smaller startup'}{raise ? ` · raised ${moneyLabel(raise)}` : ''}</Tag>
        <Tag tone={byEmail ? 'green' : 'amber'}>{byEmail ? 'Has email' : 'Reach out yourself'}</Tag>
        {label.text && <Tag tone={label.tone}>{label.text}</Tag>}
      </DetailHead>
      <div className={u.detailGrid}>
        <aside className={u.detailSide}>
          <section className={u.card}>
            <h2>Find the founder</h2>
            <p className={u.why}>{byEmail ? `Emails go to ${l.contact}. You can also say hello on LinkedIn or X.` : 'No email was found, so each step is written for a LinkedIn or X message too.'}</p>
            <div className={u.pairs}>
              {peopleSearches(companyOf(l.name), 'founder').map((s) => <a key={s.label} className={`${u.b} ${u.b_ghost} ${u.bs}`} href={s.url} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />{s.label}</a>)}
              {news && <a className={`${u.b} ${u.b_ghost} ${u.bs}`} href={news} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />Read the news</a>}
              {l.website && <a className={`${u.b} ${u.b_ghost} ${u.bs}`} href={l.website} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />Their website</a>}
            </div>
            <form action={A.stepAction} className={u.secForm}>
              <Hidden id={l.id} op="website" />
              <div className={u.field}><label className={u.fieldLabel} htmlFor="st-site">Their website</label>
              <input id="st-site" className={u.input} name="website" type="url" inputMode="url" autoComplete="url" defaultValue={l.website || ''} placeholder="https://example.com" aria-describedby="st-site-hint" />
              <small id="st-site-hint" className={u.why}>Step 2 reads this page and notes 3 things a designer would fix.</small></div>
              <div><Submit small kind="ghost" pending="Saving…">Save website</Submit></div>
            </form>
          </section>
          <PitchCard l={l} />
        </aside>
        <div className={u.detailMain}>
          <BriefCard l={l} />
          <section className={u.card}>
            <div className={u.cardHead}><h2>Outreach steps</h2><span className={u.why}>Each step waits for you</span></div>
            <ol className={u.steps}>
              {SEQ.map((s) => {
                const state = s.n <= done ? 'done' : s.n === x.n ? (x.ready ? 'now' : 'next') : 'later';
                return (
                  <li key={s.n} className={u['step_' + state]} aria-current={s.n === x.n ? 'step' : undefined}>
                    <span className={u.stepDot} aria-hidden="true">{s.n <= done ? <Icon name="check" size={12} /> : s.n}</span>
                    <span><b>{s.label}</b><small>{state === 'done' ? 'Done' : state === 'now' ? 'Ready now' : state === 'next' ? `From ${dateOf(x.due!)}` : `About day ${s.day}`} · {s.what}</small></span>
                  </li>
                );
              })}
            </ol>
            {l.seq_stopped && <p className={u.why}><b>Stopped:</b> {l.seq_stopped}. Nothing more goes to them.</p>}
          </section>

          {open && x.n && !l.seq_stopped && (
            <section className={u.card}>
              <div className={u.cardHead}><h2>Step {x.n}: {SEQ[x.n - 1].label}</h2>{!x.ready && <Tag tone="blue">From {dateOf(x.due!)}</Tag>}</div>
              {l.send_state === 'failed' && l.send_error && <p className={u.sendErr}>Not sent: {l.send_error}</p>}
              {!d ? (
                <>
                  <p className={u.why}>{SEQ[x.n - 1].what}</p>
                  <form action={A.stepAction}><Hidden id={l.id} op="prepare" /><Submit small pending="Writing…" icon={<Icon name="pen" size={14} />}>Write step {x.n}</Submit></form>
                </>
              ) : (
                <>
                  <form action={A.stepAction} className={u.secForm}>
                    <Hidden id={l.id} op="draft" /><input type="hidden" name="n" value={x.n} />
                    {byEmail && <div className={u.field}><label className={u.fieldLabel} htmlFor="st-subject">Email subject{x.n > 1 ? ' (stays the same, so it lands in one thread)' : ''}</label>
                      <input id="st-subject" className={u.input} name="subject" defaultValue={x.n === 1 ? d.subject : `Re: ${drafts['1']?.subject || d.subject}`} readOnly={x.n > 1} /></div>}
                    {!byEmail && <input type="hidden" name="subject" value={d.subject} />}
                    <div className={u.field}><label className={u.fieldLabel} htmlFor="st-email">{byEmail ? 'Email' : 'Longer message (email or LinkedIn)'}</label>
                    <textarea id="st-email" className={u.input} name="email" defaultValue={d.email} rows={9} /></div>
                    <div className={u.field}><label className={u.fieldLabel} htmlFor="st-dm">Short message (LinkedIn or X)</label>
                    <textarea id="st-dm" className={u.input} name="dm" defaultValue={d.dm} rows={4} /></div>
                    <div><Submit small kind="ghost" pending="Saving…">Save changes</Submit></div>
                  </form>
                  <div className={u.pairs}>
                    <CopyButton text={d.dm} label="Copy short message" />
                    <CopyButton text={d.email} label={byEmail ? 'Copy email' : 'Copy longer message'} />
                  </div>
                  {byEmail && <SetupNote />}
                  {byEmail && x.n === 3 && <p className={u.why}>Goes with your {size === 'big' ? 'one-pager (PDF)' : 'intro card (image)'} and your closest case study.</p>}
                  <div className={u.pairs}>
                    {byEmail && x.ready && <ResultForm action={A.sendStepAction} id={l.id} label={`Approve & send step ${x.n} to ${l.contact}`} pending="Sending…" icon={<Icon name="check" size={15} />} wide />}
                    <form action={A.stepAction}><Hidden id={l.id} op="sent" /><Submit small kind={byEmail ? 'ghost' : 'primary'} pending="Saving…" icon={<Icon name="check" size={14} />}>I sent it myself</Submit></form>
                    <form action={A.stepAction}><Hidden id={l.id} op="prepare" /><Submit small kind="ghost" pending="Writing…" icon={<Icon name="pen" size={14} />}>Rewrite step {x.n}</Submit></form>
                  </div>
                </>
              )}
              <div className={u.pairs}>
                <form action={A.stepAction}><Hidden id={l.id} op="replied" /><Submit small kind="ghost" pending="Saving…">They replied</Submit></form>
                <form action={A.stepAction}><Hidden id={l.id} op="stop" /><Submit small kind="danger" pending="Stopping…">Stop the steps</Submit></form>
              </div>
              {byEmail && <form action={A.leadAction}><Hidden id={l.id} op="optout" /><Submit small kind="ghost" pending="Saving…">Mark opted out</Submit></form>}
            </section>
          )}

          <section className={u.card}>
            <h2>Your notes</h2>
            <form action={A.leadAction} className={u.secForm}>
              <Hidden id={l.id} op="save" />
              <input type="hidden" name="msg" value={l.msg || ''} />
              <textarea className={u.input} name="notes" defaultValue={l.notes || ''} rows={3} placeholder="Only you see these" aria-label="Your notes (only you see these)" />
              <div><Submit small kind="ghost" pending="Saving…">Save notes</Submit></div>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}

export function LeadDetail({ l, st, caseTitle, back }: { l: Row; st: APSettings; caseTitle?: string; back: string }) {
  if (l.kind !== 'Brief from your site') return <StepsDetail l={l} back={back} />;
  const byEmail = l.contact_method === 'email', open = isOpen(l);
  const chan = l.chan ?? st.pitchChan, pick = pickFormat(l);
  const link = httpsOnly(l.contact_url) || httpsOnly(l.source_url);
  return (
    <div className={u.detail}>
      <DetailHead icon="users" tone={u.g3} title={l.name} sub={`${clientKind(l.kind)} · from ${l.source} · fit ${l.fit}%`} back={back}>
        <Tag tone="violet">Client</Tag>
        <Tag>{clientKind(l.kind)}</Tag>
        <Tag tone={byEmail ? 'green' : 'amber'}>{byEmail ? 'Has email' : 'Reach out yourself'}</Tag>
        <Pill v={l.status} />
      </DetailHead>
      <div className={u.detailGrid}>
        <aside className={u.detailSide}>
          <section className={u.card}>
            <h2>{byEmail ? 'Send it' : 'Reach out'}</h2>
            {byEmail && <p className={u.sendTo}>{l.send_state === 'sent' ? `Sent to ${l.contact} · ${when(l.sent_at)}` : `Goes to ${l.contact} with ${ATTACH[pick.fmt]}${caseTitle ? ` and your ${caseTitle} case study` : ''}.`}</p>}
            {!byEmail && <p className={u.why}>No email address was found. Open their page, paste the message, then press I sent it.</p>}
            {l.send_state === 'failed' && l.send_error && <p className={u.sendErr}>Not sent: {l.send_error}</p>}
            {byEmail && open && l.msg && <SetupNote />}
            <div className={u.pairs}>
              {byEmail && open && l.msg && <ResultForm action={A.sendLeadAction} id={l.id} label={`Approve & send to ${l.contact}`} pending="Sending…" icon={<Icon name="check" size={15} />} wide />}
              {!byEmail && link && <a className={`${u.b} ${u.b_primary} ${u.bs}`} href={link} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />Open their page</a>}
              {open && <form action={A.leadAction}><Hidden id={l.id} op="prepare" /><Submit small kind={l.msg ? 'ghost' : 'primary'} pending="Writing…" icon={<Icon name="pen" size={14} />}>{l.msg ? 'Rewrite message' : 'Write a message'}</Submit></form>}
              {!byEmail && open && l.msg && <form action={A.leadAction}><Hidden id={l.id} op="sent" /><Submit small kind="ghost" pending="Saving…" icon={<Icon name="check" size={14} />}>I sent it</Submit></form>}
              {open && <form action={A.leadAction}><Hidden id={l.id} op="skip" /><Submit small kind="danger" pending="Skipping…">Skip</Submit></form>}
              {byEmail && l.status !== 'skipped' && <form action={A.leadAction}><Hidden id={l.id} op="optout" /><Submit small kind="ghost" pending="Saving…">Mark opted out</Submit></form>}
              {byEmail && link && <a className={`${u.b} ${u.b_ghost} ${u.bs}`} href={link} target="_blank" rel="noopener noreferrer"><Icon name="external" size={14} />Source</a>}
            </div>
          </section>
          <section className={u.card}>
            <h2>Why them</h2>
            {l.signal && <p className={u.why}>{l.signal}</p>}
            {l.why ? <p className={u.why}><b>Why them:</b> {l.why}<br /><b>How to approach:</b> {l.approach}</p> : <p className={u.why}>Write a message to see why they fit and how to approach them.</p>}
          </section>
          <PitchCard l={l} />
        </aside>
        <div className={u.detailMain}>
          <section className={u.card}>
            <div className={u.cardHead}><h2>Message</h2>{l.msg && <CopyButton text={l.msg} label="Copy message" />}</div>
            {l.msg ? (
              <form action={A.leadAction} className={u.secForm}>
                <Hidden id={l.id} op="save" />
                <textarea className={u.input} name="msg" defaultValue={l.msg} rows={10} aria-label="Message" />
                {!byEmail && <>
                  <div className={u.q}><b>How to reach them</b><div className={u.chips}>{CHANNELS.map((c, i) => <label key={c.name} className={u.chip}><input type="radio" name="chan" value={i} defaultChecked={chan === i} />{c.short}</label>)}</div><small>{CHANNELS[chan]?.note}</small></div>
                </>}
                <input className={u.input} name="notes" defaultValue={l.notes || ''} placeholder="Your notes (only you see these)" aria-label="Your notes" />
                {open && <div><Submit small pending="Saving…">Save changes</Submit></div>}
              </form>
            ) : <p className={u.why}>Press “Write a message” to draft one for this client.</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
