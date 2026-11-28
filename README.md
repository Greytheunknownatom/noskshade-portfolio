# Noskshade portfolio

Philip Nosike's portfolio and studio site: Next.js on Netlify, content in Supabase, a private admin at `/admin`.
`LEARN.md` explains how every part works. This file is the runbook: how to run, test, ship, roll back and recover.

## Run it on your computer
```bash
npm install
npm run dev            # http://localhost:3000 (admin password for local mode is in .env.development.local)
```

## Check before shipping
```bash
npm run typecheck      # types
npm test               # unit tests (prices, allow-lists, story mode)
npm run audit          # known security problems in dependencies
npm run build && npm run test:smoke   # pages, 404, SEO, admin lock, accessibility
```
GitHub runs all of these on every push (`.github/workflows/ci.yml`). A red cross on a commit means don't ship it.

## Ship
1. Work on a branch, e.g. `git checkout -b staging`. Netlify builds a **free preview** of every branch and pull request
   (Netlify → Site configuration → Build & deploy → Branch deploys → "All"). Check the preview link.
2. Merge into `main`. That triggers the one production deploy (15 credits). Batch changes; don't push every small fix.

## Roll back a bad deploy (1 minute)
Netlify → Deploys → click the last good deploy → **Publish deploy**. The site switches back instantly and it's free.
Then fix the problem on a branch and ship again. Database changes are not rolled back by this; see Restore.

## Secrets
- Real secrets live only in Netlify environment variables and GitHub repository secrets, never in the code.
  `.env*.local` files are ignored by Git.
- Public by design: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Row-level security protects the data.
- Secret: `RESEND_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `AI_API_KEY`, platform tokens, `SUPABASE_DB_URL`, `BACKUP_PASSPHRASE`.
- **If a secret leaks** (pasted in a chat, a screenshot, committed): make a new one at the provider, delete the old one,
  update Netlify/GitHub, redeploy. Supabase → Project Settings → API Keys (secret keys can be rolled); database password:
  Project Settings → Database → Reset password; Resend → API Keys → delete and create.

## Spend caps and billing alerts
- Netlify free: hard cap, sites pause when credits run out. Usage alerts at 50/75/100% go to your email.
- Supabase free: no charges; watch Project → Usage.
- Resend free: 100 emails a day, then sending stops (no charges).
- AI provider (Autopilot): set a monthly spend limit in the provider's billing settings before adding the key.

## Backups and restore
`.github/workflows/backup.yml` makes an encrypted backup every night (kept 30 days).
Setup once: GitHub repo → Settings → Secrets and variables → Actions → add `SUPABASE_DB_URL` (Supabase → Connect →
Session pooler string, password filled in) and `BACKUP_PASSPHRASE`. Then Actions → Backup → Run workflow.

**Test a restore** (do it once now, then every few months): create a free scratch Supabase project, then
```bash
gpg -d noskshade-YYYY-MM-DD.dump.gpg > backup.dump          # asks for BACKUP_PASSPHRASE
pg_restore --no-owner --no-privileges -d "<scratch project connection string>" backup.dump
```
Open the scratch project's Table Editor and check posts, case studies and enquiries are there. Delete the scratch project.

## Monitoring
- **Uptime:** `.github/workflows/uptime.yml` checks the site every 3 hours and emails you if it's down. For 5-minute
  checks add a free monitor at uptimerobot.com for `https://thenoskshade.netlify.app`.
- **Errors and logs:** Netlify → Logs & metrics → Functions shows server errors (every failure is logged with `console.error`).
- **Visits and performance:** `/admin/visits`. For page speed, run PageSpeed Insights on the homepage after big changes.

## Domain, SSL and email
When you buy a domain: Netlify → Domain management → Add a domain, follow the DNS steps; SSL is automatic.
For brief emails from your own domain: Resend → Domains → Add, then add the SPF, DKIM and DMARC records it shows to your DNS.
A safe starting DMARC record: `v=DMARC1; p=none; rua=mailto:<your email>`; move to `p=quarantine` after a few clean weeks.

## Sign-in settings (Supabase Auth)
Authentication → URL Configuration: Site URL `https://thenoskshade.netlify.app`; Redirect URLs exactly
`https://thenoskshade.netlify.app/admin/reset` (add your custom domain's version when you have one). No `*` wildcards,
no localhost. Authentication → Sign In / Providers: sign-ups off; Google/GitHub off unless you add them (then follow
the OAuth rules in `BUILD-RULES.md`).

## Security checks
Run `supabase/security-check.sql` in the SQL Editor after any database change. Every row must say PASS.
Rules for all code: see `BUILD-RULES.md`.
