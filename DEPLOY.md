# Put the checklist tool online (Vercel)

This deploys **only the QA tool** in this folder as its own Vercel project. It is separate from every client website (e.g. robert-muir has its own repo and Vercel project). Client files (`COB/`, `audit/`, `checklist-runner/reports/`, any PDF/DOCX) are excluded by `.vercelignore` and are never uploaded.

## What works online

| Online (Vercel) | Only on a team PC (`Start Checklist.bat` / `qa.js`) |
|---|---|
| Check a page or a few pages by **Vercel or Live link** | Local links (127.0.0.1) |
| Live-site comparison, checklist status table, Site QA PDF | Project code checks (SCSS, front matter, config) |
| PageSpeed via the Google API (needs a key) | Production build (Ruby / Jekyll) |
| COB check (required; the uploaded COB is used for that run only, then deleted; up to 3 MB) | Lighthouse on the PC, full-site crawls of many pages |
| Every sitemap page (all blog posts, no page limit; sent in batches of 5 pages so each request stays under 5 minutes; keep the tab open) | |
| Team password | |

Online runs return the reports straight to the browser (open / download buttons); they are not stored on the server.

## You need

1. A **Vercel account or team**. One check takes about 1–3 minutes, so the function is set to run up to 300 seconds (`vercel.json`); check that your plan allows that (Pro does).
2. A **Google PageSpeed Insights API key** (Google Cloud Console → enable "PageSpeed Insights API" → Credentials → API key).
3. A **team password** you choose.

## Deploy (first time)

In a terminal in this folder (`C:\AI Learning\checklist`):

```bash
npm i -g vercel        # once per PC
vercel login           # opens the browser; sign in with your company account
vercel link            # create a new project, e.g. "jekyll-qa-checklist"
vercel env add QA_PASSWORD production
vercel env add PAGESPEED_API_KEY production
vercel deploy --prod
```

AI review (optional): add `ANTHROPIC_API_KEY` and/or `GEMINI_API_KEY` the same way, marked **Sensitive**. It needs `QA_PASSWORD`; use a long one, because it protects your AI spending.

Optional settings (`vercel env add …`): `HOSTED_MAX_PAGES` (pages per full-site run online, default 10).

Or, with GitHub: push this folder to its **own** repo, then in vercel.com choose Add New → Project → import that repo, and add the same environment variables. Every push then redeploys.

## After deploying

- Open the Vercel link, enter the team password, choose **Check on: Vercel**, a page path, and **Run checklist**.
- If a run stops at about 60 seconds, the plan's function time limit is too short. Upgrade, or untick PageSpeed / live comparison for that run.
- Not yet tested on Vercel itself: the serverless Chrome (`@sparticuz/chromium` 158) is one version behind Playwright's expected Chrome (159). If browser checks fail to start online, update both packages to matching versions in `package.json` and redeploy. PDF text may use a different (but readable) font online, because the serverless Chrome has fewer fonts.

## Try the online mode on a PC

```bash
cd checklist-runner
set HOSTED=1&& set QA_PASSWORD=test&& node server.js --port 4301
```
