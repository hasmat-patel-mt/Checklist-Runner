# checklist.md: Page Verification Checklist

The points the agent checks for **every page**. Edit this file to add or change checks; `agent.md` does not need to change.

**Status values:** `PASS` · `FIXED` · `FAIL` · `ASK` (client/developer) · `N/A` · `NOT VERIFIED` (the check could not run; give the reason)
**How:** `AUTO` = the checklist runner checks it · `AI` = the agent checks it by reading code or the browser · `MANUAL` = a human must confirm
IDs in the *Std* column refer to `../PROJECT-STANDARDS.md`.

---

## A. Global project requirements (check once per project, then again before launch)

| ID | Check | How | Std |
|---|---|---|---|
| G-01 | The COB has been read. Phone, email, address, fax, attorneys, practice areas, states/counties and call-tracking needs are noted in `project-brief.md` | AI | CNT-01 |
| G-02 | Trello card read; open items listed; client questions already asked are not asked again; anything needed from the client (videos, images, testimonials) is assigned on the card | AI | CNT-05 |
| G-03 | `_config.yml`: `url` https with no trailing slash, `company`, `phone` = COB | AUTO | CFG-01/02, CON-01 |
| G-04 | Call-tracking number / script added if the COB asks for it (otherwise ASK) | AI | — |
| G-05 | Header, footer, mobile nav: phone `tel:` link, phone icon on mobile, address matches COB/GMB | AUTO | CON-02/03/04 |
| G-06 | Footer: privacy, accessibility (in the copyright bar), disclaimer (legal only), social links to the client's own accounts, dynamic year | AUTO | CON-06/07/08 |
| G-07 | Nav, mobile menu and sidebar list the same pages; dropdowns work on desktop and touch | AUTO+MANUAL | NAV-01/02/03 |
| G-08 | Clean-up: htaccess, README-for-html, `_components`, unused `search.md`, unused JS, audit files, `wp-content/` and unused commented-out HTML removed; no working files (README, `.xlsx`, `_ai-workflow/`) in the built site | AUTO | CFG-03…06, PERF-02, HTML-04, CFG-11 |
| G-09 | Production build passes; minifier on | AUTO | CFG-07 |
| G-10 | Favicon, manifest icons, `og:image`, `theme-color`; logo is `.webp`, not `.svg` | AUTO | SEO-09, IMG-04 |
| G-11 | `sitemap.xml` valid, complete (new collections included), no 404s; RSS feed has entries and is linked in `<head>`; `site:` Google search of the live domain shows no 404s | AUTO+MANUAL | SEO-06, SEO-07, SEO-08, CFG-09 |
| G-12 | Admin panel (`admin/config.yml`) fields match the front matter in every collection | AI | CFG-08 |
| G-13 | Fonts woff/woff2 only; hero fonts preloaded | AUTO | FNT-01/02 |
| G-14 | Formspree: action, `_next` → thank-you, routed to the COB email(s) (dashboard = MANUAL) | AI+MANUAL | FRM-03 |
| G-15 | Third-party add-ons on the live site (chat, reviews, call tracking, IG feed) are listed and requested from the client | AI | — |
| G-16 | Issues the client already reported (`_ai-workflow/client-reported.json`, filled from every client QA/legal report) are fixed or recorded as a client decision | AUTO | CNT-12 |
| G-17 | `_misc/` utility pages (404, thank-you, accessibility-statement, disclaimer, sitemap) have `sitemap: false` | AUTO | SEO-11 |

## B. Live site / content source (redesign projects)

| ID | Check | How | Std |
|---|---|---|---|
| L-01 | The content source for the page is recorded (client doc / mockup / live URL) | AI | — |
| L-02 | Live page found. If it was 404, renamed or merged, candidates were found with SK-04 and **the developer confirmed** one | AI | CNT-07 |
| L-03 | All headings, paragraphs, lists, FAQs, badges, PDFs, videos and images from the source are on the dev page (`live-compare` report attached; coverage ≈ 100% on migrated pages); PDFs and media from the old site downloaded | AUTO+AI | CNT-03/04, IMG-06 |
| L-04 | Client-provided content used where it exists; conflicts with the live site listed | AI | — |
| L-05 | Old URL → new URL mapping is in `project-brief.md`; renamed URLs have a 301 in `vercel.json` | AUTO | HTML-07, CNT-07 |
| L-06 | Old phone, firm name and address in the migrated text replaced with COB values | AUTO | CNT-08 |
| L-07 | WordPress/FindLaw leftovers removed (shortcodes, `[…]` excerpts, FindLaw links, tracking parameters) | AUTO | SEO-10 |
| L-08 | Homepage h1/h2, title and description match the live site, or SEO signed off | AUTO | HTML-03, SEO-04 |
| L-09 | Live content source recorded: saved page, direct or Wayback (with snapshot date). If none worked, marked NOT VERIFIED and the developer saved the page from their browser | AUTO+AI | — |

## C. Page-specific requirements

| ID | Check | How | Std |
|---|---|---|---|
| P-01 | Trello items for this page are all done (list each one) | AI | — |
| P-02 | Page is built on the right layout/collection; front matter follows the existing pattern | AI | HTML-01 |
| P-03 | `title` in Title Case; permalink lowercase | AUTO | HTML-09, HTML-07 |
| P-04 | Page is in nav/mobile/sidebar where it belongs | AUTO | NAV-02 |
| P-05 | Utility pages (thank you, privacy, accessibility, disclaimer, 404, sitemap) have **no** form or CTA button, and keep FUEL template content | AUTO | FRM-04/05 |
| P-06 | Long front matter text uses the pipe sign where line breaks must stay (addresses, lists, code) and `>` for long paragraphs | AUTO | HTML-12 |

## D. Content

| ID | Check | How | Std |
|---|---|---|---|
| C-01 | No lorem ipsum, `XX` placeholders, another firm's name or template leftovers | AUTO+AI | HTML-05 |
| C-02 | No truncated text (`[...]`) and no duplicated testimonials; each testimonial has a name or initials | AUTO | CNT-02 |
| C-03 | Firm name, attorney names and count, years of experience, client counts and ratings are the same on every page and match the COB | AUTO+AI | CNT-09 |
| C-04 | State, county and city names are correct for the firm's state | AI | — |
| C-05 | Spelling and grammar (non-legal) | AI | — |
| C-06 | **Legal accuracy:** statutes, penalties and procedures are correct and current for the state, with no other state's law linked (SK-12). Flag only | AUTO+AI | CNT-11 |
| C-07 | **Ethics:** no unverified superlatives, expert/specialist wording, results or guarantees; testimonials have a past-results disclaimer. Flag only | AUTO+AI | CNT-10 |
| C-08 | Phone numbers in the text and in videos match the COB | AUTO+MANUAL | CON-05 |

## E. Design & responsive

| ID | Check | How | Std |
|---|---|---|---|
| D-01 | Matches the design frame at 1920 (sections, spacing, type, colours, images, buttons, hover) | AI | CNT-03 |
| D-02 | Matches the mobile design (or a sensible stack if there is no mobile frame; ASK if unclear) | AI | — |
| D-03 | No horizontal scroll at 2560 / 1920 / 1690 / 1440 / 1366 / 1280 / 1024 / 991 / 768 / 375; breakpoints follow 1690 / 1440 / 1100 / 991 / 767 / 480 | AUTO+AI | CSS-10, RES-01, CSS-08 |
| D-04 | No overlap or clipping; tap targets ≥ 44px; menu switches at the right breakpoint | AI | — |
| D-05 | CSS rules: no calc, no vw/vh, flex not grid, banner comments only, unitless line-height, no heading text-transform, colour variables | AUTO | CSS-01…07 |
| D-06 | Browser check: Chrome, Safari, Firefox, Edge; mobile theme colour | MANUAL | RES-02/03 |
| D-07 | GSAP fade classes on reveal sections | AI | HTML-10 |

## F. Functional

| ID | Check | How | Std |
|---|---|---|---|
| F-01 | Internal links return 200 and are lowercase; no `#`, empty or placeholder hrefs | AUTO | HTML-06/07/08 |
| F-02 | External links work and use `target="_blank" rel="noopener"` (also in Markdown) | AUTO+AI | — |
| F-03 | `tel:`, `mailto:` and map links are correct; a fax number is not a `tel:` link | AUTO | CON-02, CON-09 |
| F-04 | Every designed button and CTA goes to the right page | AUTO | NAV-04 |
| F-05 | Form: phone field required, `type="tel"`, labels, capitalised names, disclaimer checkbox → `/disclaimer/` (legal) | AUTO | FRM-01/02/06 |
| F-06 | No JS console errors; no double initialisation; sliders, accordions, tabs and load-more work | AUTO+AI | PERF-03 |
| F-07 | Blog search and load-more work and are styled (if used) | MANUAL | CFG-10 |

## G. SEO & accessibility

| ID | Check | How | Std |
|---|---|---|---|
| S-01 | `seo.titletag` ≤ 60, `seo.description` 70–160, no "Need to add…" defaults | AUTO | SEO-01/03 |
| S-02 | No entities (`&#39;`, `&amp;`) in output; firm name not doubled in the title | AUTO | SEO-02 |
| S-03 | No duplicate title or description with another page | AUTO | — |
| S-04 | `sitemap: true` and present in `sitemap.xml` | AUTO | SEO-05 |
| S-05 | JSON-LD present (if required) and it parses | AI | — |
| S-06 | One h1, first heading, no skipped levels (including the footer on short pages) | AUTO | HTML-02 |
| S-07 | axe scan: 0 serious/critical; contrast passes including inactive states | AUTO | A11Y-01/02, CSS-09 |
| S-08 | Alt text, link names (visible text is part of the name), iframe titles, form labels, no nested `<nav>` | AUTO+AI | A11Y-03, IMG-03 |
| S-09 | W3C validator: 0 errors (NOT VERIFIED if rate-limited) | AUTO | HTML-11 |

## H. Page speed & performance

| ID | Check | How | Std |
|---|---|---|---|
| PS-01 | PageSpeed **mobile** recorded for the landing (home) page: Perf / A11y / BP / SEO, LCP, CLS, TBT (runner PageSpeed report, Vercel link) | AUTO | PERF-01 |
| PS-02 | PageSpeed **desktop** recorded (same metrics) | AUTO | PERF-01 |
| PS-03 | Targets met (Perf ≥ 80 mobile / ≥ 90 desktop; others ≥ 95; LCP ≤ 2.5 s; CLS ≤ 0.1; TBT ≤ 200 ms), or the cause is named | AUTO+AI | — |
| PS-04 | LCP/hero image not lazy loaded, preloaded and webp; size ≤ 200 KB | AUTO+AI | IMG-01 |
| PS-05 | Below-the-fold images lazy loaded, with a mobile `<picture>` source; width/height set | AUTO | IMG-01/02 |
| PS-06 | No unused or render-blocking scripts; third-party scripts deferred | AUTO+AI | PERF-02 |
| PS-07 | Image compression script run before launch | MANUAL | IMG-05 |
| PS-08 | Live vs dev comparison video recorded (webpagetest) before launch | MANUAL | CNT-06 |

---

## Report table (copy into `_ai-workflow/qa-report.md`)

The checklist runner writes this table for you after every run: `reports/<date>/checklist-status.md` (and `.html`), with each row pre-filled as PASS, FAIL, CHECK, NOT VERIFIED or TO DO. Copy it and finish the TO DO / CHECK / NOT VERIFIED rows.

```
| ID | Status | Notes / file:line |
|----|--------|-------------------|
| G-01 | PASS | |
```

## Adding a check
1. Add a row in the right section with the next ID.
2. If the runner should check it automatically, also add it to `PROJECT-STANDARDS.md` and the runner (see `checklist-runner/README.md → Adding a rule`).
