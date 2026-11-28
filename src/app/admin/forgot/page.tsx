'use client';
import { useActionState } from 'react';
import { forgotPasswordAction, type ActionResult } from '../actions';
import s from '../admin.module.css';

export default function Forgot() {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(forgotPasswordAction, null);
  return (
    <main className={s.login}>
      <div className={`${s.card} ${s.loginCard}`}>
        <h1 className={s.h1} style={{ fontSize: 24 }}>Reset your password</h1>
        <p className={s.muted}>Enter your admin email and I&rsquo;ll send you a one-time link.</p>
        {state?.ok ? <p className={`${s.msg} ${s.ok}`} role="status">{state.message}</p> : (
          <form action={action} className={s.stack} style={{ marginTop: 16 }}>
            <label className={s.field}>Email<input className={s.input} name="email" type="email" autoComplete="username" required /></label>
            <button className={s.btn} disabled={pending}>{pending ? 'Sending…' : 'Send reset link'}</button>
          </form>
        )}
        <p style={{ marginTop: 16, textAlign: 'center' }}><a href="/admin/login" style={{ fontSize: 13, fontWeight: 700, color: '#0369a1' }}>Back to sign in</a></p>
      </div>
    </main>
  );
}
