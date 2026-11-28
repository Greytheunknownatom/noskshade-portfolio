import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Terms of use', description: 'The terms for using this site and its price estimates.', alternates: { canonical: '/terms' } };

export default function Terms() {
  return (
    <LegalPage title="Terms of use" updated="26 November 2026">
      <p>By using this site you agree to these terms. They are short on purpose.</p>

      <h2>Estimates are not quotes</h2>
      <p>The timelines and price ranges on the Services page are estimates to help you plan. The real price and schedule are agreed in writing after we discuss your project.</p>

      <h2>The work shown here</h2>
      <p>Case studies show work I designed or built. Where a project belongs to a client, its name, brand and screens belong to them and are shown with care for any confidentiality agreement. Please don&rsquo;t copy designs, text or images from this site without asking.</p>

      <h2>Using the site</h2>
      <p>Please don&rsquo;t try to break, overload or misuse the site or its forms. Messages sent through the forms should be about a real project or question.</p>

      <h2>No guarantee</h2>
      <p>I keep the site accurate and working, but it is provided as it is. Links to other sites are there for convenience; I am not responsible for their content.</p>

      <h2>Contact</h2>
      <p>Questions about these terms are welcome through the <a href="/contact">contact page</a>. See also the <a href="/privacy">privacy policy</a>.</p>
    </LegalPage>
  );
}
