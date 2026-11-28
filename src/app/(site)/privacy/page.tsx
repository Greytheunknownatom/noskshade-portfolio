import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Privacy policy', description: 'What this site collects, why, and how to have it deleted.', alternates: { canonical: '/privacy' } };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="26 November 2026">
      <p>This is the portfolio and studio site of Philip Nosike (Noskshade), a product designer based in Abuja, Nigeria. I collect as little as I can, I never sell it, and you can ask me to delete it at any time.</p>

      <h2>When you send a brief</h2>
      <p>The Services form asks for your name and email, and optionally your phone or WhatsApp number, company, budget, start date and a message, plus the options you picked for the estimate. I use this only to reply to you and discuss your project.</p>
      <ul>
        <li>It is stored in my database (Supabase), which only I can read.</li>
        <li>A copy is emailed to me through Resend so I can reply quickly.</li>
        <li>I keep it while we are talking or working together. Ask and I will delete it.</li>
      </ul>

      <h2>Visit statistics</h2>
      <p>To see which pages are useful, the site records each page view: the page, the site you came from, whether you use a phone or a computer, and a rough country worked out from your time zone. A random number kept only for your current browser tab lets me count visits without knowing who you are.</p>
      <ul>
        <li>No cookies, no advertising or tracking tools, and no IP addresses are stored.</li>
        <li>I can&rsquo;t tell who you are from these numbers.</li>
      </ul>

      <h2>Your rights</h2>
      <p>Under the Nigeria Data Protection Act 2023 and similar laws, you can ask to see the information I hold about you, correct it or have it deleted. Message me through the <a href="/contact">contact page</a> and I will do it within 30 days, usually much sooner.</p>

      <h2>Where it is stored</h2>
      <p>The site runs on Netlify and the database on Supabase. Both protect data in transit with encryption (HTTPS). Only I have admin access.</p>

      <h2>Changes</h2>
      <p>If this policy changes, the date at the top changes with it.</p>
    </LegalPage>
  );
}
