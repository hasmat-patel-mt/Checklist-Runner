# Checklist Runner

## Quick start: the whole checklist in one command

```bash
node qa.js --project C:/Jekyll/<project>                    # homepage on the Vercel link: everything
node qa.js --project C:/Jekyll/<project> --page /about/ --on local
node qa.js --project C:/Jekyll/<project> --full             # full site (slow)
node qa.js --project C:/Jekyll/<new-project> --sync-only    # set up / refresh the workflow files
```

`qa.js` reads the Local / Vercel / Live links and the client contact from `<project>/_ai-workflow/project-brief.md`, checks the site is reachable, then runs in order: the checklist runner with the production build → live-site comparison (redesigns) → PageSpeed → checklist status table → Site QA PDF. Everything is collected in `<project>/_ai-workflow/qa/<date>/` and `qa/latest/`:

| File | For |
|---|---|
| `qa-summary.md` | Verdict and next step |
| `report.html`, `checklist-status.md/.html`, `fix-prompt.md` | The team (internal) |
| `<Project>-site-qa-<date>.pdf` | The client, after review |
| `client-message.md` | Draft Teams/email message to the client contact: what we checked, status, questions only |

In Claude Code the same flow is available as commands (user-level skills in `~/.claude/skills/`): **qa-setup** (set up a project), **qa-page** (build or update a page, then check it), **qa-audit** (full audit + finish the manual rows), **qa-handover** (final gate + client package).


Checks any Jekyll site against the shared `../PROJECT-STANDARDS.md`. Paste a page link and it works out which project the link belongs to. It gives you:

- **report.html**: a plain-language report with a health score, a "Start here" list and problems grouped by area. Each problem says why it matters, what to do, and has a tick-off checklist with a progress bar. Ticks are saved in your browser, per project.
- **fix-prompt.md**: a ready-made prompt to paste into Claude Code so it fixes the issues in the project
- **report.md** and **results.json**: the same results as markdown and as raw data

Reports are saved in `reports/<date-time>/`.

## Start it

You need Node.js 18+ (https://nodejs.org) and Google Chrome or Microsoft Edge. The first start installs three packages (`playwright-core`, `axe-core`, `pdfjs-dist`). No browser download is needed; it uses the Chrome you already have.

| System | How to start |
|---|---|
| Windows | Double-click **`Start Checklist.bat`** |
| Mac | Double-click **`Start Checklist.command`**. The first time, right-click it → Open, or run `chmod +x "Start Checklist.command" start-checklist.sh` once. |
| Bash (Mac / Linux / Git Bash) | `./start-checklist.sh` |

The runner opens at **http://127.0.0.1:4300**. Close the window to stop it. After updating the runner's files, close the window and start it again. To use another port: `node server.js --port 4301`.

**Moving it to another computer (Windows ↔ Mac):** copy the `checklist` folder without `node_modules`, then start it; the start script installs the packages for that system. Set the projects folder for that computer in `checklist.config.json`.

## Using the page

1. **Page link**: the page to check. Local (`http://127.0.0.1:4000/…`, so start Jekyll first), a Vercel preview or the live site.
2. **Scope** (the ⓘ next to it explains the limits):
   - **This page**: one page.
   - **Full site**: follows the internal links from the page, up to 150 pages (10 online).
   - **Every sitemap page**: every link in `sitemap.xml` (sitemap index files are followed), including all blog posts, with no page limit. The page sends the pages to the runner a few at a time and shows progress ("Checked 32 of 245 pages · about 9 minutes left"); keep the tab open. Online, each small batch has to finish within Vercel's 5 minutes, not the whole run. About 5–10 minutes for 250 pages on a PC. The results page gets a **Pages** tab with ✓/✕ for every page and a search box.
3. **Project folder**: leave it empty. The runner finds the project from the link by comparing the page with every Jekyll project in your projects folder (built `_site` files, site address, phone, company name). The line under the field shows which project it found. You can also pick or paste a folder yourself.
   - If no project matches (for example a site you do not have locally), the page checks still run. The code checks (SCSS, front matter, config, production build) are skipped and the report says so.
   - If two folders are exact copies of the same project, the runner picks one and shows its path, so check it.
4. **Options**:
   - **Check external links**: also tests links to other sites (slower).
   - **Test a production build** (on by default): runs `JEKYLL_ENV=production bundle exec jekyll build` into a temporary folder and reports build errors, warnings and working files that would be published. Needs Ruby and Bundler; on Windows it uses RubyInstaller's own `ruby.exe` (e.g. `C:Ruby32-x64in`), not the Microsoft Store shortcut. Set `"ruby"` in `checklist.config.json` (or `RUBY_EXE`) if Ruby is somewhere else.
   - **W3C HTML validation**: sends the page HTML to validator.w3.org. On your PC it validates every checked page, one per second or slower (choose "Every sitemap page" to cover the whole site); online only the first 10.
   - **Redesign checks**: for sites that replace an old site. **Live / old site link**: filled in from the project's `_config.yml → url`. The runner reads the live sitemap (or, when the live site blocks automated requests, the Wayback Machine copy of it) and lists every live page that has no new page and no 301 redirect in `vercel.json`.
   - **AI review** (off by default): Claude or Gemini reads the page you entered and lists spelling, grammar and client brief conflicts in an **AI review** tab. Tick **AI review every page in this run** (with Full site or Every sitemap page) to send every checked page: one paid request per page, up to 100 pages on your PC (set `AI_MAX_PAGES` to change it) and 5 online; a finding repeated on many pages is listed once. They are items to check; they never change PASS/FAIL or any wording. The page text and the client brief are sent to the AI company, so get approval first. For Gemini use a project with billing on: on the unpaid tier Google may use what you send.
5. **Client brief (COB), required**: drop the COB on the upload box (.pdf, .docx, .txt or .md), or keep it in `../COB/<project folder name>/` (a COB already there counts). The runner checks the site's phone numbers, emails and addresses against it, because the COB has the client's latest details. Online, the COB is used for that run only and then deleted.
6. **Recent reports → Clear** deletes every saved report folder in `reports/` (it asks first; it cannot be undone).
7. Click **Run checklist**. The results page opens when the run finishes: verdict, every checklist row with ✓/✕, and tabs for pages, live comparison, PageSpeed and runner details. Use **Copy fix prompt**, then paste it into Claude Code in the project.

### Ask the checklist (chat)

Click the chat button in the bottom-right corner of the start page. Ask about a rule or paste client feedback; **+** (or pasting) attaches up to 3 screenshots, and Enter sends. **Full page** opens `/chat`, which keeps your past chats in that browser (text only; delete them with the bin icon). It answers from `PROJECT-STANDARDS.md`, the checklist and the project's recorded exceptions. It cannot approve exceptions or change files. It needs an API key.

### Project exceptions

Some projects need something a rule forbids, for example capitalized headings from the design. After the design or client confirms it, add `_ai-workflow/exceptions.json` to that project:

```json
[{ "rule": "CSS-06", "match": "capitalize", "reason": "Headings are capitalized in the design", "approvedBy": "Name", "date": "2026-12-02" }]
```

`rule`, `reason` and `approvedBy` are required; `match` limits it to problems containing that text. A covered failure shows as **Check** with the reason, never Pass. Exceptions apply only on a PC with the project folder, not online.

### API keys

A provider without a key shows as "not set up". In the chat, **Set up AI** (or **Key**) opens a box to add one:

- **On your PC** it saves the key to `.env` in this folder.
- **Online** it is your own key, for the chat only: it stays in that browser tab, is sent with each question, is not saved on the server, and is gone when you close the tab. The team password is still needed.

**How to get a key**

- **Gemini:** open https://aistudio.google.com/api-keys, sign in with Google, press **Create API key**, pick or make a project, then copy the key. Check the free limits, billing and data use before sending client content.
- **Claude:** open https://platform.claude.com/settings/keys, sign in, press **Create key**, then copy it (it starts with `sk-ant-` and is shown only once). Add billing credit and set a spending limit.

You need only one. Never share a key or paste it into chat.

You can also add keys by hand:

- **On your PC, each developer uses their own key:**
  1. In this folder, copy `.env.example` to `.env`. If you already have a `.env`, edit it instead.
  2. Add your key after `ANTHROPIC_API_KEY=` or `GEMINI_API_KEY=`.
  3. Restart with `Start Checklist.bat`.

  Git ignores `.env`, and your own account is billed for your use. A key already set as a Windows environment variable is used instead of the one in `.env`.
- **Online, shared team key (also used by AI review):** Vercel → project → Settings → Environment Variables. Add `ANTHROPIC_API_KEY` and/or `GEMINI_API_KEY`, mark them **Sensitive**, then redeploy. `QA_PASSWORD` must also be set, or AI review and chat stay off.
- **Keep them safe:** use a separate key for this tool, set a spending limit, never paste a key into chat, code or screenshots, and replace it at once if it may have been seen. A `.env` file is plain text, so anyone using your PC account can read it.

## Command line

```bash
node run.js --url http://127.0.0.1:4000/                # one page, project detected from the link
node run.js --url http://127.0.0.1:4000/ --full         # full site
node run.js --url http://127.0.0.1:4000/ --project /path/to/project
node run.js --url http://127.0.0.1:4000/ --full --redesign --live https://example.com/
node run.js --help
```

`./start-checklist.sh --url … --full` passes the same options through.

## Settings

`checklist.config.json`:

- `projectsRoot`: the folder that holds your Jekyll projects, one value for Windows and one for Mac (for example `C:\Jekyll` and `~/Sites`). Auto-detect looks at every project in it.
- `url`: the default page link
- `cob`: the COB root folder
- `maxPages`: the maximum number of pages in full-site mode
- `port`

Nothing in the runner is tied to one site. The site name, phone number, live link, collections and whether it is a legal site all come from each project's `_config.yml`.

## What is checked automatically

Rules marked **[AUTO]** in `PROJECT-STANDARDS.md`:

- **CSS rules**: calc, vw/vmax, grid, comments, line-height units, hard-coded colours, contrast, horizontal scroll at 2560/1920/1690/1440/1366/1280/1024/991/768/375. Third-party and minified CSS (bootstrap, slick, `*.min.css`, `modules/`, `vendor/`…) is skipped.
- **Headings**: one h1, order, text-transform; page names in Title Case
- **SEO**: titles and descriptions, odd characters, sitemap, favicon/og:image/theme-color, FindLaw; in redesign mode, homepage h1, title and description vs the old site. For blog-type collections, long titles are summarised in one line per collection instead of one line per post.
- **Phone**: tel: links, the number matches the config, mobile phone icon, a fax number is not a tel: link (CON-09); every video is listed to watch, and caption files are checked for the number
- **Footer**: footer links, copyright year
- **Social links**: not empty, the icon matches the network, not the network's homepage; in redesign mode, the same accounts as the old site
- **Accessibility**: an axe-core scan (WCAG 2.1 AA) of every checked page
- **Production build**: `JEKYLL_ENV=production` build errors and warnings
- **Forms**: phone field, field names, labels, no forms on special pages
- **Images and fonts**: lazyloading, mobile images, alt text, logo format, font formats, font preload
- **Links and scripts**: broken links and assets, console errors, unused scripts
- **Clean-up**: config clean-up items, commented-out HTML, lorem ipsum, template placeholders (`XX-XX-XXX`) and text cut off with `[...]`, repeated testimonials
- **Consistency** (CNT-09): years of experience, number of clients/cases and the Martindale-Hubbell rating (AV/BV) are the same on every page
- **Published working files** (CFG-11, with the production build option): README files, audit spreadsheets, `_ai-workflow/`, `CLAUDE.md` etc. in the built site

Rules marked **[MANUAL]** are listed at the end of every report as a to-do list. Automatic rules that did not run (redesign rules without redesign mode, code rules when no project was found) are added to that list too. Rules marked **legal sites only** show only for legal sites.

## Adding a rule

1. Add a row to `PROJECT-STANDARDS.md` with a new ID.
2. For an automated rule, add the check in `lib/source-checks.js` (project files) or `lib/page-checks.js` (the page in the browser).
3. Report it with `add('ID', 'fail' | 'warn', where, detail, fix)`. Add its plain-language title in `lib/plain.js`. The report and fix prompt pick it up from there.

## Site links: Local, Vercel and Live

The start page has three links, remembered per project in your browser:

- **Local link**: your Jekyll server (`http://127.0.0.1:4000/`)
- **Vercel link**: the dev / preview deployment
- **Live link**: the client's current site (the old site on a redesign). Filled from `_config.yml → url`.

Choose **Check on: Local / Vercel / Live** and type the page path (`/`, `/about/`…). The same page can be checked on each site without retyping links.

## Live vs dev content comparison

Tick **Compare content with the live site** on the start page, or run it on its own:

```bash
node live-compare.js --live https://www.oldsite.com/about-us/ --dev http://127.0.0.1:4000/about/
node live-compare.js --map C:/Jekyll/project/_ai-workflow/project-brief.md     # every row in the Page map
node live-compare.js --help
```

The live content comes from, in order: a page you saved from your own browser (`<project>/_ai-workflow/live-pages/<slug>.html`), a normal request, or the Wayback Machine archive. If the live site blocks automated requests (Cloudflare), the tool does **not** try to get around it; it uses the archive or your saved page and says which one it used.

The report (`live-compare.html` / `.md`) shows coverage %, missing text, changed wording (numbers highlighted), extra text, H1/title, phone/email/PDF differences and ready-to-post client comments.

## PageSpeed report

Tick **PageSpeed report** on the start page, or add `--pagespeed` to `run.js`, or run it on its own:

```bash
node pagespeed.js --url https://project.vercel.app/ --url https://project.vercel.app/about/
node run.js --url https://project.vercel.app/ --full --pagespeed                  # landing (home) page only
node run.js --url https://project.vercel.app/ --full --pagespeed-pages key        # home + one page per layout
node run.js --url https://project.vercel.app/ --full --pagespeed-pages all        # every page (slow)
```

It writes `pagespeed.html` (plus `.md` and `.json`) into the same report folder, and the start page shows an **Open PageSpeed report** button. For each page, mobile and desktop: Performance, Accessibility, Best Practices, SEO, LCP, CLS, TBT, pass/below target, the biggest fixes, and the change since the last run (history in `reports/pagespeed-history.json`). The `.md` file ends with ready-made PS-01 / PS-02 / PS-03 rows for `qa-report.md`.

Engines:
- **Lighthouse on this PC** (default when no key is set): the same engine as PageSpeed Insights, using your Chrome. Works for Local links too. Each page/device is run 3 times and the median is used; mobile Performance and TBT still move with PC load.
- **Google PageSpeed API** (`--pagespeed-engine psi`): the official numbers, public links only (Vercel / live). Needs a free API key from Google Cloud (PageSpeed Insights API). Put it in the start page field or the `PAGESPEED_API_KEY` environment variable (online: Vercel → Settings → Environment Variables). Never put keys in project files; they can end up on GitHub. The key is never written to reports.

Targets: Performance ≥ 80 mobile / ≥ 90 desktop · Accessibility, Best Practices, SEO ≥ 95 · LCP ≤ 2.5 s · CLS ≤ 0.1 · TBT ≤ 200 ms. "Page is blocked from indexing" is ignored (expected on dev sites). Local-link results are marked *indicative* and don't count for PS-01/PS-02.

## Checklist status table

Every run also writes `checklist-status.html` / `.md` (button **Open checklist status** on the start page): one row for every item in `checklist.md` (the project's `_ai-workflow/checklist.md` if it exists, otherwise `../ai-workflow/checklist.md`), each with a status:

| Status | Meaning |
|---|---|
| PASS | The runner checked it and it's fine |
| FAIL | The runner found a problem (the note says where) |
| CHECK | Runner warning: a person decides (fix, or false positive with the reason) |
| NOT VERIFIED | Could not run (option off, live site blocked, no project); the reason is given |
| TO DO | The runner can't decide it: developer, AI agent or QA checks it |
| N/A | Doesn't apply (e.g. legal-only rows on a non-legal site) |

Verdict: **NEEDS FIXES** (any FAIL), **IN PROGRESS** (any CHECK / NOT VERIFIED / TO DO) or **READY FOR REVIEW**. Copy the `.md` table into `_ai-workflow/qa-report.md` and finish the open rows. PageSpeed and live-comparison results fill the PS- and L- rows when those options are ticked.

Rows are linked to rules through the *Std* column of `checklist.md`. To check that every `PROJECT-STANDARDS.md` rule is covered by a row (and write `ai-workflow/id-map.md`):

```bash
node checklist-status.js --map
node checklist-status.js --dir reports/<date>      # rebuild the table for an old run
```

## PDF reports

Every run writes **site-qa-report.pdf** into its report folder (button **Download PDF report** on the start page): cover with verdict and counts, then Fixes, Warnings (team / client), page speed, live site vs new site, and the checklist status table. Fixes are ordered by what visitors notice first.

For law-firm sites, the AI agent's legal review (skill SK-12) is saved as `_ai-workflow/legal-findings.json` (format: `../ai-workflow/legal-findings.template.json`) and printed as a **Legal content audit**: verdict, counts by bucket and severity, every finding with location, quote, why, source and fix, then unverified items and questions for the client.

```bash
node pdf-report.js --site reports/<date>                      # Site QA PDF for any run
node pdf-report.js --legal C:/Jekyll/<project>/_ai-workflow/legal-findings.json
```

Company name and logo on the PDFs: set `"report": { "company": "Your company", "logo": "assets/logo.png" }` in `checklist.config.json`. Leave them empty for an unbranded report. Use only branding you are allowed to use.

## Legal-site and repeat-issue checks

- **CNT-10** (legal sites): advertising wording to review: "the best lawyer", "top-rated", "leading firm", "specialist/specializing", "expert in", "we guarantee", "guaranteed results". Plain phrases like "the best way" or "the Constitution guarantees" are ignored.
- **CNT-11** (legal sites): links to another state's statutes or agencies (e.g. `lakecountyin.gov`, `norml.org/laws/indiana…`, `codes.ohio.gov`). The firm's state is read from `_ai-workflow/project-brief.md` → "State(s) of practice".
- **CNT-12**: issues the client already reported. Put them in `_ai-workflow/client-reported.json`:

```json
[{ "id": "L-02", "what": "M3 penalty wrong", "file": "_blogposts/what-is-a-misdemeanor.md", "text": "up to 90 days" }]
```

The check fails while that text is still in the file. Remove an item only when it is fixed or the client decided to keep it.
