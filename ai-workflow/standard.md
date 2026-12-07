# standard.md: Development Standards (all Jekyll projects)

These are the common standards for every project. Rule IDs in **[brackets]** match `../PROJECT-STANDARDS.md`, which the automated checklist runner uses. If this file and `PROJECT-STANDARDS.md` ever disagree, `PROJECT-STANDARDS.md` wins, and the agent reports the conflict.

---

## 1. Jekyll architecture & conventions

- **Edit source only:** `_pages`, `_pageshtml`, `_misc`, `_practice-areas*`, `_blogposts`, `_attorney(s)`, `_includes`, `_layouts`, `_data`, `assets/`, `_config.yml`, `vercel.json`. Never edit `_site/`.
- **Page content lives in front matter**, not in `_data/*.yml`. Long text uses a `|` block and `markdownify`. [HTML-01]
- **Follow the existing pattern.** Copy the closest existing page and its front matter keys. Front matter keys must match `admin/config.yml` (Decap CMS) field names exactly, e.g. `titlebar.h1Headline` and `seo.sitemap`. [CFG-08]
- **Permalinks:** lowercase, hyphenated, trailing slash. Old URLs get a **301** in `vercel.json`. [HTML-07]
- **Includes** take parameters rather than duplicating markup. Do not hard-code values that exist in `_config.yml` (`site.phone`, `site.company`, `site.url`). A layout must never fall back to a hard-coded phone number.
- **Collections:** a new collection needs `output: true`, a permalink pattern, admin fields and sitemap inclusion. [SEO-07]
- **Config:** `url` uses https with no trailing slash; `company` and `phone` are set. [CFG-01, CFG-02]
- **Clean-up:** remove `htaccess`, `README-for-html-websites.md`, `search.md` (if there is no search), `_components`, unused JS, audit scripts and `wp-content/` leftovers. [CFG-03…06, PERF-02]
- **Production mode** must build without errors: `JEKYLL_ENV=production bundle exec jekyll build`. Minifier enabled. [CFG-07]

## 2. HTML semantics & accessibility (WCAG 2.1 AA)

- **One `<h1>`**, and it is the first heading. Headings go in order with no skipped levels, including footer widget titles on short pages. [HTML-02]
- Homepage h1/h2 match the prior site, unless SEO signed off on a new h1. [HTML-03]
- Landmarks: one `<header>`, `<main>`, `<footer>`; **no nested `<nav>`** (a layout wrapper and the include must not both open `<nav>`).
- Every `<a>`/button has a real `href` (no `#`, empty or placeholder). "Read more" links get an `aria-label` that names the target. [HTML-06]
- External links: `target="_blank" rel="noopener"`. In Markdown use `{: target="_blank" rel="noopener"}`. Do not rely on client-side JS to add it.
- Images have descriptive `alt`; decorative images use `alt=""`. [IMG-03]
- Iframes (maps, video) have a `title`.
- Form fields have `<label>`s. The phone field is `required` and `type="tel"`. Field `name`s are capitalised ("Name", "Phone Number"). [FRM-01, FRM-02]
- Legal sites: an "I have read the disclaimer" checkbox **linking to `/disclaimer/`**, not a modal button. [FRM-06]
- Colour contrast is 4.5:1 for body text and 3:1 for large text, including inactive states (FAQ numbers, tabs). [CSS-09, A11Y-02]
- No commented-out unused HTML, no lorem ipsum. [HTML-04, HTML-05]
- Valid HTML (W3C). [HTML-11]

## 3. CSS / SCSS

| Rule | ID |
|---|---|
| No `calc()` | CSS-01 |
| No `vw`/`vh`/`vmin`/`vmax` for layout or spacing | CSS-02 |
| Flexbox, not `display: grid` | CSS-03 |
| Only `/*** SECTION ***/` banner comments | CSS-04 |
| Unitless `line-height` (70px / 60px → `1.1667`) | CSS-05 |
| No `text-transform: uppercase/capitalize` on h1–h6 (or heading classes) | CSS-06 |
| Colours from `_variables.scss` | CSS-07 |
| No horizontal scroll at any width | CSS-10 |

**Breakpoints** (desktop design width 1920): `1690`, `1440`, `1100`, `991` (iPad portrait, stacks), `767` (mobile), `480`. [CSS-08]
Write desktop first, then add `max-width` media queries in that order inside the same partial.

Third-party CSS (slick, bootstrap, `*.min.css`, `vendor/`) is exempt from these rules, but its unused font formats (`.ttf`, `.eot`) should be removed where that is safe.

## 4. JavaScript

- No console errors on any page. [PERF-03]
- Load only the scripts a page uses. Remove unused files from `assets/js/` and `global-scripts.html`. [PERF-02]
- Initialise once. Guard against double init, e.g. a load-more script that runs both on `DOMContentLoaded` and from an include.
- Use `defer` for non-critical scripts. No render-blocking third-party scripts in `<head>` except the required analytics.
- Reveal animations use the GSAP classes (`fadeUp`, `fadeLeft`, `fadeRight`, `fadeIn`, `data-fade-stagger`). [HTML-10]
- Copyright year set by the template script, not hard-coded. [CON-07]
- Call-tracking (e.g. CallRail) and chat widgets go in `additional-scripts.html`, only when the client has confirmed them.

## 5. SEO

- `seo.titletag` (≤ 60 chars) and `seo.description` (70–160 chars) on every page. Never leave the "Need to add…" default, and never use a 300-character WordPress excerpt ending in `[…]`. [SEO-01, SEO-03]
- No HTML entities in output (`&#39;`, `&amp;`, `&hellip;`). Avoid `| escape` on titles. [SEO-02]
- The firm name appears **once** in a title tag (the layout may already append it).
- No duplicate titles or descriptions across pages.
- `sitemap: true` on every indexable page; `sitemap.xml` is valid and has no 404s. [SEO-05, SEO-06]
- `sitemap: false` on the `_misc` utility pages: `404.md`, `thank-you.md`, `accessibility-statement.md`, `disclaimer.md`, `sitemap.md`. [SEO-11]
- Long text in front matter: use `|` (pipe) when line breaks must stay as typed (addresses, lists, code); use `>` (greater than) for long paragraphs so wrapped lines show as one continuous line. [HTML-12]
- JSON-LD schema (LegalService / Attorney / FAQPage) where the SEO card asks for it. It must parse, and old Yoast schema must be removed.
- Favicon, `og:image` and `theme-color` set. [SEO-09]
- No FindLaw links or badges (except in-text blog citations). [SEO-10]
- RSS: `jekyll-feed` points at the real posts collection, and the `<link rel="alternate">` sits in `<head>`. [CFG-09]
- Redesign: the homepage title/description match the live site or have SEO approval; every live URL resolves or redirects. [SEO-04, CNT-07]

## 6. Images & media

- Formats: `.webp` for photos and the logo (not SVG for the logo). [IMG-04]
- **Above the fold** (hero/titlebar): **no lazy loading**. Preload the hero image if it is the LCP element.
- **Below the fold:** `class="lazyload"` + `data-src`. [IMG-01]
- Below-the-fold homepage images use `<picture>` with a mobile `source`. [IMG-02]
- Target sizes: hero ≤ 200 KB, content images ≤ 100 KB, backgrounds ≤ 200 KB. Set `width`/`height` (or aspect-ratio) to avoid layout shift.
- Run the compression script before launch. [IMG-05]
- Bring over PDFs and media from the old site (wp-content, Dropbox). [IMG-06]

## 7. Fonts

- `woff2` (or `woff`) only. [FNT-01]
- Preload the hero/titlebar fonts at the bottom of `header-meta-include.html`. [FNT-02]
- `font-display: swap`.

## 8. Performance targets (PageSpeed Insights, mobile and desktop)

| Metric | Target |
|---|---|
| Performance | ≥ 90 desktop, ≥ 80 mobile (report the actual score) |
| Accessibility / Best Practices / SEO | ≥ 95 (fix every listed error) |
| LCP | ≤ 2.5 s |
| CLS | ≤ 0.1 |
| INP / TBT | INP ≤ 200 ms; TBT ≤ 200 ms |

"Page is blocked from indexing" is expected on dev. Ignore it. [PERF-01]
Test the homepage plus every **unique layout** (practice area, attorney, blog post, blog listing, contact).

## 9. Browser & device compatibility

- Chrome, Safari (macOS + iOS), Firefox, Edge, latest two versions. [RES-02]
- Widths: 2560, 1920, 1690, 1440, 1366, 1280, 1024, 991, 768, 375. [RES-01]
- Touch: dropdowns, mobile menu, accordions and sliders work by tap. [NAV-01]
- The mobile theme colour shows on Android Chrome and iOS Safari. [RES-03]

## 10. Content accuracy & consistency

- **NAP is consistent everywhere** (nav, footer, CTAs, title tags, schema, content, videos) and matches the COB and GMB. One phone format, e.g. `724-349-6020`. [CON-01…05]
- Every phone number on a page is a `tel:` link. [CON-02]
- Firm name, attorney names, number of attorneys, years of experience, client counts and ratings are **the same on every page** and match the COB.
- State and county names are correct for the firm's state (e.g. *Indiana County, PA* ≠ *State of Indiana*).
- No leftover template copy from another firm ("Better Know Bo"), no placeholder statutes (`XX-XX-XXX`), no truncated testimonials (`[...]`).
- Testimonials are not repeated and each has a name or initials. [CNT-02]
- Utility pages (thank you, privacy, accessibility, disclaimer, 404, sitemap) show **no** contact form or "Free Consultation" button. [FRM-04]

## 11. Legal & ethics content standard (law firm sites)

The agent **flags** these issues and **never rewrites** them without approval:

- **Legal accuracy:** penalties, classes, fines, statutes of limitation, license suspensions, procedures. They must match the firm's **state** and be **current law**. Flag content copied from another state, or law that has been repealed or amended.
- **Advertising ethics** (ABA Model Rules 7.1–7.3 + the state's version):
  - No unverifiable superlatives ("best", "top", "premier", "leading", "unmatched").
  - "Expert"/"specialist"/"specializes" only with certification by an accredited body that is named on the page.
  - Results claims and outcome testimonials need context plus a **past-results disclaimer**.
  - Firm size wording (singular/plural, "former prosecutors") matches reality.
  - No guarantees or implied outcomes ("will get you acquitted").
- Severity: **High** = wrong law or a false fact on an indexed page. **Medium** = ethics wording or a likely error. **Low** = a wording or consistency issue.

## 12. QA & testing requirements

A page is **done** only when:

1. Every `checklist.md` item that applies is checked as PASS, FIXED or ASK CLIENT (none left blank).
2. The checklist runner shows no **Must fix** item for the page (or each remaining one is explained).
3. The production build succeeds.
4. Responsive check is done at all widths in §9, with no horizontal scroll.
5. PageSpeed scores are recorded (§8).
6. axe/WAVE shows 0 serious or critical issues.
7. The content has been compared with its source (live, client doc or mockup), and the differences are listed.
8. The report (agent.md §7) has been delivered.
