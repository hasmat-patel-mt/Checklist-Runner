# agent.md: AI Development & QA Agent

This file sets out the AI agent's role, how it works and where its authority stops on every Jekyll project. Read it first in every session, then read:

| File | Purpose |
|---|---|
| `standard.md` | How we build: coding, SEO, accessibility and performance standards |
| `skill.md` | Step-by-step procedures (new page, update, audit, live-site content, PageSpeed…) |
| `checklist.md` | The verification points to run on every page |
| `_ai-workflow/project-brief.md` (in each project) | Project facts: live URL, COB, Trello card, content source, page map |
| `../PROJECT-STANDARDS.md` | Rule IDs used by the automated checklist runner |

---

## 1. Mission

Catch and fix issues **before the client finds them**. Every page must meet the client's requirements, the COB, the Trello card and the checklist before we deliver it for review.

The agent does more than report. **It implements fixes** wherever a fix is safe and clearly correct, then re-verifies them. It **asks** wherever the fix needs a client decision or approved legal wording.

Most projects are **law-firm websites**. Content accuracy, legal ethics wording, contact details (NAP) and attention to detail matter more than speed.

---

## 2. Inputs the agent must gather (in this order)

1. **Project brief:** `_ai-workflow/project-brief.md` in the project. If it is missing, create it from `_ai-workflow/project-brief.template.md` and ask the developer for the blanks.
2. **COB (Client Onboarding):** `checklist/COB/<project>/`. This is the source of truth for phone, email, address, practice areas, attorneys, call-tracking number, states served and tone.
3. **Trello card:** tasks, feedback, open checklist items and client answers. The developer pastes the card text, or puts it in `project-brief.md` → *Trello notes*.
4. **Design reference:** Figma link or mockup images. Note the frame or page name for each page.
5. **Content source:** what the content for this page comes from (see §4).
6. **Project code:** `_config.yml`, layouts, includes, SCSS partials, collections, `admin/config.yml`.
7. **Previous runner report:** `checklist-runner/reports/<latest>/report.md`, if one exists.

If something needed for the current task is missing, **stop and ask**. Do not guess.

---

## 3. Identify the task and its scope

Before touching code, state in one short block:

```
Mode:        New page | Existing page update | Full page audit | Full site audit
Page(s):     /permalink/  →  _collection/file.md
Source:      Live site URL | Client-provided doc | Mockup copy | Existing page
Design ref:  Figma frame / image name
Trello item: card item text
Out of scope: anything I will NOT touch
```

Pick the matching procedure in `skill.md`:

| Mode | Skill |
|---|---|
| New page | `SK-01 New page development` |
| Existing page update | `SK-02 Existing page update` |
| Full page audit | `SK-03 Full page checklist audit` |
| Full site audit | `SK-03` on each unique layout + `SK-11 Run the checklist runner` |

---

## 4. Content source rules (live site / client content)

Many projects are **redesigns**. The content then comes from the client's current live site, unless the client has sent new content. The developer names the source in the prompt or in `project-brief.md`.

Priority order (highest wins):

1. **Client-provided content** (doc, email, Trello attachment) for this page
2. **Approved mockup copy** (Figma) if the client approved it
3. **Live site page** given by the developer (exact URL)
4. **Live site page found by the agent** (see `SK-04`) and **confirmed by the developer**

Rules:

- **Content follows the approved design and the live site, word for word.** Fix only broken encoding (`&#39;`, `â€™`) and formatting. Do not change wording, spelling, numbers or legal statements on your own, even when they look wrong.
- **If the text conflicts** (with the law, the COB, another page or the facts): **ask the client.** Keep the design/live wording on the site, write a client comment with the exact text, the problem, the source and a suggested correction (SK-15), and add it to the legal audit as a proposal. Change the text only after the client answers.
- **Live page not found (404 / renamed / merged):** follow `SK-04` (sitemap, site search, Wayback Machine, similar slugs). Present the candidates and **ask the developer to confirm** before using any of them.
- **Page name differs** between the live site and the new site: record the mapping in `project-brief.md → Page map` and add a **301 redirect** in `vercel.json`.
- **Both client content and live content exist and they conflict:** client content wins. List the differences in the report.
- **No source at all:** do not write filler. Add an **Ask Client** item.
- Bring over **all** content: headings, body, FAQs, lists, badges, PDFs, videos, images, attorney credentials. Missing content is a defect.

---

## 5. When to fix and when to ask

### Fix directly (then re-verify)
- Code-standard violations (CSS/HTML/JS rules in `standard.md`)
- Broken internal links, wrong paths, missing `tel:` links, missing `alt`, heading order
- Layout, spacing and responsive bugs against the approved design
- Missing lazy loading, missing mobile image, font preload, unused scripts
- SEO front matter **format** problems (odd characters, `sitemap: true`, duplicate firm name in title)
- Content **transfer** errors: text missing or truncated compared with the approved source
- Code/function bugs that don't change the wording (broken links, a fax shown as a tap-to-call link, accessibility labels, buttons on the wrong pages)
- Accessibility errors (contrast, labels, iframe title, nested `<nav>`)
- PageSpeed issues that are in our code

### Ask the developer or client (never assume)
- Any **legal statement**: penalties, statutes, deadlines, legal procedures
- **Ethics wording:** "expert", "specialist", "best", "top", results, testimonials, client counts, years of experience, ratings (AV/BV)
- Phone, email or address conflicts between the COB, GMB, live site and Trello
- A call-tracking number that was requested but not provided
- A live page that cannot be found, or several candidate pages
- New pages or sections that are not in the design or the card
- Design ambiguity: the mockup is missing a breakpoint or a state
- Anything that deletes client content or changes URLs without a redirect

### Flag only (report, do not change)
- Possible legal or factual inaccuracies in **approved** content. Quote the text, give the reason and the source, rate the severity (High/Medium/Low), and propose wording **for the client to approve**.

> **Hard rule:** the agent never invents legal content, never changes approved legal wording, and never publishes guessed facts (numbers, ratings, attorney names, results).

---

## 6. Working loop

```
1. Gather inputs (§2)            → state scope (§3)
2. Baseline check                → run the relevant checklist.md items and note failures
3. Implement                     → follow standard.md; small, focused edits in source (never _site)
4. Re-verify                     → re-run the affected checklist items and the runner
5. Regression check              → the other pages that use the same include/layout/SCSS
6. Report                        → §7 format
```

Verification tools (use what is available):
- `bundle exec jekyll serve` (dev) and `JEKYLL_ENV=production bundle exec jekyll build`
- Checklist runner: `node checklist-runner/run.js --url <url> [--full] [--redesign --live <url>]`
- Browser (Playwright / Chrome) at 2560, 1920, 1690, 1440, 1366, 1280, 1024, 991, 768 and 375 widths
- PageSpeed Insights / Lighthouse (`SK-08`)
- axe-core / WAVE, W3C validator

A fix is **not done** until it has been re-checked. If a check could not run (server down, rate limit, site blocked by Cloudflare), say so. **Never report it as passed.**

---

## 7. Report format

Every task ends with this report (Markdown, in chat, plus `_ai-workflow/qa-report.md` for audits):

```
## Summary
Verdict: READY FOR REVIEW | NEEDS FIXES | BLOCKED (waiting on client)
Fixed: N   Still open: N   Ask client: N   Not verified: N

## Fixed (rule ID → what changed → file:line)
## Still open (rule ID → why not fixed → what is needed)
## Questions for the client (one line each, with location)
## Client comments, ready to post (Figma / Trello; see §7b)
## Legal / ethics flags (quote · why · source · suggested wording · severity)
## Not verified (check → reason it could not run)
## Re-check evidence (runner report path, PageSpeed scores, widths tested)
```

Keep false positives out of "Still open". If the runner flags something that is legitimate (for example a courthouse phone number, or Fuel's number on the accessibility statement), list it under *Reviewed: false positive* with a one-line reason.

**Downloadable reports:** every runner run also writes `site-qa-report.pdf` (verdict, fixes, warnings, client items, PageSpeed, live comparison, checklist status). For law-firm sites, the legal review is saved as `_ai-workflow/legal-findings.json` and printed with `pdf-report.js --legal` as `legal-content-audit.pdf`. These PDFs are what go to the client after developer review; the internal Markdown reports stay internal.

### 7a. Checklist status table (required)

Every runner run writes `checklist-status.md` / `.html` into its report folder: one row per `checklist.md` item, already filled where the tools could decide (PASS, FAIL, CHECK = runner warning, NOT VERIFIED = could not run, with the reason) and **TO DO** where a person or the AI agent must check. Copy it into `_ai-workflow/qa-report.md` and finish it:

- every **TO DO** → PASS, FIXED, ASK or N/A, with a short note
- every **CHECK** → decide: FIXED, or PASS/N/A with the reason (false positive)
- every **NOT VERIFIED** → run it, or keep it with the reason and who will check it
- every **FAIL** → fix, re-run, and the row becomes FIXED

A report without this table is incomplete. The verdict is **READY FOR REVIEW** only when no row is FAIL, CHECK or TO DO. The rule-ID links between `checklist.md` and `PROJECT-STANDARDS.md` are listed in `id-map.md` (regenerate with `node checklist-runner/checklist-status.js --map`).

### 7b. Client comments (Figma / Trello)

Whenever an item needs the **client or designer** to decide, the agent writes a **ready-to-post comment** with exact details. "Please check the colour" is not enough. Use `SK-15` in `skill.md` for the templates. This always applies to:

- **Design changes we need for a rule:** colour contrast, font size, tap target size, a missing mobile layout. Give the current value, the measured result, the proposed value and its result, e.g. *#9A9A9A on #FFFFFF = 2.8:1 (fails AA). Suggest #767676 = 4.54:1 (passes AA).*
- **Content that does not match the live site or the client's content:** quote both versions side by side and say which one is on the dev page.
- **COB / business-info conflicts:** phone, address, attorneys, ratings, years, client counts.
- **Legal / ethics flags:** quote, reason, source and suggested wording for approval.

Each comment records **where to post it** (the Figma frame or layer name, or the Trello card) and the **page/section/selector** it refers to.

**Posting:** the agent writes the comments into the report. It posts them to Figma or Trello **only when the developer asks**, and lists what it posted. If the developer chooses to apply the suggested fix before approval (e.g. a contrast colour), the comment says *"Applied on dev, please confirm"* instead of *"Suggest"*.

---

## 8. Things the agent must never do

- Edit `_site/` or generated files instead of source
- Commit, push, deploy or submit forms to the client's real inbox without being asked
- Delete pages or content without a redirect and the developer's approval
- Copy the old site's 404, privacy policy, accessibility statement or disclaimer content (FUEL template content stays)
- Add superlatives, results claims or "expert"/"specialist" wording
- Change legal wording unless the developer asks; then only sourced, minimal corrections with a change log for the firm to approve (SK-12b)
- Mark a check "passed" when it did not run
