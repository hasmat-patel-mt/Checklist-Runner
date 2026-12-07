# Project Standards & Rules

These rules are shared by every Jekyll project. The checklist runner reads the site name, phone number, live link and collections from each project's own `_config.yml`.

Every rule has an ID. The checklist runner (`checklist-runner/`) checks the ones marked **[AUTO]** and lists the **[MANUAL]** ones in its report so nothing is skipped.

---

## 1. CSS / SCSS rules

| ID | Rule | Check |
|---|---|---|
| CSS-01 | Never use `calc()`. It breaks the minifier. Use the actual value you need. | [AUTO] |
| CSS-02 | Never use `vw`, `vh`-based widths, `vmax` or `vmin` for layout or spacing. Use px, %, max-width and media queries. | [AUTO] |
| CSS-03 | Use flexbox for layout. Do not use `display: grid`. | [AUTO] |
| CSS-04 | No inline comments in SCSS. Only section banners in the form `/*** SECTION NAME ***/`. | [AUTO] |
| CSS-05 | `line-height` is always unitless. Convert design px to a ratio: 70px on 60px text = `1.1667`. | [AUTO] |
| CSS-06 | No `text-transform: uppercase` or `capitalize` on h1–h6 (except the inline style on the category page h1). Type the text in the case you want. | [AUTO] |
| CSS-07 | Use variables from `_variables.scss` for colours. Do not hard-code hex values that already have a variable. | [AUTO] |
| CSS-08 | Breakpoints: 1690, 1440, 1100, 991 (iPad portrait, stacks), 767 (mobile), 480. Desktop design width 1920. | [MANUAL] |
| CSS-09 | Text colour must pass WCAG AA contrast (4.5:1 for body text, 3:1 for 24px+ / 19px bold). | [AUTO] |
| CSS-10 | No horizontal scroll at any width (no 100vw backgrounds; give full-width sections their own `.container-wrapper`). | [AUTO] |

## 2. HTML / Jekyll structure

| ID | Rule | Check |
|---|---|---|
| HTML-01 | Page content lives in front matter, not in `_data/*.yml`. Long text uses a markdown block (`|`) and `markdownify`. | [MANUAL] |
| HTML-02 | One `<h1>` per page. It must be the first heading. Headings go in order h1 → h2 → h3 with no skipped levels. | [AUTO] |
| HTML-03 | Homepage h1/h2 must match the prior site. If the design has a new h1, comment for SEO to check. | [AUTO, redesign mode] |
| HTML-04 | Remove commented-out HTML that is not used (desktop nav, mobile nav, footer, anywhere). | [AUTO] |
| HTML-05 | No lorem ipsum, filler text, template placeholders (`XX-XX-XXX`, "Section XX") or text cut off with `[...]`. Ask the designer, or add an "Ask Client" item. | [AUTO] |
| HTML-06 | Every `<a>` and button has a real `href` (no `#`, no empty, no missing). | [AUTO] |
| HTML-07 | All internal links are lowercase. Old URLs get 301 redirects in `vercel.json`. | [AUTO] |
| HTML-08 | No broken links (404 checker). | [AUTO] |
| HTML-09 | Page `title` field in front matter uses proper capitalization. | [AUTO] |
| HTML-10 | Use the GSAP fade classes (`fadeUp`, `fadeLeft`, `fadeRight`, `fadeIn`) for reveal animations. Use `data-fade-stagger` for faster lists. | [MANUAL] |
| HTML-11 | HTML must validate (W3C Markup Validation Service). | [AUTO, optional] |
| HTML-12 | Long text in front matter uses a YAML text block: the pipe sign when line breaks must stay as typed (addresses, lists, code), the greater-than sign (`>`) for long paragraphs so wrapped lines show as one continuous line. | [AUTO, warning] |

## 3. SEO

| ID | Rule | Check |
|---|---|---|
| SEO-01 | Every page has `seo.titletag` and `seo.description` in front matter, not the "Need to add…" default. | [AUTO] |
| SEO-02 | Title and description show no odd characters: `&#39;`, `&amp;hellip;`, `&amp;`, `&hellip;` etc. Use plain `&` and `'`. | [AUTO] |
| SEO-03 | Title tag ≤ 60 characters, description 70–160 characters. | [AUTO, warning] |
| SEO-04 | Homepage title tag and description match the prior site, or SEO has approved the new ones. | [AUTO, redesign mode] |
| SEO-05 | Every page that belongs on the sitemap has `sitemap: true` in its front matter. | [AUTO] |
| SEO-06 | `sitemap.xml` lists all pages, is valid XML, and has no 404 URLs. Compare live vs dev sitemap. | [AUTO] |
| SEO-07 | New collections are added to `sitemap.xml` when their pages should be listed. | [AUTO] |
| SEO-08 | `site:` Google search for the live domain: every result works (no 404s), nothing missing. | [MANUAL] |
| SEO-09 | Favicon, social share image (`og:image`) and a real `theme-color` are set. | [AUTO] |
| SEO-10 | No FindLaw links or badges anywhere (except in-text blog links). | [AUTO] |
| SEO-11 | The utility pages in `_misc` (404.md, thank-you.md, accessibility-statement.md, disclaimer.md, sitemap.md) have `sitemap: false`. | [AUTO] |

## 4. Contact details & footer

| ID | Rule | Check |
|---|---|---|
| CON-01 | Phone number matches the COB and Google My Business, and is set in `_config.yml → phone`. Check nav, title tags, descriptions and content. | [AUTO] |
| CON-02 | Every phone number written on a page is a clickable `tel:` link with the correct number. | [AUTO] |
| CON-03 | Mobile nav has a phone icon linked to the phone number. | [AUTO] |
| CON-04 | Address matches the COB and Google My Business. | [AUTO, needs COB] |
| CON-05 | Video phone numbers match the COB. The runner lists every video (and checks caption files); watch each one to confirm. | [AUTO, review] |
| CON-06 | Footer: privacy policy, accessibility statement, social links. Disclaimer link **only** for legal sites. Accessibility link is in the copyright section. | [AUTO] |
| CON-07 | Copyright year is not hard-coded; the template script sets it. | [AUTO] |
| CON-08 | Social media links work and point to the client's own accounts (not empty, not the network homepage, same accounts as the old site). | [AUTO] |
| CON-09 | A fax number is plain text, not a `tel:` link (phones would dial a fax line). | [AUTO] |

## 5. Forms & special pages

| ID | Rule | Check |
|---|---|---|
| FRM-01 | Forms have a phone number field and it is `required`. | [AUTO] |
| FRM-02 | Form field `name` attributes are capitalized and clean ("Name", "Phone Number", "Email") so the email looks right. | [AUTO] |
| FRM-03 | Submit the contact form; no errors and the email looks correct. | [MANUAL] |
| FRM-04 | Thank you, privacy policy, accessibility statement, disclaimer and 404 pages show **no** contact form or contact button. Use `{% unless page.bodyClass == "disclaimer" %}…{% endunless %}`. | [AUTO] |
| FRM-05 | 404, disclaimer, accessibility statement and privacy policy keep the FUEL template content. Do not copy the old site's content. | [MANUAL] |
| FRM-06 | Legal sites only: "I have read the disclaimer" checkbox with a link to the disclaimer. | [MANUAL, legal sites only] |

## 6. Images, fonts & performance

| ID | Rule | Check |
|---|---|---|
| IMG-01 | Images below the hero/titlebar use the lazyloading script (`class="lazyload"` + `data-src`). | [AUTO] |
| IMG-02 | Below-the-fold images supply a mobile size (`<picture>` with a mobile `source`), especially on the homepage. | [AUTO, warning] |
| IMG-03 | Every `<img>` has descriptive `alt` text. | [AUTO] |
| IMG-04 | Logo is `.webp`, not `.svg` (SVG logos go blurry on some phones/tablets). | [AUTO] |
| IMG-05 | Run the image compression script before launch. | [MANUAL] |
| IMG-06 | Download PDFs and media hosted on the old site (wp-content, Dropbox, Google `site:` search) and bring them over. | [MANUAL] |
| FNT-01 | Only `woff` and `woff2` font files. | [AUTO] |
| FNT-02 | Preload the fonts used in the hero/titlebar at the bottom of `header-meta-include.html`. | [AUTO] |
| PERF-01 | PageSpeed Insights: Performance, Best Practices, Accessibility and SEO checked and errors fixed (ignore "Page is blocked from indexing"). Homepage + a few internal pages. | [MANUAL] |
| PERF-02 | Clean up `_includes/global-scripts.html`; remove scripts that are not used. | [AUTO, review] |
| PERF-03 | No JavaScript console errors. | [AUTO] |

## 7. Navigation & responsive

| ID | Rule | Check |
|---|---|---|
| NAV-01 | Dropdown menus work on desktop and mobile. | [MANUAL] |
| NAV-02 | Mobile menu shows the same pages as the internal side navigation. | [MANUAL] |
| NAV-03 | Child pages in side nav and mobile menu are styled (add a test child page, then delete it). | [MANUAL] |
| NAV-04 | Click every designed button; nothing broken on the pages they lead to. | [AUTO] |
| RES-01 | Check 2560, 1920, 1690, 1440, 1366, 1280, 1024, 991/768 and 375 widths. | [AUTO for overflow] |
| RES-02 | Browser/device compatibility (BrowserStack): Safari, Chrome, Firefox, Edge. | [MANUAL] |
| RES-03 | Mobile theme colour shows in Android Chrome / iPhone Safari. | [MANUAL] |

## 8. Accessibility

| ID | Rule | Check |
|---|---|---|
| A11Y-01 | No accessibility errors: the axe-core scan (WCAG 2.1 AA, the same kinds of errors WAVE finds) passes on every checked page. | [AUTO] |
| A11Y-02 | Colour contrast passes WCAG AA (see CSS-09). | [AUTO] |
| A11Y-03 | Images have alt text, links have discernible text, form fields have labels. | [AUTO] |

## 9. Config & project clean-up

| ID | Rule | Check |
|---|---|---|
| CFG-01 | `_config.yml → url` uses `https` and has **no** trailing slash. | [AUTO] |
| CFG-02 | `_config.yml → company` is set. | [AUTO] |
| CFG-03 | Delete `htaccess` (not needed on Vercel). | [AUTO] |
| CFG-04 | Delete `README-for-html-websites.md`. | [AUTO] |
| CFG-05 | Delete `search.md` if search is not set up on the site. | [AUTO] |
| CFG-06 | Remove the `_components` collection. | [AUTO] |
| CFG-07 | Test in production mode: `JEKYLL_ENV=production bundle exec jekyll serve`. | [AUTO, production build option] |
| CFG-08 | Admin panel set up; front matter in `_pages`, `_pageshtml` and other collections matches the admin panel fields side by side. | [MANUAL] |
| CFG-09 | RSS feed set up if the site has one. | [MANUAL] |
| CFG-10 | Blog (if any): search bar works, results styled like the blog landing page, "load more" button styled. | [MANUAL] |
| CFG-11 | No working files are published: README files, audit reports (`.xlsx`, `.py`), `_ai-workflow/`, `CLAUDE.md` etc. are in `exclude:` in `_config.yml` or deleted. | [AUTO, production build option] |

## 10. Content & handover

| ID | Rule | Check |
|---|---|---|
| CNT-01 | Read the COB first. | [MANUAL] |
| CNT-02 | Testimonials are not repeated, and every testimonial has the author's name or initials. Ask the client if more are needed. | [AUTO] |
| CNT-03 | Compare mockup / old site / Vercel dev site side by side so nothing is missed. | [MANUAL] |
| CNT-04 | Team/staff pages: all badges and content brought over from the live site. | [MANUAL] |
| CNT-05 | Assign Sydney to anything needed from the client (videos, images, testimonials). | [MANUAL] |
| CNT-06 | Record a live vs dev comparison video (webpagetest.org/video) and upload it to the card's Dropbox. | [MANUAL] |
| CNT-07 | Redesign: every live page exists on the dev site or has a 301 redirect in `vercel.json`; headings, content and PDFs from the live pages are brought over. | [AUTO, redesign mode] |
| CNT-10 | Attorney advertising wording: no unverifiable superlatives ("best", "top-rated", "leading", "#1"), no "specialist/specializes/expert" without certification, no guarantees. | [AUTO, review, legal sites only] |
| CNT-11 | Legal content states the firm's own state law: no links to another state's statutes or agencies (state is read from `_ai-workflow/project-brief.md` → State(s) of practice). | [AUTO, legal sites only] |
| CNT-12 | Issues the client already reported (`_ai-workflow/client-reported.json`) are fixed, or recorded as a client decision. | [AUTO] |
| CNT-09 | The same fact is stated the same way on every page: years of experience, number of clients/cases, Martindale-Hubbell rating (AV vs BV). | [AUTO, review] |
| CNT-08 | Phone, email and address on the site match the client's COB, which has the client's latest details. The COB is required for every run: add it in the runner's COB box (PDF, Word, text) or put it in `checklist/COB/<project folder name>/`. | [AUTO, needs COB] |

---

## Running the checklist

See `checklist-runner/README.md`. In short: double-click `Start Checklist.bat` (Windows) or `Start Checklist.command` (Mac), paste a page link or choose **Full site**, and click **Run checklist**. For a redesign, tick **Redesign project**, add the live link and upload the COB (PDF or Word). You get a report plus a ready-made prompt to paste into Claude Code to fix the issues.
