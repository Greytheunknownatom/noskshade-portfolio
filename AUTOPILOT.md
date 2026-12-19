# Autopilot: setup (once)

Autopilot lives at **/admin/autopilot**. It turns your published journal posts and case studies into drafts for LinkedIn, Instagram, X, TikTok, Behance and Dribbble, turns your Services briefs into client leads, and finds jobs from public feeds you add. Nothing posts unless you approve it, or you switch Posting to Automatic.

## 1. Database (2 minutes)
Supabase → SQL Editor → New query → paste `supabase/update-4-autopilot.sql` → Run.

## 2. Secret settings
Add these on your host (Netlify → Site configuration → Environment variables, or Vercel → Settings → Environment Variables), then redeploy once.

| Name | What | Needed for |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → Secret keys → default (starts with `sb_secret_`; older projects: the `service_role` key). Never share it. | scheduled runs |
| `CRON_SECRET` | Any long random text (20+ characters) you make up | scheduled runs |
| `AI_PROVIDER` | `anthropic` or `openai` (leave out for simple templates) | better writing |
| `AI_API_KEY`, `AI_MODEL` | from that provider | better writing |
| `LINKEDIN_TOKEN`, `LINKEDIN_AUTHOR_URN` | LinkedIn developer app | auto-post to LinkedIn |
| `X_TOKEN` | X developer app (user token) | auto-post to X |
| `IG_TOKEN`, `IG_USER_ID` | Instagram professional account via Meta | auto-post to Instagram |

Without a platform token Autopilot still writes the post and you press Copy and post it yourself. TikTok, Behance and Dribbble are always copy-and-post.

## 3. Three runs a day (free, uses GitHub not Netlify credits)
GitHub repo → Settings → Secrets and variables → Actions → New secret:
- `AUTOPILOT_URL` = your site address, e.g. `https://thenoskshade.netlify.app`
- `CRON_SECRET` = the same text you used above

The workflow `.github/workflows/autopilot.yml` then runs at 06:00, 12:00 and 18:00 Abuja time. Test it from the Actions tab → Autopilot → Run workflow.

## How the pieces connect
- Content: `src/lib/autopilot/content.ts` reads the same published posts and case studies your site shows.
- Brain: `src/lib/autopilot/engine.ts` (draft, approve, publish, scan).
- Page: `src/app/admin/(panel)/autopilot/`.
- Scheduled entry point: `src/app/api/autopilot/run/route.ts` (locked by `CRON_SECRET`).

## Applying and pitching by email (update 16)
**What Approve does now**
- **Jobs that list an email address:** Approve sends your cover letter, your CV (PDF attached) and your portfolio link from your Gmail, then marks the job Applied.
- **Jobs that use a website form:** they're under **Apply yourself**. “Write cover letter & answers” prepares the letter and the form answers, each with a Copy button. Press Open application, paste, upload your CV (Download CV), submit, then press **I applied**. Questions about visas, diversity, or any “I confirm” box are left for you.
- **Clients with an email address:** Approve sends the pitch (or your reply to their brief) with your portfolio link and the closest case study. No CV.
- **Clients without one:** under **Reach out yourself**, with the message ready to copy.

**Limits the database enforces** (not just the page): 20 job emails, 20 brief replies and 10 cold pitches per 24 hours; one cold pitch per company, ever; an address marked “opted out” is never emailed. Cold pitches carry a one-line way out and your postal address, and don't send until that address is in Settings → Jobs.

### One-time setup (about 15 minutes)
1. **Database:** Supabase → SQL Editor → New query → paste `supabase/update-16-autopilot-apply.sql` → Run. Then paste `supabase/security-check.sql` → Run: every row should say PASS.
2. **Your CV:** Supabase → Storage → `private-docs` → Upload file → your CV PDF, named exactly `cv.pdf`. (The bucket is private: only you, signed in, and the server can read it.)
3. **Gmail permission (send only):**
   1. Go to console.cloud.google.com → create a project called “Noskshade Autopilot”.
   2. APIs & Services → Library → search **Gmail API** → Enable.
   3. APIs & Services → OAuth consent screen → External → app name “Noskshade Autopilot”, your email as support and developer contact → Save. Under Scopes add only `https://www.googleapis.com/auth/gmail.send`. Then press **Publish app** (in “Testing”, Google cancels the token every 7 days). Google will show you an “unverified app” warning when you sign in; that's expected for your own private app.
   4. APIs & Services → Credentials → Create credentials → OAuth client ID → Web application → Authorized redirect URI: `https://developers.google.com/oauthplayground` → Create. Copy the client ID and client secret.
   5. Open developers.google.com/oauthplayground → gear icon → tick “Use your own OAuth credentials” → paste the ID and secret. In Step 1 type `https://www.googleapis.com/auth/gmail.send` → Authorize APIs → sign in as thenoskshade@gmail.com → Allow. In Step 2 press “Exchange authorization code for tokens” and copy the **refresh token**.
   6. Back in Credentials, open the client and delete the playground redirect URI (it's no longer needed; build rule 10e).
4. **Netlify:** Site configuration → Environment variables → add `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, scoped to **Production** only (so previews can never send), and check `SUPABASE_SERVICE_ROLE_KEY` is there. Redeploy once.
5. **Settings → Jobs:** fill in salary expectation, notice period and your postal address for cold pitches.

**If the Gmail token leaks:** Google Cloud → Credentials → reset the client secret, make a new refresh token (step 3.5), and replace both in Netlify.
**Better letters:** with `AI_PROVIDER` and `AI_API_KEY` set (spend cap first), cover letters, answers and pitches are written for each role and company. Without them, the templates still name the role, the company and the skills the job asks for.

## Jobs vs clients, job pages and fuller form answers (update 17)
- **Jobs** are openings (full-time or contract), remote and open to Nigeria only. Roles that are hybrid, on-site, or limited to US, Canada, UK or EU residents or citizens are left out when Autopilot searches. Saved ones that fail the rule can be hidden with one button on the Jobs tab (they go to Done as Skipped; nothing is deleted).
- **Clients** are people or companies who might hire you for a project: briefs from your site, newly funded startups and your own feeds. Contract roles moved to Jobs.
- **Lists** are short rows with filters (To do, Send by email, Apply yourself / Reach out yourself, Done). Each row opens its own page; Back returns you to the same spot.
- **Form answers:** Autopilot follows the apply link, reads the questions when the form is on Greenhouse, and writes about 25 answers for every form job. On the job's page, paste any question it missed and press “Answer these”.
- **Your facts:** Settings → Jobs has “AI tools you use” and “Your background”. Autopilot never names an AI tool you didn't write there.
- **Database:** run `supabase/update-17-jobs-vs-clients.sql` once, right after this code is live (it moves contract roles from Clients to Jobs).

## One-pagers, intro cards and pitch links (update 18)
- **What each client gets** is picked by who they are, and the client's page says why: a brief with an email gets the **one-pager** (A4 PDF with your reply); a brief without an email gets a **pitch page link**; a founder who just raised, or a feed lead, gets the **intro card** (one 1080 x 1350 image). Change it on the client's page under “What they get”; Auto puts the rule back.
- **The words** come from your facts only: the start of the message you approved (never your private “why them” notes), your three closest case studies with their real pictures, the 5D process from your Services page, and your email, portfolio and LinkedIn.
- **Approve & send** attaches the PDF or the card. For the pitch-page format the email carries the link instead. If a picture can't be read, the email still goes without a file.
- **For DMs:** the client's page has a preview and download buttons (PDF, or PNG for the card and one-pager).
- **Pitch links** look like `/p/` plus a 32-character code, made by the server. Switch one off and the page is gone at once. Search engines are told never to list them.
- **Database:** run `supabase/update-18-pitch-links.sql` once (safe before or after the code is live, and safe to run again). It also gives the server key read-only access to posts, case studies and briefs, which the 3-a-day runs need: without it they fail with “permission denied” on case_studies.
- **Pictures:** each case-study cover has a JPEG copy next to it (`.jpg` beside the `.webp`), because the renderer reads JPEG and PNG only. Add one for a new case study's cover. This also fixes the link-preview pictures of the built-in case studies, which pointed at JPEG files that didn't exist.
