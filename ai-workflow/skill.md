# skill.md: Reusable Skills

Step-by-step procedures. `agent.md` decides **which** skill to use; this file says **how** to do it. Each skill ends with its own done criteria.

| ID | Skill |
|---|---|
| SK-01 | New page development |
| SK-02 | Existing page update |
| SK-03 | Full page checklist audit |
| SK-04 | Live site content migration (redesign) |
| SK-05 | Content verification |
| SK-06 | Design & layout comparison |
| SK-07 | Responsive testing |
| SK-08 | Page speed & performance |
| SK-09 | Link, image & functionality verification |
| SK-10 | SEO & accessibility audit |
| SK-11 | Run the checklist runner & triage |
| SK-12 | Legal accuracy & ethics review |
| SK-13 | Issue fixing & regression check |
| SK-14 | Final quality check & report |
| SK-15 | Client comments (Figma / Trello) |

---

## SK-01 New page development

1. Read `project-brief.md`, the COB, the Trello item and the design frame for this page.
2. **Get the content** using SK-04 (redesign) or the client doc. If there is no approved content, stop and add an **Ask Client** item. Do not use filler.
3. Choose the layout: reuse the closest existing layout and collection. Copy an existing page's front matter structure and check it against `admin/config.yml`.
4. Create the file with:
   - permalink (lowercase, hyphenated); old URL → 301 in `vercel.json` if the name changed
   - `title` in Title Case, `seo.titletag`, `seo.description`, `sitemap: true`
   - titlebar/h1 from the design or source; heading order h1 → h2 → h3
5. Build the sections against the design (SK-06). Use existing includes, and add SCSS only where needed, following `standard.md §3`.
6. Add the page to the **main nav, mobile menu and sidebar** where it belongs, so all three show the same set. [NAV-02]
7. Images: webp, compressed, lazy below the fold, mobile `<picture>` source (SK-09).
8. Run SK-05, SK-07, SK-08, SK-10, SK-11 → fix → SK-13 → SK-14.

**Done when:** the page matches the design at every width, its content matches the source, it appears in nav/mobile/sidebar/sitemap, and the runner shows no Must fix items.

---

## SK-02 Existing page update

1. Read the Trello item and restate the **exact change** and what is out of scope.
2. Read the page file, its layout, its includes and its SCSS partial. Note **which other pages share them** (grep the include or class name).
3. Baseline: run SK-11 on the page and save the result, so new issues can be told apart from old ones.
4. Make the smallest change that does the job. Do not restyle unrelated sections.
5. Re-verify the page **and** at least one other page that uses each changed include/layout/SCSS file (SK-13).
6. Report any old issues you notice but did not fix as *Pre-existing* (do not silently fix them outside the scope unless they are trivial and safe).

**Done when:** the requested change is in place, nothing new fails on the page or the pages that share its files, and the report separates new issues from pre-existing ones.

---

## SK-03 Full page checklist audit

1. Run SK-11 for the page (redesign mode if there is a live site).
2. Open `checklist-status.md` from that run (the runner pre-fills every `checklist.md` row). Copy it into `_ai-workflow/qa-report.md`, then work through sections A → H: every TO DO, CHECK and NOT VERIFIED row gets a final status (**PASS / FIXED / FAIL / ASK / N/A / NOT VERIFIED** with the reason).
3. Run SK-05 (content vs source), SK-06 (design), SK-07 (responsive), SK-08 (speed), SK-10 (SEO/a11y).
4. On law-firm sites, run SK-12 on the page content.
5. Fix everything in the "Fix directly" list (agent.md §5) using SK-13.
6. Re-run SK-11 and the failed checklist items.
7. Write the report (SK-14) and save it to `_ai-workflow/qa-report.md`.

**Done when:** every applicable checklist item has a status, every fixable FAIL is FIXED and re-verified, and every remaining item has a clear owner (developer or client).

---

## SK-04 Live site content migration (redesign)

Used when the content must come from the client's current live site. The developer gives the live URL, either in the prompt or in `project-brief.md → Page map`.

**Prompt the developer can use:**
```
Mode: New page (redesign)
New page: /practice-areas/dui-defense/
Live source: https://www.oldsite.com/dui-lawyer/        ← or "find it"
Client content: none | path/to/doc.docx | pasted below
Design: Figma frame "Practice Area – DUI"
```

### Tool: live-compare
```
node "C:/AI Learning/checklist/checklist-runner/live-compare.js" --live https://www.oldsite.com/about-us/ --dev http://127.0.0.1:4000/about/ --out <project>/_ai-workflow/live-compare
node ".../live-compare.js" --map <project>/_ai-workflow/project-brief.md          # every row of the Page map
```
In the runner start page: fill **Local / Vercel / Live link**, pick the page, tick **Compare content with the live site**.

How it gets the live content (in this order, and it never tries to get around bot protection):
1. **Saved page:** `<project>/_ai-workflow/live-pages/<slug>.html` (e.g. `home.html`, `about.html`), saved by the developer from their own browser with Ctrl+S
2. **Normal request** to the live site
3. **Wayback Machine** archive copy. The report shows the snapshot date; an old snapshot must be confirmed against the current site.

The output (`live-compare.md` / `.html`) gives coverage %, missing, changed (numbers highlighted), extra, H1/title, phone/email/PDF differences and **ready-to-post client comments**.

### Steps
1. **Get the live page** with `live-compare` (above), or from the client doc. Save the main content (headings, paragraphs, lists, FAQs, images, PDFs, videos, badges) as plain text plus a list of assets.
2. **If the live page returns 404, redirects or has a different name:**
   1. Check the live `sitemap.xml` / `sitemap_index.xml` for similar slugs.
   2. Search the live site's nav, footer and internal search.
   3. Google `site:livedomain.com <topic>`.
   4. Check the Wayback Machine (`web.archive.org/web/*/livedomain.com/<slug>*`).
   5. List the **candidates** with their URL, h1 and a short summary. **Ask the developer to confirm.** Do not pick one yourself.
   6. If nothing is found: report "No source found". Ask whether the client will send content. **Never write it yourself.**
3. **If the live site is blocked** (Cloudflare/403): `live-compare` falls back to the Wayback archive. If there is no archived copy, ask the developer to open the page in their browser and save it (Ctrl+S → "Webpage, HTML only") into `_ai-workflow/live-pages/<slug>.html`, then run again. Never try to get around the protection.
4. **If the client also sent content:** client content wins. Produce a short diff (what the live page had that the client doc does not, and the reverse) and ask whether the extra live content should be kept.
5. **Transfer the content word for word** into front matter / markdown:
   - Fix only encoding (`&#39;`, `â€™`) and spacing. Typos, wrong numbers or wrong law in the source → keep the text and ask the client (SK-15).
   - Keep the heading text. Match the heading **levels** to our order rules.
   - Replace the old phone, firm name and address with the COB values. Flag any differences.
   - Remove FindLaw/WordPress links, shortcodes and tracking parameters.
   - Point internal links at the **new** URLs.
6. **Assets:** download the images/PDFs used on the page and convert images to webp. Keep the original file names, lowercased.
7. **Record the mapping** in `project-brief.md → Page map` and add `vercel.json` 301s for renamed URLs.
8. **Verify** with `live-compare` and SK-05: coverage should be close to 100% on migrated pages. Every *Missing* or *Changed* item is either fixed (transfer error) or becomes a client comment (deliberate change that needs approval).

**Done when:** all source content is on the page (or the gaps are listed), the mapping and redirect are recorded, and the developer has confirmed any page found by search.

---

## SK-05 Content verification

1. Extract the text from the dev page and from the source (live / doc / mockup). For a live source, run `live-compare` (SK-04).
2. Compare section by section: headings, paragraphs, lists, FAQs, CTAs, badges, attorney credentials.
3. Check consistency against the COB: firm name, attorney names and count, phone, email, address, fax, counties/states, years of experience, client counts and ratings.
4. Check for: lorem ipsum, `XX` placeholders, another firm's name, truncated text (`[...]`), duplicated testimonials, misspelled place names, wrong state.
5. Output a table: **Missing / Changed / Extra / Inconsistent**, with the location. Fix transfer errors. Send content decisions to Ask Client.

---

## SK-06 Design & layout comparison

1. Open the Figma frame (Figma MCP if available) or the mockup image for the page.
2. Screenshot the dev page at 1920 and at the mockup's mobile width.
3. Compare each section: order, spacing, font family/size/weight/line-height, colours (variables), alignment, image crop, buttons, hover states, icons.
4. Fix the differences in SCSS following `standard.md §3`. Note any intentional differences that the design or the developer approved.
5. If the design is missing a state or breakpoint, ask. Do not invent a new visual pattern.

---

## SK-07 Responsive testing

1. Test at 2560, 1920, 1690, 1440, 1366, 1280, 1024, 991, 768, 480 and 375.
2. At each width check: no horizontal scroll, no overlapping or clipped text, images not stretched, buttons tappable (≥ 44px), nav/mobile menu switch at the right width, sticky elements behave, forms usable.
3. Test the interactions by tap: dropdowns, mobile menu, accordions, sliders, tabs.
4. Fix inside the right breakpoint block, then re-test that width **and** the widths next to it.

---

## SK-08 Page speed & performance

1. Run the PageSpeed report: tick **PageSpeed report** in the runner start page (Check on: **Vercel**), or `node "C:/AI Learning/checklist/checklist-runner/run.js" --url <vercel link> --full --pagespeed`. It tests the homepage plus one page per layout, mobile and desktop, and writes `pagespeed.html` / `pagespeed.md` into the report folder. Without a Google API key it uses Lighthouse on this PC (median of 3 runs); local-link results are indicative only.
2. Record Performance, Accessibility, Best Practices, SEO, LCP, CLS and TBT/INP for **mobile and desktop**.
3. Fix our side:
   - LCP image: not lazy, preloaded, right size, webp
   - Render-blocking CSS/JS: defer the scripts, remove unused ones
   - Fonts: woff2, preload, `font-display: swap`
   - Images: compress, add width/height, mobile sources, lazy below the fold
   - CLS: reserve space for images, embeds and fonts
   - Accessibility/SEO audit items (link names, contrast, tap targets, meta)
4. Third-party scripts (chat, call tracking, maps) that drag the score down: report them with their impact and suggest lazy-loading them on interaction. Do not remove client-required scripts.
5. Re-run the test and report the before/after scores. Ignore "Page is blocked from indexing" on dev.

**Done when:** targets in `standard.md §8` are met, or each shortfall has a named cause and owner.

---

## SK-09 Link, image & functionality verification

1. Crawl the page: every internal link returns 200 and is lowercase; external links work and open in a new tab.
2. Check `tel:`, `mailto:` and map links (watch for broken Markdown such as `''` inside URLs).
3. Images: they load, have alt text, are lazy only below the fold, are webp, are under the size targets, and have a mobile source.
4. Forms: required phone field, labels, disclaimer checkbox linking to `/disclaimer/` (legal sites), Formspree action, and `_next` set to the thank-you page. **Do not submit to the real client inbox** unless the developer asks.
5. Buttons/CTAs: each one goes to the right page; there is no CTA on utility pages.
6. Scripts: no console errors, no double initialisation (load-more, sliders), search works if it is enabled.
7. Videos: list them for the developer to watch for phone numbers; check the caption files.

---

## SK-10 SEO & accessibility audit

**SEO:** title (≤ 60), description (70–160), no entities, firm name not duplicated, no duplicates across pages, `sitemap: true`, JSON-LD parses, canonical/og/favicon/theme-color, homepage h1/title same as the live site (redesign), RSS feed.

**Accessibility:** axe-core scan (0 serious/critical), contrast including inactive states, heading order, landmarks (no nested nav), link text, iframe titles, form labels, keyboard focus visible, skip link, `lang` attribute.

Fix everything in our code. Send SEO wording changes to the SEO team when the card says they own them.

---

## SK-11 Run the checklist runner & triage

1. Start Jekyll (`bundle exec jekyll serve`) and confirm that the URL loads **before** running. A "connection refused" result is an invalid run, not a finding. In the start page, fill the **Local**, **Vercel** and **Live** links once per project (they are remembered), then choose **Check on: Local / Vercel / Live** and the page path. Use Local while building, Vercel before handing over for review, and Live only for comparison or a pre-redesign baseline.
2. Run:
   ```
   node "C:\AI Learning\checklist\checklist-runner\run.js" --url http://127.0.0.1:4000/<page>/            # one page
   node ... --url http://127.0.0.1:4000/ --full                                                          # full site
   node ... --url http://127.0.0.1:4000/ --full --redesign --live https://livedomain.com/                # redesign
   ```
3. Open `reports/<date>/report.md` and `checklist-status.html` (filter by FAIL / CHECK / NOT VERIFIED) and **triage every item**:
   - **Real → fix** (SK-13)
   - **False positive → note why** (e.g. courthouse phone numbers, Fuel's number on the accessibility statement, the template home link)
   - **Needs client → Ask Client**
   - **Not run → NOT VERIFIED** (W3C 429, live site blocked)
4. For "old site pages missing", map each live URL to a new page or a 301. Do not create pages for blog tag archives, `/feed/`, `/wp-admin/` or similar. List those as *Intentionally not migrated* and get the developer to confirm.
5. Re-run after the fixes and attach the new report path.

---

## SK-12 Legal accuracy & ethics review (law firm sites)

1. Find the firm's **state(s)** in the COB.
2. For each page, extract the claims: penalties, classes, fines, jail ranges, limitation periods, license suspensions, procedures, statute citations, case names.
3. Check each claim against the **current** state statute (official legislature or court site). Note any recent amendments or repeals.
4. Ethics scan: superlatives, expert/specialist wording, results claims, outcome testimonials without a disclaimer, client counts, years of experience, ratings (AV vs BV), firm size, guarantees.
5. Factual scan: wrong state or county, another firm's name, placeholders, internal contradictions between pages.
6. Produce findings in this format (the same one as the client's legal audit):
   ```
   L-01 LEGAL ACCURACY · HIGH
   file.md:line
   "quoted text"
   WHY: …   SOURCE: statute/case   SUGGESTED FIX: … (needs client approval)
   ```
   Buckets: **L-** Legal, **E-** Ethics, **F-** Factual. Severities: High/Medium/Low. Add **Unverified** (source could not be fetched) and **Questions for the client**.
   Write the findings as `_ai-workflow/legal-findings.json` (format: `ai-workflow/legal-findings.template.json`) and make the PDF:
   `node "C:/AI Learning/checklist/checklist-runner/pdf-report.js" --legal <project>/_ai-workflow/legal-findings.json` → `legal-content-audit.pdf` next to it. A developer reads every finding before the PDF is sent.
7. **Do not edit the wording.** The site keeps the design/live text. Every finding, including plain typos, goes to the client as a proposal with the exact suggested correction; apply it only after the client approves (SK-12b).

---

## SK-12b Fixing legal content (only after the client approves)

Our rule: the site keeps the design/live wording; when text conflicts, we ask the client. The legal audit PDF lists each finding with a proposed correction (its "Proposed corrections" section). Apply corrections only after the client approves them, using these rules:

1. **Only fix what has a source:** the statute/rule citation from the legal review or from the client's own audit. No source → it stays a finding or a question.
2. **Minimal wording:** correct the wrong number, grade, citation or state; don't rewrite surrounding copy or add new legal explanations.
3. **Never decide client facts:** client counts, ratings (AV/BV), years of experience the COB doesn't settle, attorney roles, testimonial consent → client questions.
4. **Unverified law stays open:** if a newer act or case can't be confirmed from an official source, don't apply it.
5. **Apply from a change list** (exact old text → new text, finding ID, source), so every edit is exact and traceable; replace a phrase in several places only on purpose (e.g. body + meta description).
6. **Change log for the firm:** write `_ai-workflow/legal-changes.md` (before → after, file:line, source). Nothing is final until the firm approves it.
7. **Verify on the built site**, add a past-results disclaimer next to outcome testimonials, then add every item from the client's report to `_ai-workflow/client-reported.json` so the runner (CNT-12) catches it if it comes back.

---

## SK-13 Issue fixing & regression check

1. Fix in source, following `standard.md`. Keep each fix small and linked to a rule ID.
2. Rebuild, then re-check **that exact item**.
3. Find every other page that uses the changed include, layout or SCSS selector, and re-check one of each layout type.
4. Re-run the runner for the affected pages.
5. If a fix causes a new failure, revert it or adjust it. Never leave the page worse than before.

---

## SK-14 Final quality check & report

0. Every QA or legal report the client sends: add each item to `_ai-workflow/client-reported.json` (`id`, `what`, `file`, `text` = the exact text they flagged). The runner fails CNT-12 while any of that text is still on the site.

1. Run the production build: `JEKYLL_ENV=production bundle exec jekyll build`.
2. Run the runner one last time (full site for audits).
3. Confirm the done criteria in `standard.md §12`.
4. Write the report using the format in `agent.md §7`, and save it to `_ai-workflow/qa-report.md` for audits.
5. Prepare the **Ask Client** list and the ready-to-post client comments (SK-15).
6. Attach the PDFs: `site-qa-report.pdf` from the final runner run (button **Download PDF report**, or `node checklist-runner/pdf-report.js --site <report folder>`), plus `legal-content-audit.pdf` for law-firm sites (SK-12).

---

## SK-15 Client comments (Figma / Trello)

Use this for every item that needs a client or designer decision. Each comment must stand on its own: someone reading only the comment should understand the issue, see the numbers and know what to approve.

**Format**
```
[CC-01] <Page> · <Section> · <Rule ID>
Post on: Figma frame "<frame / layer>"  |  Trello card "<card>"
Comment:
<one-paragraph plain-language comment, see templates>
Status on dev: Not changed | Applied on dev, please confirm
```

### Template: colour contrast
1. Measure: foreground hex, background hex, font size/weight → ratio (WCAG: 4.5:1 normal text, 3:1 for ≥ 24px or ≥ 19px bold).
2. Find the **nearest passing colour** in the same hue (darken or lighten in small steps). Prefer an existing `_variables.scss` colour if one passes.
3. Comment:
> Hi! On the **Homepage › FAQ** section, the inactive FAQ numbers use **#B8B8B8 on #FFFFFF**, a contrast ratio of **1.9:1**. Accessibility (WCAG AA) needs at least **4.5:1** for text this size. We suggest **#767676** (ratio **4.54:1**). It is very close visually and passes. Please confirm this colour, or send a preferred alternative that passes.

### Template: content does not match the live site / client content
> Hi! On **/about/ › "Our Experience"**, the new design text differs from the current live page (https://www.robertmuir.com/about/).
> **Live site:** "…helping others since 1991, more than 35 years…"
> **Design / dev:** "…more than 37 years of experience…"
> Which version is correct? Until you confirm, dev shows **the live-site wording**.

Variants:
- **Live page not found:** "We could not find a live page for *Guardianships* (checked the sitemap, site search and archive). Please send the content for this page, or confirm we should leave it out at launch."
- **Several candidate pages:** list the URLs and ask which one is the source.
- **Live content missing from the design:** list the missing headings/paragraphs and ask "keep, move or drop?"

### Template: COB / business info
> Hi! The COB lists the CTA phone as a **Call Tracking Number**, but we have not received one, so the site uses **724-349-6020** everywhere. Please send the tracking number (and the CallRail script, if any) and we will update every phone link.

### Template: legal / ethics (approval needed, never edit silently)
> Hi! On **/blog/what-is-a-misdemeanor/**, the text says an M3 carries "up to 90 days and a $5,000 fine" and links to 30 Pa.C.S. § 923 (Fish & Boat Code). Under the Crimes Code (18 Pa.C.S. § 1104) an M3 is **up to 1 year and $2,500**. Suggested wording: "*…a third-degree misdemeanor can carry up to one year in jail and a fine of up to $2,500.*" Please approve or edit.

### Template: design gap
> Hi! The **Practice Areas** frame has no mobile (375px) layout for the 3-column card grid. On dev we stacked the cards in one column with the same spacing as the homepage cards. Please confirm, or add a mobile frame.

**Posting rules:** the agent posts to Figma or Trello only when the developer asks for it in the session. It then lists each comment it posted, with the link.
