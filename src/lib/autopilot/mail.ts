// LEARN (sending email from your Gmail): Google never gives this site your password. Once, you allow a small
// "send email only" permission (the gmail.send scope) and Google gives back a REFRESH token. It lives in Netlify
// as a secret. Each time Autopilot sends, it swaps that refresh token for a short-lived access token and asks
// Gmail to send one message. It can't read, delete or search your mail: that permission was never asked for.
//
// This file has no 'server-only' import so the tests can check the message builder, but nothing in the
// browser imports it, and the secrets it reads only exist on the server.

export const gmailReady = () => !!(process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET && process.env.GMAIL_REFRESH_TOKEN);

/** A strict email check: one address, no spaces, no display name, nothing that could add a second header. */
export function validEmail(v: unknown): v is string {
  const s = String(v ?? '');
  return s.length <= 254 && /^[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63})*\.[a-z]{2,24}$/i.test(s);
}

/** Header values can't contain line breaks: a line break would let text add its own headers (like Bcc). */
export const cleanHeader = (v: string, max = 250) => String(v || '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, max);

const b64 = (s: string | Uint8Array) => Buffer.from(s as never).toString('base64');
const wrap = (s: string) => s.replace(/.{1,76}/g, '$&\r\n').trimEnd();
const encodeWord = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);

export interface Mail { to: string; subject: string; text: string; from?: string; replyTo?: string; attachment?: { name: string; bytes: Uint8Array; type?: 'application/pdf' | 'image/png' }; threadId?: string }

/** Builds the raw email (MIME) that Gmail sends. Plain text, plus one attachment when given: your CV or a client
 *  one-pager (PDF), or an intro card (PNG). Only those two kinds of file can be attached. */
export function buildMime(m: Mail, boundary = 'nk_' + Math.random().toString(36).slice(2)): string {
  if (!validEmail(m.to)) throw new Error('That email address doesn’t look right, so nothing was sent.');
  const head = [
    ...(m.from ? [`From: ${cleanHeader(m.from)}`] : []),
    `To: ${m.to}`,
    ...(m.replyTo && validEmail(m.replyTo) ? [`Reply-To: ${m.replyTo}`] : []),
    `Subject: ${encodeWord(cleanHeader(m.subject, 200))}`,
    'MIME-Version: 1.0',
  ];
  const body = ['Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', wrap(b64(m.text.replace(/\r?\n/g, '\r\n')))];
  if (!m.attachment) return [...head, ...body].join('\r\n');
  const type = m.attachment.type === 'image/png' ? 'image/png' : 'application/pdf';
  const name = cleanHeader(m.attachment.name, 80).replace(/["\\]/g, '') || (type === 'image/png' ? 'attachment.png' : 'attachment.pdf');
  return [
    ...head,
    `Content-Type: multipart/mixed; boundary="${boundary}"`, '',
    `--${boundary}`, ...body, '',
    `--${boundary}`,
    `Content-Type: ${type}; name="${name}"`,
    `Content-Disposition: attachment; filename="${name}"`,
    'Content-Transfer-Encoding: base64', '',
    wrap(b64(m.attachment.bytes)), '',
    `--${boundary}--`, '',
  ].join('\r\n');
}

async function accessToken(): Promise<string> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', signal: AbortSignal.timeout(15_000),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GMAIL_CLIENT_ID || '', client_secret: process.env.GMAIL_CLIENT_SECRET || '',
      refresh_token: process.env.GMAIL_REFRESH_TOKEN || '', grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) throw new Error(`Gmail sign-in failed (${res.status}). The Gmail token may have expired: make a new one (see AUTOPILOT.md).`);
  return (await res.json()).access_token;
}

/** Sends one email from your Gmail. Returns Gmail's message id and conversation (thread) id. A later outreach
 *  step passes the earlier thread id, so your Sent folder keeps the steps together. */
export async function sendMailThread(m: Mail): Promise<{ id: string; threadId: string }> {
  if (!gmailReady()) throw new Error('Email sending isn’t set up yet. Add the three Gmail settings in Netlify (see AUTOPILOT.md).');
  const raw = Buffer.from(buildMime(m)).toString('base64url');
  const threadId = m.threadId && /^[a-f0-9]{8,32}$/i.test(m.threadId) ? m.threadId : undefined;
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST', signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(threadId ? { raw, threadId } : { raw }),
  });
  const text = await res.text();
  if (!res.ok) { console.error('Gmail send failed', res.status, text.slice(0, 300)); throw new Error(`Gmail didn’t send it (${res.status}).`); }
  const j = JSON.parse(text);
  return { id: String(j.id || ''), threadId: String(j.threadId || '') };
}

/** Sends one email from your Gmail. Returns Gmail's message id. */
export async function sendMail(m: Mail): Promise<string> {
  return (await sendMailThread(m)).id;
}
