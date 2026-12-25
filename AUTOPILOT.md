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

## Step-by-step client outreach, job contacts and email-apply jobs (update 19)
- **Clients you found** (funding news, your feeds) get four short steps instead of one pitch: 1 a first hello about their news, 2 three things measured on their own website, 3 your intro card (smaller startups) or one-pager (raised $50M or more) with one small offer from your Services page, 4 a last friendly note. Days 0, 3, 7 and 14, never closer than 2 days.
- **Nothing goes on its own.** Each step is a draft. With an email address, Approve & send sends it from your Gmail in the same thread; without one, copy the short message to LinkedIn or X and press “I sent it myself”. Scheduled runs only write the next step's draft when it's due.
- **The steps stop** when you press “They replied”, “Stop the steps” or “Mark opted out”. Autopilot can't read your inbox (it only has permission to send), so a reply has to be marked by you.
- **Database rules** (update 19): one cold email per step per company, in order, at least 2 days apart, still at most 10 cold emails a day and never to an address that opted out. Only the server moves a client to the next step.
- **Briefs from your site** still get one reply, as before.
- **Jobs: a person to follow up with.** Each job page shows the person named in the post, if any, or one-tap LinkedIn searches for the design lead and recruiter, plus a 3-line note with your closest case study. Autopilot never guesses an email and can't read LinkedIn itself.
- **Jobs: Hacker News “Who is hiring”.** Read every 12 hours. Only remote design posts open to Nigeria are kept; posts that give an email to apply go out from your Gmail on Approve.
- **Database:** run `supabase/update-19-outreach-steps.sql` once, right after this code is live.

## Posting by hand, post categories and Deleted posts (update 20)

- **Approve, then Post.** Approving a post never publishes it. It moves to "Approved, not posted yet" with a
  **Post on <network>** button. Post copies the text, saves the picture where the app needs one (Instagram,
  Behance, Dribbble), and opens that network's post box in a new tab. LinkedIn and X fill the text in for you;
  the others need it pasted. After posting, press **I posted it**.
- **Categories** on the Posts tab: Needs your OK, Approved not posted, Posted, Deleted.
- **Deleted** posts stay 30 days and can be restored. Autopilot emails you (from your Gmail, to your contact
  address) 7 days and 3 days before one goes, then the scheduled run removes it. Deleting a posted one only
  removes it from this list, not from the network.
- **Run once:** `supabase/update-20-deleted-posts.sql` in Supabase → SQL Editor. It adds the two columns,
  stamps the delete time in the database (no backdating) and keeps the reminder record server-only.
  Security checks 30–32 cover it.
- **What they get** on a client page: pick the format first; the preview and downloads follow your pick at
  once, and "Use this format" saves it.

## Wider job reach, Opportunities and client briefs (update 22)

Run `supabase/update-22-opportunities-and-reach.sql` in Supabase → SQL Editor **before** this code goes live. It adds
the `track` column (design job or Opportunity), switches We Work Remotely off and Graphic / motion roles off. Then run
`supabase/security-check.sql`: rows 33-36 check that your admin login can't move a job between lists.

- **More boards:** Real Work From Anywhere (work-from-any-country jobs only), Working Nomads, and Jooble (optional).
  We Work Remotely is off by default: it now asks for a paid Pro plan to apply to more than a few jobs.
- **Much wider, no keys needed:** Himalayas now reads 2 pages for each of about 25 search phrases (8 phrases a run,
  rotating, so every phrase is used across a few runs); Jobicy and Remote OK search more tags; the monthly Hacker News
  "Seeking freelancer" thread adds contract work; and any company careers page (Greenhouse, Lever, Ashby) that a job
  post links to is read as a whole board on later runs (up to 80 companies, 12 a run, each every 12 hours).
  Three careers pages are built in as boards too: Jobgether (remote jobs it posts for many companies, many open to
  Africa), Remote.com and GitLab.
  Listings that only say "Remote" are kept and marked "See listing" (switch off in Settings → Jobs).
- **Better fit:** graphic, motion and social roles are their own group (off by default). Engineering "design" roles
  (aerospace, automotive, CAD) are dropped. Match % favours product design, your fields (fintech, edtech, dashboards)
  and lowers staff/principal/director titles. Settings → Jobs shows, per board, how many jobs it had last time and
  how many were kept, so you can switch off boards that give you nothing.
- **Opportunities tab:** paid beginner software roles (internships, apprenticeships, fellowships, junior), checked
  every 6 hours, plus verified programs (Outreachy, Google Summer of Code, LFX Mentorship). Unpaid roles are dropped.
- **Clients:** each found client shows "Should you reach out?": why them, what they likely need, how to pitch,
  how to reach them, when to skip, and where it stands. Hardware-only news (low fit) isn't added. News is now read
  from TechCrunch, TechCabal, Techpoint Africa, Disrupt Africa, Crunchbase News, EU-Startups and Tech.eu.

### Jooble (optional, free)
1. Open https://jooble.org/api/about, fill in the form and wait for the key by email (check spam).
2. Netlify → Site configuration → Environment variables → Add `JOOBLE_API_KEY` (Production only, mark it secret).
   If your key is for a country site such as ng.jooble.org, also add `JOOBLE_HOST` = `ng.jooble.org`.
The free key allows about 100 searches a day; Autopilot uses at most 6 per run and reads Jooble every 8 hours.
