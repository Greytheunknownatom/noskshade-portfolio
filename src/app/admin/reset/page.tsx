'use client';
// The reset link from the email lands here with a one-time token in the address (after the #).
// The browser sends the new password straight to Supabase with that token; the token is then discarded.
import { useEffect, useState } from 'react';
import s from '../admin.module.css';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export default function Reset() {
  const [token, setToken] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    if (h.get('type') === 'recovery' && h.get('access_token')) setToken(h.get('access_token'));
    else setMsg({ ok: false, text: h.get('error_description') || 'This reset link is missing or has expired. Ask for a new one.' });
    history.replaceState(null, '', window.location.pathname); // remove the token from the address bar
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), p1 = String(f.get('p1')), p2 = String(f.get('p2'));
    if (p1.length < 10) return setMsg({ ok: false, text: 'Use at least 10 characters.' });
    if (p1 !== p2) return setMsg({ ok: false, text: 'The two passwords don’t match.' });
    setBusy(true);
    const res = await fetch(`${url}/auth/v1/user`, { method: 'PUT', headers: { apikey: key!, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: p1 }) }).catch(() => null);
    setBusy(false);
    if (res?.ok) { setToken(null); setMsg({ ok: true, text: 'Password changed. You can sign in now.' }); }
    else setMsg({ ok: false, text: 'That didn’t work. The link may have expired; ask for a new one.' });
  }
  return (
    <main className={s.login}>
      <div className={`${s.card} ${s.loginCard}`}>
        <h1 className={s.h1} style={{ fontSize: 24 }}>Choose a new password</h1>
        {token && (
          <form onSubmit={submit} className={s.stack} style={{ marginTop: 16 }}>
            <label className={s.field}>New password<input className={s.input} name="p1" type="password" autoComplete="new-password" minLength={10} required /></label>
            <label className={s.field}>Type it again<input className={s.input} name="p2" type="password" autoComplete="new-password" required /></label>
            <button className={s.btn} disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
          </form>
        )}
        {msg && <p className={`${s.msg} ${msg.ok ? s.ok : s.err}`} role="status" style={{ marginTop: 14 }}>{msg.text}</p>}
        <p style={{ marginTop: 16, textAlign: 'center' }}><a href={msg?.ok ? '/admin/login' : '/admin/forgot'} style={{ fontSize: 13, fontWeight: 700, color: '#0369a1' }}>{msg?.ok ? 'Sign in' : 'Ask for a new link'}</a></p>
      </div>
    </main>
  );
}
