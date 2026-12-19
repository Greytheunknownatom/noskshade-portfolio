import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { publicPitch } from '@/lib/autopilot/pitch-server';
import { validToken } from '@/lib/autopilot/pitch';
import s from './pitch.module.css';

// LEARN (pitch pages): a private page made for one client, at /p/<32-character code>. The code is made by the
// server and can't be guessed. The page only shows while you keep the link switched on in the admin; switch it
// off and the same address shows "Page not found" straight away (nothing here is cached). It shows the same
// facts as the one-pager: your message, three case studies, your 5D process and how to reach you.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const d = validToken(token) ? await publicPitch(token) : null;
  return {
    title: d ? `Prepared for ${d.company}` : 'Page not found',
    robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
    openGraph: d ? { title: `Product design for ${d.company}`, description: 'Prepared by Philip Nosike, Product Designer' } : undefined,
  };
}

export default async function PitchPage({ params }: Props) {
  const { token } = await params;
  if (!validToken(token)) notFound();
  const d = await publicPitch(token);
  if (!d) notFound();
  const email = d.contact.email;
  return (
    <main className={s.page}>
      <header className={s.top}>
        <a className={s.brand} href={`https://${d.contact.site}`}>NOSKSHADE</a>
        <span className={s.for}>Prepared for {d.company} · {d.date}</span>
      </header>

      <section className={s.hero}>
        <h1>Product design for {d.company}</h1>
        <p>{d.intro}</p>
        <div className={s.pair}>
          {email && <a className={`${s.btn} ${s.primary}`} href={`mailto:${email}?subject=${encodeURIComponent(`About the page for ${d.company}`)}`}>Email me</a>}
          <a className={s.btn} href={`https://${d.contact.site}`} target="_blank" rel="noopener">See my portfolio</a>
        </div>
      </section>

      <section aria-labelledby="work">
        <h2 id="work" className={s.label}>Work closest to yours</h2>
        <div className={s.cases}>
          {d.cases.map((c, i) => (
            <a key={c.slug} className={`${s.case} ${i === 0 ? s.lead : ''}`} href={c.url} target="_blank" rel="noopener">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.image} alt={`${c.title}: ${c.kind}`} loading={i === 0 ? 'eager' : 'lazy'} decoding="async" />
              <span className={s.caseText}>
                <b>{c.title}</b>
                <small>{c.kind}</small>
                <span>{c.description}</span>
                <em>Read the case study</em>
              </span>
            </a>
          ))}
        </div>
      </section>

      <section aria-labelledby="how" className={s.how}>
        <h2 id="how" className={s.label}>How we’d work</h2>
        <ol>
          {d.steps.map((st) => <li key={st.name}><b>{st.name}</b><span>{st.desc}</span></li>)}
        </ol>
      </section>

      <footer className={s.foot}>
        <div><b>{d.who}</b><span>{[d.contact.site, email, d.contact.linkedin].filter(Boolean).join(' · ')}</span></div>
        <div className={s.pair}>
          {email && <a className={`${s.btn} ${s.light}`} href={`mailto:${email}`}>Email me</a>}
          {d.contact.linkedin && <a className={`${s.btn} ${s.ghostLight}`} href={`https://${d.contact.linkedin}`} target="_blank" rel="noopener">LinkedIn</a>}
        </div>
      </footer>
    </main>
  );
}
