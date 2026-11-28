# Build rules

The rules every Noskshade build follows before it's called done, with the reason for each.
Applies to every app, site and tool, new or old. If a rule doesn't fit a build, write down why.

## 1. Data and security
| Rule | Why |
|---|---|
| Never save a request straight into the database. Copy only the fields a user may edit, with a type and length limit. | Anyone can add extra fields to a request (`"role":"admin"`, `"status":"paid"`). If the code saves the whole body, they just promoted themselves. This is called mass assignment. |
| Set roles on the server. Every new user starts as a normal user; only an existing admin can change that. | If the browser decides who is an admin, the browser can lie. |
| Keep a list of fields users can never set: role, isAdmin, plan, user ID, status, created_at, prices. Enforce it in the database too (column grants, row-level security). | A second wall: even if a code path forgets the allow-list, the database refuses. |
| Check auth on every endpoint and Server Action, not just on the page. | Hidden buttons aren't security; anyone can call the endpoint directly. |
| Test every endpoint with an extra privileged field and confirm the account is still a normal user. Keep the test (e.g. `security-check.sql`). | Proves the rules above actually hold, and keeps proving it after every change. |
| Ask the AI: "Which of my endpoints save the entire request body?" | A fast audit of the most common mistake in AI-written code. |
| Add rate limiting to forms, logins and anything that sends email or costs money. | Stops spam, password guessing and surprise bills. |
| Keep secrets out of the repo; rotate any key that leaked. | A key in Git or a screenshot is public forever. Rotating makes the leaked copy useless. |
| Run a dependency audit (`npm audit`) in CI. | Most attacks use known holes in packages you didn't write. |

### Sign-in with Google, GitHub and other OAuth providers
| Rule | Why |
|---|---|
| Use an exact redirect allow-list: list the full callback URLs (`https://site.com/auth/callback`), no wildcards, no `http://` in production. Same in Supabase → Auth → URL Configuration. | The login code or token is sent to the redirect URL. With a wildcard, an attacker can point it at a page they control and receive your user's login. |
| Never trust the request: the redirect target, "next page", role and email-verified flag come from your config or the provider's verified token, never from a query string or form field. Only redirect to your own paths. | Otherwise `?next=https://evil.com` turns your login into a phishing link that looks like your site (an open redirect). |
| Use a `state` parameter (and PKCE for apps without a server secret). Check it matches when the provider sends the user back. Supabase and Auth libraries do this; don't turn it off or hand-roll the flow. | Without it, an attacker can finish a login in your user's browser with the attacker's account (login CSRF), so the user's data lands in the attacker's account. |
| Test it yourself: change `redirect_uri` to another site, delete or change `state`, reuse an old code, try `?next=//evil.com`. Every one must fail. Keep these as tests. | Proves the settings actually hold, not just that you think they do. |
| Review the provider settings (Google Cloud console, GitHub OAuth app): only the callbacks you use, minimum scopes, app name and logo correct, client secret only in env vars, old test URLs removed. | Leftover localhost or preview callbacks and extra scopes are open doors. Asking for less access also makes users trust the consent screen. |

## 2. AI features
| Rule | Why |
|---|---|
| Write evals: a fixed set of inputs with the answers you expect, run after every prompt or model change. | AI output drifts. Evals catch a worse answer before users do. |
| Test for prompt injection: feed it text that says "ignore your instructions". Treat model output as untrusted. | Any text the AI reads (a web page, a feed, a user message) can try to take control of it. |
| Add a fallback for when the model API is down (a simpler model, a template, or a clear message). | Providers have outages; the app shouldn't break with them. |
| Handle token limits: trim long inputs, cap output length, show a clear error. | Long inputs fail silently or cost a lot. |
| Set a spend cap with the AI provider before adding the key. | One bug in a loop can spend a month's budget in an hour. |

## 3. Testing and shipping
| Rule | Why |
|---|---|
| CI/CD: every push runs types, tests and a build automatically. | Mistakes are caught on GitHub, not by visitors. |
| Unit tests for logic (prices, permissions, parsing). | Small, fast checks that the maths and rules are right. |
| Smoke tests: open the main pages and key flows in a real browser. | Confirms the site actually works after a build. |
| Regression tests: every fixed bug gets a test. | A bug fixed once should never come back. |
| A staging environment (a branch preview) before production. | Try changes on a real URL without risking the live site. |
| A rollback plan for bad deploys, written down. | When something breaks at night you follow steps, not panic. |
| Test on multiple devices and on slow networks (throttle to "Slow 4G"). | Most of your users are on phones, many on weak connections. |

## 4. Reliability and monitoring
| Rule | Why |
|---|---|
| Error tracking and logging for server errors. | You can't fix what you never see. |
| Uptime monitoring with alerts. | Find out the site is down before a client tells you. |
| Performance monitoring (page speed, Core Web Vitals). | Slow pages lose visitors and rank lower. |
| Analytics that respect privacy. | Know which work people actually look at. |
| Alerting: errors, downtime and usage limits email you. | Problems reach you without you checking dashboards. |
| Spend caps and billing alerts on every paid service. | No surprise bills. |
| Back up the database, and actually test a restore. | A backup you've never restored is a hope, not a backup. |

## 5. Product quality
| Rule | Why |
|---|---|
| Real 404, 500, empty and loading states. | Dead ends and blank screens make a product feel broken. |
| Make it accessible (contrast, labels, keyboard, screen readers). | More people can use it, and it's often a legal requirement. |
| Validate SEO and AEO: sitemap, robots.txt, structured data, titles and descriptions. | So search engines and AI answer engines can find and describe the work. |
| OG images and a favicon. | Links look trustworthy when shared on WhatsApp, LinkedIn and X. |
| Optimise images (WebP/AVIF, right size, lazy loading). | Images are usually the heaviest part of a page. |
| Set up caching. | Fast repeat visits and lower hosting costs. |
| Use real photos and real content, never illustrated stand-ins or lorem ipsum. | Placeholder imagery makes work look AI-made and unfinished. |

## 6. Accounts, privacy and email
| Rule | Why |
|---|---|
| Password reset works (test it). | The first thing a locked-out user tries. |
| Email verification works, if there are public sign-ups (otherwise turn sign-ups off). | Stops fake accounts and typos locking people out. |
| Let users delete their account and data. | Required by data laws (Nigeria's NDPA, GDPR) and basic respect. |
| A privacy policy and terms. | Says what you collect and why; required when you collect personal data. |
| Cookie consent only if you use non-essential cookies or trackers; better, don't use them. | Consent banners are required for tracking; no tracking means no banner. |
| Custom domain with SSL. | Looks professional, and HTTPS is required for trust and SEO. |
| Email authentication: SPF, DKIM and DMARC on your domain. | Your emails land in inboxes instead of spam, and nobody can fake your address. |

## 7. Handover
| Rule | Why |
|---|---|
| A README so future you knows how it works: run, test, ship, roll back, restore, secrets. | In three months you won't remember. Neither will a client's developer. |
| Git history in the owner's name, no tool attribution. | The work and the history belong to the owner. |
