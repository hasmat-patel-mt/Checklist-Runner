// Downloadable PDF reports, printed with the installed Chrome:
//   1. Site QA report      – from a runner report folder (results.json + checklist status
//                            + PageSpeed + live comparison when present)
//   2. Legal content audit – from a findings file written by the AI agent (SK-12), see
//                            ai-workflow/legal-findings.template.json
// Branding (company name / logo) comes from checklist.config.json → "report"; nothing is hard-coded.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const { loadStandards } = require('./standards');
const { plain, CLIENT_INPUT } = require('./plain');

const RUNNER_DIR = path.join(__dirname, '..');

function readJson(file) {
	try {
		return JSON.parse(fs.readFileSync(file, 'utf8'));
	} catch (e) {
		return null;
	}
}
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function brand() {
	const cfg = readJson(path.join(RUNNER_DIR, 'checklist.config.json')) || {};
	const r = cfg.report || {};
	let logo = '';
	if (r.logo) {
		const file = path.isAbsolute(r.logo) ? r.logo : path.join(RUNNER_DIR, r.logo);
		if (fs.existsSync(file)) {
			const ext = path.extname(file).slice(1).toLowerCase();
			const mime = ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' ? 'image/jpeg' : 'image/' + ext;
			logo = 'data:' + mime + ';base64,' + fs.readFileSync(file).toString('base64');
		}
	}
	return { company: r.company || '', logo };
}

// ---------- shared print styles ----------

const CSS = `
@page { size: Letter; margin: 0.75in 0.8in 0.8in; }
* { box-sizing: border-box; }
html, body { margin: 0; }
body { font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif; color: #141414; font-size: 10.5pt; line-height: 1.5; }
.mono { font-family: Consolas, "Courier New", monospace; }
.kicker { font-size: 8.5pt; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; margin: 0 0 6px; }
h1 { font-family: "Arial Black", "Segoe UI Black", "Segoe UI", Arial, sans-serif; font-weight: 900; font-size: 34pt; letter-spacing: -0.03em; line-height: 1.05; margin: 0 0 22px; }
.logo { height: 46px; margin: 0 0 34px; display: block; }
.company { font-weight: 800; font-size: 13pt; margin: 0 0 34px; }
.rule { border: 0; border-top: 2.5px solid #141414; margin: 0; }
.verdict { display: flex; justify-content: space-between; align-items: center; padding: 14px 0; }
.verdict .lbl { font-size: 8.5pt; font-weight: 700; letter-spacing: .18em; }
.verdict .val { font-family: "Arial Black", "Segoe UI Black", Arial, sans-serif; font-weight: 900; font-size: 17pt; letter-spacing: .03em; }
.red { color: #d50000; } .amber { color: #b26a00; } .green { color: #0a7a3d; }
.meta { width: 100%; border-collapse: collapse; margin: 22px 0 18px; }
.meta th { text-align: left; font-size: 8pt; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; width: 130px; padding: 4px 0; vertical-align: top; }
.meta td { padding: 4px 0; font-size: 10.5pt; overflow-wrap: anywhere; }
.counts { width: 100%; border-collapse: collapse; margin-top: 8px; }
.counts th { text-align: left; font-size: 8pt; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; padding: 0 0 6px; border-bottom: 1.5px solid #141414; }
.counts td { font-family: "Arial Black", "Segoe UI Black", Arial, sans-serif; font-weight: 900; font-size: 16pt; padding: 6px 0; border-bottom: 1.5px solid #141414; }
.note { margin: 16px 0 0; font-size: 10.5pt; }
.page-break { break-before: page; }
.section-title { font-family: "Arial Black", "Segoe UI Black", Arial, sans-serif; font-weight: 900; font-size: 11pt; letter-spacing: .2em; text-transform: uppercase; border-top: 2.5px solid #141414; padding-top: 8px; margin: 0 0 14px; }
.sub-title { font-size: 9pt; font-weight: 800; letter-spacing: .18em; text-transform: uppercase; margin: 18px 0 6px; }
.item { break-inside: avoid; border-bottom: 1.5px solid #141414; padding: 14px 0 16px; }
.item-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.item-id { font-family: "Arial Black", "Segoe UI Black", Arial, sans-serif; font-weight: 900; font-size: 17pt; letter-spacing: -0.02em; }
.item-area { font-size: 8.5pt; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; margin-left: 10px; }
.tag { font-size: 8.5pt; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; white-space: nowrap; }
.claim { border-left: 4px solid #141414; padding: 1px 0 1px 12px; margin: 8px 0 10px; font-weight: 700; font-size: 11.5pt; line-height: 1.4; }
.claim.red { border-color: #d50000; color: #141414; } .claim.amber { border-color: #b26a00; color: #141414; }
.lab { font-size: 8pt; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; margin: 8px 0 2px; }
.ev { color: #555; font-size: 9pt; margin: 3px 0 0; overflow-wrap: anywhere; }
.src a, .src { color: #141414; text-decoration: underline; text-underline-offset: 2px; }
.loc { color: #555; font-size: 8.5pt; margin: 2px 0 6px; overflow-wrap: anywhere; }
table.grid { width: 100%; border-collapse: collapse; font-size: 9pt; margin: 6px 0 4px; }
table.grid th { text-align: left; font-size: 7.5pt; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; border-bottom: 1.5px solid #141414; padding: 5px 6px 5px 0; }
table.grid td { border-bottom: 1px solid #c8c8c8; padding: 5px 6px 5px 0; vertical-align: top; overflow-wrap: anywhere; }
table.grid tr { break-inside: avoid; }
.st { font-weight: 800; font-size: 8pt; letter-spacing: .06em; white-space: nowrap; }
ul.plain { margin: 6px 0 0; padding-left: 0; list-style: none; }
ul.plain li { padding: 6px 0 6px 18px; position: relative; break-inside: avoid; }
ul.plain li::before { content: "–"; position: absolute; left: 0; font-weight: 700; }
.end { color: #555; font-size: 9pt; margin-top: 14px; }
`;

function footerTemplate(text) {
	return '<div style="width:100%;font-family:Segoe UI,Arial,sans-serif;font-size:7.5pt;color:#333;padding:0 0.8in;display:flex;justify-content:space-between;"><span>' + esc(text) + '</span><span style="font-weight:700" class="pageNumber"></span></div>';
}

async function printPdf(html, out, footer) {
	const { findBrowser } = require('./runner');
	const browser = await require('./browser').launchBrowser();
	try {
		const page = await browser.newPage();
		await page.setContent(html, { waitUntil: 'load', timeout: 60000 });
		await page.pdf({ path: out, format: 'Letter', printBackground: true, displayHeaderFooter: true, headerTemplate: '<div></div>', footerTemplate: footerTemplate(footer), margin: { top: '0.75in', bottom: '0.8in', left: '0.8in', right: '0.8in' } });
	} finally {
		await browser.close();
	}
	return out;
}

function cover(b, kicker, title, verdict, vcls) {
	return (b.logo ? '<img class="logo" src="' + b.logo + '" alt="">' : b.company ? '<p class="company">' + esc(b.company) + '</p>' : '') + '<p class="kicker">' + esc(kicker) + '</p><h1>' + esc(title) + '</h1><hr class="rule"><div class="verdict"><span class="lbl">VERDICT</span><span class="val ' + vcls + '">' + esc(verdict) + '</span></div><hr class="rule">';
}

// ---------- 1. Site QA report ----------

function shortWhere(where, origin) {
	let w = String(where || '');
	if (origin) w = w.split(origin).join('');
	return w.replace(/^https?:\/\/[^/]+/, '');
}

function siteQaHtml(dir, b) {
	const res = readJson(path.join(dir, 'results.json'));
	if (!res) throw new Error('No results.json in ' + dir);
	const status = readJson(path.join(dir, 'checklist-status.json'));
	const ps = readJson(path.join(dir, 'pagespeed.json'));
	const lc = readJson(path.join(dir, 'live-compare.json'));
	const rules = loadStandards().rules;
	const o = res.options || {};
	let origin = '';
	try {
		origin = new URL(o.url).origin;
	} catch (e) {}

	// group issues by rule → FIX / WARN / CLIENT
	const by = new Map();
	for (const i of res.issues || []) {
		if (!by.has(i.id)) by.set(i.id, []);
		by.get(i.id).push(i);
	}
	const items = [];
	for (const [id, list] of by) {
		const r = rules[id] || { rule: id, section: '' };
		const p = plain(id, r);
		const kind = CLIENT_INPUT.has(id) ? 'client' : list.some((i) => i.severity === 'fail') ? 'fix' : 'warn';
		items.push({ id, r, p, kind, list });
	}
	const order = { fix: 0, warn: 1, client: 2 };
	// Most visible first (like a client QA report): visitors, old-vs-new, SEO, speed, clean-up, code tidiness.
	const impact = { visitor: 0, redesign: 1, seo: 2, speed: 3, cleanup: 4, code: 5 };
	items.sort((a, b2) => order[a.kind] - order[b2.kind] || (impact[a.p.area] ?? 3) - (impact[b2.p.area] ?? 3) || b2.list.length - a.list.length);
	const nFix = items.filter((x) => x.kind === 'fix').length;
	const nWarn = items.filter((x) => x.kind === 'warn').length;
	const nClient = items.filter((x) => x.kind === 'client').length;
	const open = status ? status.count['TO DO'] + status.count.CHECK + status.count['NOT VERIFIED'] : 0;
	const verdict = status ? status.verdict : nFix ? 'NEEDS FIXES' : 'IN PROGRESS';
	const vcls = verdict === 'NEEDS FIXES' ? 'red' : verdict === 'READY FOR REVIEW' ? 'green' : 'amber';

	const area = (p) => ({ visitor: 'What visitors see', redesign: 'Old site vs new site', seo: 'SEO', speed: 'Images, fonts & speed', code: 'Code', cleanup: 'Clean-up' })[p.area] || p.area || '';
	const block = (x) => {
		const tag = x.kind === 'fix' ? '<span class="tag red">FIX</span>' : x.kind === 'client' ? '<span class="tag amber">CLIENT</span>' : '<span class="tag">WARN</span>';
		const cls = x.kind === 'fix' ? 'red' : x.kind === 'client' ? 'amber' : '';
		const ev = x.list.slice(0, 6).map((i) => '<p class="ev">' + esc(shortWhere(i.where, origin)) + (i.detail ? ': ' + esc(String(i.detail).slice(0, 260)) : '') + '</p>').join('');
		const more = x.list.length > 6 ? '<p class="ev">and ' + (x.list.length - 6) + ' more in the run folder</p>' : '';
		const todo = x.p.todo || (x.list[0] && x.list[0].fix) || '';
		return '<div class="item"><div class="item-head"><div><span class="item-id">' + esc(x.id) + '</span><span class="item-area">' + esc(area(x.p)) + '</span></div>' + tag + '</div><div class="claim ' + cls + '">' + esc(x.r.rule.replace(/`/g, '')) + '</div><p class="lab">Found</p><p>' + esc(x.p.title) + ': ' + x.list.length + ' place' + (x.list.length > 1 ? 's' : '') + '. ' + esc(x.p.why || '') + '</p>' + ev + more + (todo ? '<p class="lab">Fix</p><p>' + esc(todo) + '</p>' : '') + '</div>';
	};

	const sections = [];
	const fixes = items.filter((x) => x.kind === 'fix');
	const warns = items.filter((x) => x.kind === 'warn');
	const clients = items.filter((x) => x.kind === 'client');
	if (fixes.length) sections.push('<div class="page-break"><p class="section-title">Fixes</p>' + fixes.map(block).join('') + '</div>');
	if (warns.length || clients.length) sections.push('<div class="page-break"><p class="section-title">Warnings</p>' + (warns.length ? '<p class="sub-title">Team</p>' + warns.map(block).join('') : '') + (clients.length ? '<p class="sub-title">Client</p>' + clients.map(block).join('') : '') + '</div>');

	if (ps && ps.rows && ps.rows.length) {
		const sts = (ps.meta && ps.meta.strategies) || ['mobile', 'desktop'];
		const rows = ps.rows
			.flatMap((r) => sts.map((st) => {
				const x = r[st];
				if (!x || !x.summary) return '<tr><td>' + esc(r.path) + (r.local ? ' (local)' : '') + '</td><td>' + st + '</td><td colspan="7">Not verified: ' + esc((x && x.error) || 'not run') + '</td></tr>';
				const s = x.summary;
				return '<tr><td>' + esc(r.path) + (r.local ? ' (local)' : '') + '</td><td>' + st + '</td><td>' + s.scores.performance + '</td><td>' + s.scores.accessibility + '</td><td>' + s.scores['best-practices'] + '</td><td>' + s.scores.seo + '</td><td>' + (s.lcp != null ? (s.lcp / 1000).toFixed(1) + ' s' : '–') + '</td><td>' + (s.cls != null ? s.cls.toFixed(2) : '–') + '</td><td class="st ' + (x.verdict === 'pass' ? 'green' : 'red') + '">' + (x.verdict === 'pass' ? 'PASS' : 'BELOW TARGET') + '</td></tr>';
			}))
			.join('');
		sections.push('<div class="page-break"><p class="section-title">Page speed</p><p>Engine: ' + esc((ps.meta && ps.meta.engines) || '') + '. Targets: Performance ≥ 80 mobile / ≥ 90 desktop · Accessibility, Best Practices, SEO ≥ 95 · LCP ≤ 2.5 s · CLS ≤ 0.1 · TBT ≤ 200 ms.</p><table class="grid"><thead><tr><th>Page</th><th>Device</th><th>Perf</th><th>A11y</th><th>BP</th><th>SEO</th><th>LCP</th><th>CLS</th><th>Result</th></tr></thead><tbody>' + rows + '</tbody></table></div>');
	}

	if (Array.isArray(lc) && lc.length) {
		const rows = lc
			.map((r) => {
				const p = (() => {
					try {
						return new URL(r.dev).pathname;
					} catch (e) {
						return r.dev;
					}
				})();
				if (!r.cmp) return '<tr><td>' + esc(p) + '</td><td colspan="4">Not verified: ' + esc((r.tried || []).join(' · ')) + '</td></tr>';
				return '<tr><td>' + esc(p) + '</td><td>' + esc(r.source) + (r.snapshotDate ? ' (' + r.snapshotDate + ')' : '') + '</td><td>' + r.cmp.coverage + '%</td><td>' + r.cmp.rows.filter((x) => x.status === 'missing').length + '</td><td>' + r.cmp.rows.filter((x) => x.status === 'changed').length + '</td></tr>';
			})
			.join('');
		sections.push('<div' + (ps ? '' : ' class="page-break"') + '><p class="section-title" style="margin-top:22px">Live site vs new site</p><table class="grid"><thead><tr><th>Page</th><th>Live content source</th><th>Coverage</th><th>Missing</th><th>Changed</th></tr></thead><tbody>' + rows + '</tbody></table></div>');
	}

	if (status && status.rows) {
		const cls = (s) => (s === 'FAIL' || s === 'NOT VERIFIED' ? 'red' : s === 'PASS' || s === 'N/A' ? 'green' : 'amber');
		const rows = status.rows.map((r) => '<tr><td class="mono">' + esc(r.id) + '</td><td class="st ' + cls(r.status) + '">' + esc(r.status) + '</td><td>' + esc(r.check.replace(/\*\*|`/g, '').slice(0, 140)) + '</td><td>' + esc(String(r.note || '').slice(0, 180)) + '</td></tr>').join('');
		sections.push('<div class="page-break"><p class="section-title">Checklist status</p><p>' + Object.entries(status.count).map(([k, v]) => k + ' ' + v).join(' · ') + '</p><table class="grid"><thead><tr><th>ID</th><th>Status</th><th>Check</th><th>Notes</th></tr></thead><tbody>' + rows + '</tbody></table></div>');
	}

	const when = res.finished ? new Date(res.finished) : new Date();
	const html =
		'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Site QA · ' + esc(res.siteName || '') + '</title><style>' + CSS + '</style></head><body>' +
		cover(b, 'Site QA', res.siteName || 'Website', verdict, vcls) +
		'<table class="meta"><tr><th>Project</th><td>' + esc(res.projectKey || '') + '</td></tr><tr><th>Checked</th><td>' + esc(o.url || '') + (o.full ? ' (full site, ' + (res.pages || []).length + ' pages)' : ' (one page)') + '</td></tr>' + (o.live ? '<tr><th>Live site</th><td>' + esc(o.live) + '</td></tr>' : '') + '<tr><th>Run</th><td>' + esc(when.toISOString().slice(0, 16).replace('T', ' ')) + '</td></tr></table>' +
		'<table class="counts"><tr><th>Fixes</th><th>Warnings</th><th>Client</th><th>Still to review</th></tr><tr><td class="red">' + nFix + '</td><td>' + nWarn + '</td><td>' + nClient + '</td><td>' + open + '</td></tr></table>' +
		(status ? '<p class="note">Checklist: ' + status.rows.length + ' items · ' + Object.entries(status.count).filter(([, v]) => v).map(([k, v]) => v + ' ' + k.toLowerCase()).join(' · ') + '.</p>' : '') +
		sections.join('') +
		'<p class="end">The full checklist, fix prompt and raw results are in the run folder (report.md, checklist-status.md, results.json).</p></body></html>';
	return { html, title: res.siteName || 'Website' };
}

async function siteQaPdf(dir, out) {
	const b = brand();
	const { html } = siteQaHtml(dir, b);
	const file = out || path.join(dir, 'site-qa-report.pdf');
	fs.writeFileSync(file.replace(/\.pdf$/i, '.html'), html);
	return printPdf(html, file, (b.company ? b.company + ' · ' : '') + 'Site QA');
}

// ---------- 2. Legal content audit ----------

function legalHtml(data, b) {
	const sevOrder = { HIGH: 0, MEDIUM: 1, LOW: 2 };
	const buckets = [
		['legal', 'Legal accuracy'],
		['ethical', 'Ethical accuracy'],
		['factual', 'Factual inaccuracy'],
	];
	const findings = (data.findings || []).slice().sort((a, c) => buckets.findIndex((x) => x[0] === a.bucket) - buckets.findIndex((x) => x[0] === c.bucket) || (sevOrder[String(a.severity).toUpperCase()] || 0) - (sevOrder[String(c.severity).toUpperCase()] || 0));
	const n = (bk, sv) => findings.filter((f) => f.bucket === bk && String(f.severity).toUpperCase() === sv).length;
	const verdict = String(data.verdict || (findings.some((f) => String(f.severity).toUpperCase() === 'HIGH') ? 'NEEDS FIXES' : findings.length ? 'NEEDS REVIEW' : 'NO ISSUES FOUND')).toUpperCase();
	const vcls = /NEEDS|INCOMPLETE|FAIL/.test(verdict) ? 'red' : /REVIEW/.test(verdict) ? 'amber' : 'green';
	const sevCls = (s) => (String(s).toUpperCase() === 'HIGH' ? 'red' : '');
	const counts = buckets.map(([k, label]) => '<tr><td style="font-family:Segoe UI,Arial;font-size:11pt;font-weight:700">' + label + '</td><td class="' + (n(k, 'HIGH') ? 'red' : '') + '">' + n(k, 'HIGH') + '</td><td>' + n(k, 'MEDIUM') + '</td><td>' + n(k, 'LOW') + '</td></tr>').join('');
	const src = (f) => {
		const list = Array.isArray(f.sources) ? f.sources : f.source ? [{ title: f.source, url: f.sourceUrl }] : [];
		return list.map((s) => (s.url ? '<a href="' + esc(s.url) + '">' + esc(s.title || s.url) + '</a>' : esc(s.title || s))).join('; ');
	};
	const block = (f) =>
		'<div class="item"><div class="item-head"><div><span class="item-id">' + esc(f.id) + '</span><span class="item-area">' + esc((buckets.find((x) => x[0] === f.bucket) || [, f.bucket])[1]) + '</span></div><span class="tag ' + sevCls(f.severity) + '">' + esc(String(f.severity || '').toUpperCase()) + '</span></div>' +
		'<p class="loc mono">' + esc((f.locations || []).join('; ')) + '</p>' +
		'<div class="claim ' + sevCls(f.severity) + '">' + esc(f.quote ? '"' + String(f.quote).replace(/^"|"$/g, '') + '"' : '') + '</div>' +
		(f.why ? '<p class="lab">Why</p><p>' + esc(f.why) + '</p>' : '') +
		(src(f) ? '<p class="lab">Source</p><p class="src">' + src(f) + '</p>' : '') +
		(f.fix ? '<p class="lab">Fix</p><p>' + esc(f.fix) + '</p>' : '') +
		'</div>';
	const list = (arr) => '<ul class="plain">' + arr.map((x) => '<li>' + esc(typeof x === 'string' ? x : x.text || '') + '</li>').join('') + '</ul>';
	const unverified = data.unverified || [];
	const questions = data.questions || [];
	return (
		'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Legal content audit · ' + esc(data.firm || '') + '</title><style>' + CSS + '</style></head><body>' +
		cover(b, 'Legal content audit', data.firm || 'Law firm', verdict, vcls) +
		'<table class="meta">' + (data.repo ? '<tr><th>Repo</th><td>' + esc(data.repo) + '</td></tr>' : '') + '<tr><th>States</th><td>' + esc((data.states || []).join(', ')) + '</td></tr><tr><th>Sources</th><td>' + esc(Array.isArray(data.sources) ? data.sources.join('; ') : data.sources || '') + '</td></tr>' + (data.date ? '<tr><th>Date</th><td>' + esc(data.date) + '</td></tr>' : '') + (data.reviewedBy ? '<tr><th>Reviewed by</th><td>' + esc(data.reviewedBy) + '</td></tr>' : '') + '</table>' +
		(data.verdictNote ? '<p class="note"><b>Verdict note:</b> ' + esc(data.verdictNote) + '</p>' : '') +
		'<p class="section-title" style="margin-top:22px">Counts</p><table class="counts"><tr><th>Bucket</th><th>High</th><th>Medium</th><th>Low</th></tr>' + counts + '</table>' +
		'<p class="note">Unverified <b>' + unverified.length + '</b> &nbsp;&nbsp;&nbsp; Questions for the client <b>' + questions.length + '</b></p>' +
		'<p class="note" style="color:#555;font-size:9pt">This audit flags statements for review by the firm. It is not legal advice, and no legal wording on the site has been changed without the firm\'s approval.</p>' +
		(findings.length ? '<div class="page-break"><p class="section-title">Findings</p>' + findings.map(block).join('') + '</div>' : '') +
		(unverified.length ? '<div style="margin-top:26px;break-inside:avoid"><p class="section-title">Unverified</p>' + list(unverified) + '</div>' : '') +
		(questions.length ? '<div style="margin-top:26px"><p class="section-title">Questions for the client</p>' + list(questions) + '</div>' : '') +
		(Array.isArray(data.changes) && data.changes.length
			? '<div class="page-break"><p class="section-title">' + esc(data.changesTitle || 'Changes made on the new site (pending firm approval)') + '</p><p>' + esc(data.changesIntro || 'These statements were corrected on the development site. Each replaces only the wrong statement, with the source shown. Nothing is final until the firm approves it.') + '</p><table class="grid"><thead><tr><th>Ref</th><th>Location</th><th>Before</th><th>After</th><th>Source</th></tr></thead><tbody>' +
			  data.changes.map((c) => '<tr><td class="mono">' + esc(c.ref) + '</td><td class="mono">' + esc(c.file + (c.line ? ':' + c.line : '')) + '</td><td>' + esc(String(c.before).replace(/\]\([^)]*\)/g, ']').replace(/\{:[^}]*\}/g, '').slice(0, 320)) + '</td><td>' + esc(String(c.after).replace(/\]\([^)]*\)/g, ']').replace(/\{:[^}]*\}/g, '').slice(0, 320)) + '</td><td>' + esc(c.source || '') + '</td></tr>').join('') +
			  '</tbody></table></div>'
			: '') +
		'</body></html>'
	);
}

async function legalPdf(findingsFile, out) {
	const data = readJson(findingsFile);
	if (!data) throw new Error('Could not read ' + findingsFile + ' (must be JSON; see ai-workflow/legal-findings.template.json)');
	const b = brand();
	const html = legalHtml(data, b);
	const file = out || path.join(path.dirname(findingsFile), 'legal-content-audit.pdf');
	fs.writeFileSync(file.replace(/\.pdf$/i, '.html'), html);
	return printPdf(html, file, (b.company ? b.company + ' · ' : '') + 'Legal content audit');
}

module.exports = { siteQaPdf, legalPdf, siteQaHtml, legalHtml };
