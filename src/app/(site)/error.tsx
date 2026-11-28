'use client';
import { useEffect } from 'react';
import StatusPage from '@/components/StatusPage';

// Shown when a page fails to load. The error is logged so it shows up in the host's function logs.
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error('Page error', error.digest ?? '', error.message); }, [error]);
  return (
    <StatusPage code="500" title="Something went wrong on my side" text="The page didn’t load. Try again, or message me and I’ll fix it."
      action={<button onClick={reset} style={{ height: 46, padding: '0 22px', borderRadius: 50, border: '1.5px solid rgba(0,0,0,0.1)', background: '#fff', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>Try again</button>} />
  );
}
