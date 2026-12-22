# Learning notes for this codebase

These are short pointers. The full lessons live in the **"Rebuilding Noskshade: Next.js + Supabase build log"** doc.
Look for `// LEARN (lesson N):` comments in the code to see where each lesson applies.

## Map of the project

| Path | What it is | Lesson |
|---|---|---|
| `src/app/layout.tsx` | Wraps every page: fonts, SEO tags, nav | 2 |
| `src/components/SiteNav.tsx` | Top nav + mobile tab bar (client component) | 2 |
| `src/app/blog/page.tsx` | Journal list, rendered on the server | 4 |
| `src/app/blog/BlogIndex.tsx` | Filters + search (client component) | 4 |
| `src/app/blog/[slug]/page.tsx` | One article, static + cached | 4 |
| `src/lib/content/` | Where content comes from: local JSON now, Supabase later | 3 |
| `content/*.json` | The local stand-in for the database | 3 |
| `supabase/schema.sql` | Tables, security rules and storage for Supabase | 3 |
| `tools/dc2jsx.py` | One-off tool that converted the old site's markup to JSX | 2 |

## Commands

```bash
npm install        # once, to download the libraries
npm run dev        # local site at http://localhost:3000, updates as you save
npm run build      # the production build Netlify runs
```

## The three ideas to hold onto

1. **Server components by default.** A page runs on the server and sends finished HTML. Only files that start with `'use client'` send JavaScript to the phone.
2. **Content is data.** Pages ask `src/lib/content` for posts; they never know if it came from JSON or Supabase.
3. **Cache, then refresh on demand.** Pages are built once and cached. When you save in the admin, only the pages that changed are rebuilt.

## Services page (lesson 5)

| Path | What it is |
|---|---|
| `content/services.json` | All plans, prices (₦ and $), timelines, add-ons and processes. **Sample figures: replace them.** |
| `src/lib/services.ts` | The estimate maths (timeline + price range) |
| `src/app/services/ServicesClient.tsx` | Plans, consultation, process tabs, onboarding form, live estimate |
| `src/app/services/actions.ts` | Server Action: saves the brief, emails you |
| `src/components/ProjectCta.tsx` | "Want a project like this?" tile, links to `/services?type=…` |

### Turning on email notifications (free)
1. Sign up at resend.com (free plan) and create an API key.
2. In Netlify: Site configuration → Environment variables → add `RESEND_API_KEY` (the key) and `ENQUIRY_EMAIL_TO` (your email).
3. Redeploy. Every brief now arrives in your inbox; replying goes straight to the client.

## Admin (lesson 6)

| Path | What it is |
|---|---|
| `src/app/admin/login` | Sign-in page (email + password, checked by Supabase) |
| `src/app/admin/(panel)/layout.tsx` | Guards every admin page; sidebar |
| `src/app/admin/(panel)/posts` | Posts list and the block editor |
| `src/app/admin/(panel)/services` | Prices, plans, add-ons, contact buttons |
| `src/app/admin/(panel)/enquiries` | Client briefs with status |
| `src/app/admin/actions.ts` | All admin Server Actions (save, delete, upload, status) |
| `src/lib/admin/auth.ts` | Login, cookies, token refresh |
| `src/lib/admin/data.ts` | Reads/writes: Supabase, or local JSON when not connected |

Local admin without Supabase: put `ADMIN_DEV_PASSWORD=something` in `.env.development.local`, run `npm run dev`, open `/admin`.

## Lesson 8: editing case studies from the admin
Designed case studies keep their hand-made layout. The admin saves *overrides* in the `case_studies` table:
title, intro, the "at a glance" text, cover, sharing description and a design-flow gallery. Empty fields keep the
designed text. `LegacyShell` merges the overrides into the page values (`v.cb`, `v.ov`), and the case page adds
`<CaseFlow>` under it. New case studies (`card.custom = true`) use the standard template in `CaseExtras.tsx`, and
`/work/[slug]` builds them on their first visit (`dynamicParams = true`).

## Lesson 9: counting visits without slowing anything down
`components/Track.tsx` sends one small row per page view straight to Supabase (page, source, device, rough country
from the time zone). No cookies, no IP addresses. The admin's Visits page calls `visit_stats()` in the database,
so the sums happen there and the admin never downloads every row. Setup: run `supabase/update-2.sql` once.

## Lesson 10: brief emails with Resend
When `RESEND_API_KEY` and `ENQUIRY_EMAIL_TO` are set in Netlify, every brief is emailed to you with
"Reply in Gmail" and "Reply on WhatsApp" buttons. Resend's test sender (onboarding@resend.dev) can only send to
the email you signed up with, which is exactly what we need.

## Lesson 12: never trust what the browser sends ("mass assignment")
The site's public database key is in every visitor's browser, so anyone can call the database directly and
send extra fields, like `status: "won"` on an enquiry or a made-up date on a visit. Four rules stop that:
1. **Save only allowed fields.** Server Actions rebuild every record from an allow-list (`pickCase` in
   `admin/actions.ts`, the explicit `enquiry` object in `services/actions.ts`). Extra fields are dropped.
2. **Roles live on the server.** Being an admin means a row in the `admins` table, which only you can add
   from the SQL Editor. Nothing a request sends can change it. Also turn off public sign-ups in Supabase.
3. **Fields the public can never set.** The database only lets visitors write `data` on enquiries and five
   fields on page views (`supabase/update-5-security.sql`). Status, dates, ids and roles are filled in by the
   database itself.
4. **Test with an extra field.** `supabase/security-check.sql` tries each trick as a visitor and as a
   signed-in non-admin, then rolls everything back. Every row should say PASS.

## Lesson 14: redirects and sign-in links
Logins hand out something valuable (a reset link, a login code), and they send it to a URL. Two rules keep it safe:
1. **Exact redirect allow-list.** Supabase only sends reset emails that point to the URLs listed in
   Authentication → URL Configuration. List the exact page (`/admin/reset`), no `*`.
2. **Never redirect where the request says.** `/admin/refresh?next=...` uses `safeNext` in
   `lib/admin/sanitize.ts`, which only allows our own `/admin` pages. A link like `?next=//evil.com` goes to
   `/admin` instead. `tests/unit.test.ts` tries the tricks.
If Google or GitHub sign-in is added later, the library's `state` check must stay on: it proves the person
coming back from Google is the same person who started the login.

## Lesson 15: drawing images on the server, and private links
Autopilot draws each client's one-pager and intro card as a picture on the server (`lib/autopilot/pitch-render.tsx`).
1. **ImageResponse** from `next/og` turns a small piece of JSX into a PNG. It understands flexbox only, and reads
   JPEG and PNG pictures (not WebP), so every cover has a JPEG copy. Fonts must be TTF, OTF or WOFF.
2. **A PDF is just the PNG on an A4 page** (`pdf-lib`), so the PDF and the image always match.
3. **Never fetch what a request names.** The server only reads `/assets/...` pictures from your own Netlify sites
   (`safeOrigin` and `imageUrlFor` in `lib/autopilot/pitch.ts`), and checks the first bytes to be sure it's a picture.
4. **A private link is a long random code**, made with `crypto.randomBytes` on the server. The database refuses a
   code set by anyone but the server, the page is `noindex` and never cached, and switching it off removes it at once.

## Lesson 16: a sequence the database can enforce
Step-by-step outreach is only polite if it can't run away. The rules live in the database, not just the code:
1. **One row per email in `ap_sends`, with its step.** A unique index on (company, step) means step 2 can't go twice.
2. **A trigger checks order and spacing.** Step 2 needs step 1 at least 2 days earlier; the daily cap and the
   opt-out list still apply to every step.
3. **Only the server moves a client on.** `seq_step` isn't in your admin login's column list, and a guard trigger
   refuses it from anything but the server key. `security-check.sql` tests 25-29 try to cheat each rule.
