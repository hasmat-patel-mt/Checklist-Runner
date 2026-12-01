// Google PageSpeed Insights (same engine as pagespeed.web.dev) for a list of pages,
// mobile + desktop. Writes pagespeed.html / .md / .json and keeps a score history.
// PageSpeed Insights can only test public links (Vercel or live), not 127.0.0.1.
const fs = require('fs');
const path = require('path');

const API = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';
const CATS = ['performance', 'accessibility', 'best-practices', 'seo'];
const CAT_LABEL = { performance: 'Performance', accessibility: 'Accessibility', 'best-practices': 'Best Practices', seo: 'SEO' };
const TARGETS = {
	performance: { mobile: 80, desktop: 90 },
	accessibility: 95,
	'best-practices': 95,
	seo: 95,
	lcp: 2500, // ms
	cls: 0.1,
	tbt: 200, // ms
};
const HISTORY = path.join(require('./browser').REPORTS_DIR, 'pagespeed-history.json');
// Expected on a dev / preview site; not a real problem (see PROJECT-STANDARDS PERF-01).
const IGNORE_AUDITS = new Set(['is-crawlable']);

function isPublic(url) {
	try {
		const h = new URL(url).hostname;
		return !(h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.localhost') || h.endsWith('.test') || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(h));
	} catch (e) {
		return false;
	}
}

// Home + one page per "layout" (first path segment, list vs detail), capped.
function pickKeyPages(urls, max = 12) {
	const seen = new Map();
	for (const u of urls) {
		let p;
		try {
			p = new URL(u).pathname;
		} catch (e) {
			continue;
		}
		if (/\.(xml|pdf|txt|json)$/i.test(p)) continue;
		const segs = p.split('/').filter(Boolean);
		const key = segs.length === 0 ? 'home' : segs[0] + (segs.length > 1 ? '/*' : '');
		if (!seen.has(key)) seen.set(key, u);
	}
	const list = [...seen.values()];
	list.sort((a, b) => new URL(a).pathname.length - new URL(b).pathname.length);
	return list.slice(0, max);
}

async function callApi(url, strategy, key) {
	const q = new URLSearchParams({ url, strategy, locale: 'en' });
	CATS.forEach((c) => q.append('category', c));
	if (key) q.set('key', key);
	for (let attempt = 1; attempt <= 3; attempt++) {
		try {
			const res = await fetch(API + '?' + q.toString(), { signal: AbortSignal.timeout(120000) });
			const body = await res.json().catch(() => ({}));
			if (res.ok) return { data: body };
			const msg = (body.error && body.error.message) || 'HTTP ' + res.status;
			if (res.status === 429 || res.status >= 500) {
				if (attempt < 3) {
					await new Promise((r) => setTimeout(r, attempt * 15000));
					continue;
				}
				return { error: res.status === 429 ? 'Google quota reached (HTTP 429). Add a PageSpeed API key, or run fewer pages.' : msg };
			}
			return { error: msg.replace(/key=[^&\s]+/g, 'key=…') };
		} catch (e) {
			if (attempt === 3) return { error: e.name === 'TimeoutError' ? 'PageSpeed did not answer within 2 minutes' : e.message };
		}
	}
	return { error: 'PageSpeed request failed' };
}

function summarise(data) {
	const lr = data.lighthouseResult || {};
	const a = lr.audits || {};
	const cats = lr.categories || {};
	const score = (c) => (cats[c] && typeof cats[c].score === 'number' ? Math.round(cats[c].score * 100) : null);
	const num = (id) => (a[id] && typeof a[id].numericValue === 'number' ? a[id].numericValue : null);
	const opportunities = Object.values(a)
		.filter((x) => x.details && x.details.type === 'opportunity' && x.score !== null && x.score < 0.9 && (x.details.overallSavingsMs || 0) > 0)
		.sort((x, y) => (y.details.overallSavingsMs || 0) - (x.details.overallSavingsMs || 0))
		.slice(0, 5)
		.map((x) => ({ id: x.id, title: x.title, savingsMs: Math.round(x.details.overallSavingsMs || 0), display: x.displayValue || '' }));
	const failing = {};
	for (const c of ['accessibility', 'best-practices', 'seo']) {
		const refs = (cats[c] && cats[c].auditRefs) || [];
		failing[c] = refs
			.filter((r) => r.weight > 0 && a[r.id] && a[r.id].score !== null && a[r.id].score < 1 && !IGNORE_AUDITS.has(r.id))
			.map((r) => ({ id: r.id, title: a[r.id].title }));
	}
	// Recalculate a category without the audits we ignore on dev sites (e.g. "blocked from indexing").
	const adjusted = (c) => {
		const refs = ((cats[c] && cats[c].auditRefs) || []).filter((r) => r.weight > 0 && a[r.id] && a[r.id].score !== null);
		const keep = refs.filter((r) => !IGNORE_AUDITS.has(r.id));
		if (keep.length === refs.length) return score(c);
		const w = keep.reduce((n, r) => n + r.weight, 0);
		return w ? Math.round((keep.reduce((n, r) => n + r.weight * a[r.id].score, 0) / w) * 100) : score(c);
	};
	const scores = Object.fromEntries(CATS.map((c) => [c, adjusted(c)]));
	const raw = Object.fromEntries(CATS.map((c) => [c, score(c)]));
	const ignored = CATS.filter((c) => raw[c] !== scores[c]);
	return {
		scores,
		rawScores: raw,
		ignoredNote: ignored.length ? ignored.map((c) => CAT_LABEL[c] + ' ' + raw[c] + ' raw (blocked from indexing ignored)').join('; ') : '',
		lcp: num('largest-contentful-paint'),
		cls: num('cumulative-layout-shift'),
		tbt: num('total-blocking-time'),
		fcp: num('first-contentful-paint'),
		si: num('speed-index'),
		opportunities,
		failing,
		lighthouseVersion: lr.lighthouseVersion || '',
		fetchTime: lr.fetchTime || '',
	};
}

function verdict(s, strategy) {
	if (!s) return 'not-verified';
	const problems = [];
	const perfT = TARGETS.performance[strategy];
	if (s.scores.performance !== null && s.scores.performance < perfT) problems.push('Performance ' + s.scores.performance + ' < ' + perfT);
	for (const c of ['accessibility', 'best-practices', 'seo']) if (s.scores[c] !== null && s.scores[c] < TARGETS[c]) problems.push(CAT_LABEL[c] + ' ' + s.scores[c] + ' < ' + TARGETS[c]);
	if (s.lcp !== null && s.lcp > TARGETS.lcp) problems.push('LCP ' + (s.lcp / 1000).toFixed(1) + ' s > 2.5 s');
	if (s.cls !== null && s.cls > TARGETS.cls) problems.push('CLS ' + s.cls.toFixed(2) + ' > 0.1');
	if (s.tbt !== null && s.tbt > TARGETS.tbt) problems.push('TBT ' + Math.round(s.tbt) + ' ms > 200 ms');
	s.problems = problems;
	return problems.length ? 'fail' : 'pass';
}

function readHistory() {
	try {
		return JSON.parse(fs.readFileSync(HISTORY, 'utf8'));
	} catch (e) {
		return [];
	}
}

function writeHistory(rows, projectKey) {
	const hist = readHistory();
	const date = new Date().toISOString();
	for (const r of rows) for (const st of ['mobile', 'desktop']) if (r[st] && r[st].summary) hist.push({ date, project: projectKey || '', url: r.url, strategy: st, scores: r[st].summary.scores, lcp: r[st].summary.lcp, cls: r[st].summary.cls, tbt: r[st].summary.tbt });
	fs.mkdirSync(path.dirname(HISTORY), { recursive: true });
	fs.writeFileSync(HISTORY, JSON.stringify(hist.slice(-5000), null, 1));
}

function previous(hist, url, strategy, before) {
	const list = hist.filter((h) => h.url === url && h.strategy === strategy && h.date < before);
	return list.length ? list[list.length - 1] : null;
}

// ---------- report ----------

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtMs = (v) => (v === null || v === undefined ? '–' : (v / 1000).toFixed(1) + ' s');
const fmtTbt = (v) => (v === null || v === undefined ? '–' : Math.round(v) + ' ms');
const fmtCls = (v) => (v === null || v === undefined ? '–' : v.toFixed(2));

function band(v, good, ok) {
	if (v === null || v === undefined) return 'nv';
	return v >= good ? 'good' : v >= ok ? 'mid' : 'bad';
}
function bandLow(v, good, ok) {
	if (v === null || v === undefined) return 'nv';
	return v <= good ? 'good' : v <= ok ? 'mid' : 'bad';
}

function writeReport(rows, meta, outDir, hist) {
	fs.mkdirSync(outDir, { recursive: true });
	const now = new Date().toISOString();
	const strategies = meta.strategies || ['mobile', 'desktop'];
	const tested = rows.filter((r) => strategies.some((s) => r[s] && r[s].summary));
	const fails = rows.reduce((n, r) => n + strategies.filter((s) => r[s] && r[s].verdict === 'fail').length, 0);
	const nv = rows.reduce((n, r) => n + strategies.filter((s) => !r[s] || r[s].verdict === 'not-verified').length, 0);
	const passes = rows.reduce((n, r) => n + strategies.filter((s) => r[s] && r[s].verdict === 'pass').length, 0);

	// Markdown
	const md = [];
	md.push('# PageSpeed report: ' + (meta.siteName || meta.origin || ''));
	md.push('');
	md.push('Engine: ' + (meta.engines || '') + ' · ' + new Date().toLocaleString() + ' · ' + rows.length + ' page(s) · ' + fails + ' below target · ' + nv + ' not verified');
	md.push('');
	if ((meta.engines || '').includes('this PC')) md.push('Lighthouse on this PC: median of several runs. Performance and TBT still vary a few points with PC load; for official numbers use the Google PageSpeed API key.');
	md.push('');
	md.push('Targets: Performance ≥ 80 mobile / ≥ 90 desktop · Accessibility, Best Practices, SEO ≥ 95 · LCP ≤ 2.5 s · CLS ≤ 0.1 · TBT ≤ 200 ms. "Page is blocked from indexing" is ignored on dev sites.');
	md.push('');
	md.push('| Page | Device | Perf | A11y | BP | SEO | LCP | CLS | TBT | Result |');
	md.push('|---|---|---|---|---|---|---|---|---|---|');
	for (const r of rows) {
		for (const st of strategies) {
			const x = r[st];
			if (!x || !x.summary) {
				md.push('| ' + r.path + (r.local ? ' (local, indicative)' : '') + ' | ' + st + ' | | | | | | | | NOT VERIFIED: ' + ((x && x.error) || 'not run') + ' |');
				continue;
			}
			const s = x.summary;
			md.push('| ' + r.path + (r.local ? ' (local, indicative)' : '') + ' | ' + st + ' | ' + s.scores.performance + ' | ' + s.scores.accessibility + ' | ' + s.scores['best-practices'] + ' | ' + s.scores.seo + ' | ' + fmtMs(s.lcp) + ' | ' + fmtCls(s.cls) + ' | ' + fmtTbt(s.tbt) + ' | ' + (x.verdict === 'pass' ? 'PASS' : 'FAIL: ' + s.problems.join('; ')) + (s.ignoredNote ? ' · ' + s.ignoredNote : '') + ' |');
		}
	}
	md.push('');
	md.push('## What to fix');
	for (const r of rows) {
		for (const st of strategies) {
			const x = r[st];
			if (!x || !x.summary || x.verdict !== 'fail') continue;
			const s = x.summary;
			md.push('');
			md.push('### ' + r.path + ' (' + st + ')');
			if (s.opportunities.length) {
				md.push('Biggest speed wins:');
				s.opportunities.forEach((o) => md.push('- [ ] ' + o.title + (o.savingsMs ? ' (saves about ' + (o.savingsMs / 1000).toFixed(1) + ' s)' : '')));
			}
			for (const c of ['accessibility', 'best-practices', 'seo']) if (s.failing[c].length) md.push(CAT_LABEL[c] + ': ' + s.failing[c].map((f) => f.title).join(' · '));
		}
	}
	md.push('');
	md.push('## For qa-report.md');
	md.push('| ID | Status | Notes |');
	md.push('|---|---|---|');
	for (const st of strategies) {
		const id = st === 'mobile' ? 'PS-01' : 'PS-02';
		const pub = rows.filter((r) => !r.local);
		const got = pub.filter((r) => r[st] && r[st].summary);
		const bad = got.filter((r) => r[st].verdict === 'fail');
		const status = !pub.length ? 'NOT VERIFIED' : got.length < pub.length ? 'NOT VERIFIED' : 'PASS';
		md.push('| ' + id + ' | ' + status + ' | ' + (pub.length ? 'PageSpeed ' + st + ' recorded for ' + got.length + '/' + pub.length + ' Vercel/live page(s); ' + bad.length + ' below target (see PS-03)' : 'Only local results so far; run on the Vercel link for the official scores') + ' |');
	}
	const pubFails = rows.filter((r) => !r.local).reduce((n, r) => n + strategies.filter((s) => r[s] && r[s].verdict === 'fail').length, 0);
	const pubTested = rows.filter((r) => !r.local && strategies.some((s) => r[s] && r[s].summary)).length;
	const anyFail = pubFails > 0;
	md.push('| PS-03 | ' + (pubTested === 0 ? 'NOT VERIFIED' : anyFail ? 'FAIL' : 'PASS') + ' | ' + (pubTested === 0 ? 'No Vercel/live results yet' : anyFail ? pubFails + ' Vercel/live page/device result(s) below target' : 'All tested Vercel/live pages meet the targets') + ' |');
	fs.writeFileSync(path.join(outDir, 'pagespeed.md'), md.join('\n'));
	fs.writeFileSync(path.join(outDir, 'pagespeed.json'), JSON.stringify({ meta: { ...meta, key: undefined }, targets: TARGETS, rows }, null, 2));

	// HTML
	const cell = (v, b) => '<td class="num ' + b + '">' + esc(v === null || v === undefined ? '–' : v) + '</td>';
	const delta = (cur, prev) => {
		if (cur === null || prev === null || prev === undefined) return '';
		const d = cur - prev;
		return d === 0 ? '' : '<span class="d ' + (d > 0 ? 'up' : 'down') + '">' + (d > 0 ? '+' : '') + d + '</span>';
	};
	let trs = '';
	for (const r of rows) {
		strategies.forEach((st, i) => {
			const x = r[st];
			const first = i === 0 ? '<td class="page" rowspan="' + strategies.length + '"><a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.path) + '</a>' + (r.local ? '<span class="tag">local · indicative</span>' : '') + '</td>' : '';
			if (!x || !x.summary) {
				trs += '<tr>' + first + '<td class="dev">' + st + '</td><td colspan="8" class="nvrow">NOT VERIFIED: ' + esc((x && x.error) || 'not run') + '</td></tr>';
				return;
			}
			const s = x.summary;
			const p = previous(hist, r.url, st, now);
			const perfT = TARGETS.performance[st];
			trs +=
				'<tr>' +
				first +
				'<td class="dev">' +
				st +
				'</td>' +
				'<td class="num ' + band(s.scores.performance, perfT, 50) + '">' + esc(s.scores.performance) + delta(s.scores.performance, p && p.scores.performance) + '</td>' +
				cell(s.scores.accessibility, band(s.scores.accessibility, 95, 80)) +
				cell(s.scores['best-practices'], band(s.scores['best-practices'], 95, 80)) +
				'<td class="num ' + band(s.scores.seo, 95, 80) + '"' + (s.ignoredNote ? ' title="' + esc(s.ignoredNote) + '"' : '') + '>' + esc(s.scores.seo) + (s.ignoredNote ? '<sup>*</sup>' : '') + '</td>' +
				cell(fmtMs(s.lcp), bandLow(s.lcp, 2500, 4000)) +
				cell(fmtCls(s.cls), bandLow(s.cls, 0.1, 0.25)) +
				cell(fmtTbt(s.tbt), bandLow(s.tbt, 200, 600)) +
				'<td class="res">' + (x.verdict === 'pass' ? '<span class="pill ok">PASS</span>' : '<span class="pill bad">BELOW TARGET</span>') + '</td></tr>';
		});
	}
	let fixes = '';
	for (const r of rows) {
		for (const st of strategies) {
			const x = r[st];
			if (!x || !x.summary || x.verdict !== 'fail') continue;
			const s = x.summary;
			fixes += '<div class="fix"><h3>' + esc(r.path) + ' <span>' + st + '</span></h3><p class="why">' + esc(s.problems.join(' · ')) + '</p>';
			if (s.opportunities.length) fixes += '<ul>' + s.opportunities.map((o) => '<li><label><input type="checkbox"> ' + esc(o.title) + (o.savingsMs ? ' <em>saves about ' + (o.savingsMs / 1000).toFixed(1) + ' s</em>' : '') + '</label></li>').join('') + '</ul>';
			for (const c of ['accessibility', 'best-practices', 'seo']) if (s.failing[c].length) fixes += '<p class="cat"><b>' + CAT_LABEL[c] + ':</b> ' + s.failing[c].map((f) => esc(f.title)).join(' · ') + '</p>';
			fixes += '<p class="more"><a href="https://pagespeed.web.dev/analysis?url=' + encodeURIComponent(r.url) + '&form_factor=' + st + '" target="_blank" rel="noopener">Open full report on pagespeed.web.dev →</a></p></div>';
		}
	}
	const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>PageSpeed · ${esc(meta.siteName || meta.origin || '')}</title><style>
:root{--bg:#f5f7fa;--surface:#fff;--ink:#18212d;--muted:#5a6577;--line:#dde2ea;--good:#0c7a43;--good-bg:#e2f5ea;--mid:#9a5b00;--mid-bg:#fdf1dc;--bad:#b3261e;--bad-bg:#fbe5e3;--accent:#C40000}
@media (prefers-color-scheme:dark){:root{--bg:#0f141c;--surface:#161e2a;--ink:#e4e9f1;--muted:#9ba7b9;--line:#283345;--good:#5fd39a;--good-bg:#15301f;--mid:#f0b45a;--mid-bg:#33270f;--bad:#ff8f86;--bad-bg:#3a1a18;--accent:#FF4D4D;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 "Segoe UI",system-ui,-apple-system,sans-serif;padding:32px max(16px,env(safe-area-inset-left,0px)) 56px}
.wrap{max-width:1120px;margin:0 auto}h1{font-size:26px;margin:0 0 4px}h2{font-size:18px;margin:36px 0 12px}.sub{color:var(--muted);margin:0 0 18px}
.sum{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:18px 0}.sum div{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:12px 14px}.sum b{display:block;font-size:24px;font-variant-numeric:tabular-nums}.sum span{font-size:13px;color:var(--muted)}
@media (max-width:700px){.sum{grid-template-columns:repeat(2,minmax(0,1fr))}}
.tw{overflow-x:auto;background:var(--surface);border:1px solid var(--line);border-radius:10px}table{border-collapse:collapse;width:100%;min-width:820px;font-size:14px}th,td{padding:9px 11px;border-bottom:1px solid var(--line);text-align:left}th{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);background:var(--bg)}
td.num{font-variant-numeric:tabular-nums;font-weight:600;text-align:center}td.good{color:var(--good);background:var(--good-bg)}td.mid{color:var(--mid);background:var(--mid-bg)}td.bad{color:var(--bad);background:var(--bad-bg)}td.nv{color:var(--muted)}
td.page a{color:var(--accent);font-weight:600;word-break:break-all}td.dev{color:var(--muted);text-transform:capitalize}.nvrow{color:var(--bad);font-size:13.5px}
.pill{font-size:12px;font-weight:700;padding:3px 8px;border-radius:5px;white-space:nowrap}.pill.ok{background:var(--good-bg);color:var(--good)}.pill.bad{background:var(--bad-bg);color:var(--bad)}
.d{font-size:11px;font-weight:600;margin-left:4px}.d.up{color:var(--good)}.d.down{color:var(--bad)}
.legend{font-size:13px;color:var(--muted);margin-top:10px}.tag{display:block;font-size:11px;font-weight:600;color:var(--mid);margin-top:2px;text-transform:uppercase;letter-spacing:.04em}sup{font-size:10px;margin-left:1px}
.fix{background:var(--surface);border:1px solid var(--line);border-left:4px solid var(--bad);border-radius:8px;padding:14px 16px;margin-bottom:12px}.fix h3{margin:0;font-size:16px}.fix h3 span{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin-left:6px}
.fix .why{color:var(--bad);font-size:13.5px;margin:4px 0 8px}.fix ul{margin:0;padding-left:4px;list-style:none}.fix li{padding:3px 0}.fix em{color:var(--muted);font-style:normal;font-size:13px}.fix .cat{font-size:13.5px;margin:8px 0 0}.fix .more{margin:10px 0 0;font-size:13.5px}.fix a{color:var(--accent)}
.ok-msg{background:var(--good-bg);color:var(--good);padding:12px 16px;border-radius:8px}
</style></head><body><div class="wrap">
<h1>PageSpeed report</h1><p class="sub">${esc(meta.siteName || '')} · ${esc(meta.origin || '')} · Engine: ${esc(meta.engines || '')} · ${esc(new Date().toLocaleString())}</p>
<div class="sum"><div><b>${rows.length}</b><span>pages tested</span></div><div><b>${passes}</b><span>results meeting targets</span></div><div><b>${fails}</b><span>results below target</span></div><div><b>${nv}</b><span>not verified</span></div></div>
<div class="tw"><table><thead><tr><th>Page</th><th>Device</th><th>Perf</th><th>A11y</th><th>Best pr.</th><th>SEO</th><th>LCP</th><th>CLS</th><th>TBT</th><th>Result</th></tr></thead><tbody>${trs}</tbody></table></div>
<p class="legend">Targets: Performance ≥ 80 mobile / ≥ 90 desktop · Accessibility, Best Practices, SEO ≥ 95 · LCP ≤ 2.5 s · CLS ≤ 0.1 · TBT ≤ 200 ms. Green = meets target, amber = close, red = below. Small +/− numbers show the change since the last run of the same page. <sup>*</sup> SEO recalculated without "Page is blocked from indexing", which is expected on dev sites (hover for the raw score). <b>Local · indicative</b> = tested on the local dev server, which isn't compressed or minified; only Vercel or live results count for PS-01/PS-02.${(meta.engines || '').includes('this PC') ? ' <b>Lighthouse on this PC</b> = median of several runs; Performance and TBT still move a few points with PC load (close other heavy programs). For official numbers, add a Google PageSpeed API key.' : ''}</p>
<h2>What to fix</h2>${fixes || '<p class="ok-msg">Every tested page meets the targets.</p>'}
</div></body></html>`;
	fs.writeFileSync(path.join(outDir, 'pagespeed.html'), html);
	return { html: path.join(outDir, 'pagespeed.html'), md: path.join(outDir, 'pagespeed.md'), fails, nv, tested: tested.length };
}

// Lighthouse on this PC (same engine as PageSpeed Insights), using the installed Chrome.
// Works for local links too and needs no API key. Scores vary a few points with machine load.
async function startLocal() {
	const { findBrowser } = require('./runner');
	const { default: lighthouse } = await import('lighthouse');
	const chromeLauncher = await import('chrome-launcher');
	const desktopConfig = (await import('lighthouse/core/config/desktop-config.js')).default;
	const chrome = await chromeLauncher.launch({ chromePath: findBrowser(), chromeFlags: ['--headless=new', '--disable-gpu', '--no-first-run'] });
	return {
		async run(url, strategy) {
			try {
				const res = await lighthouse(url, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: CATS }, strategy === 'desktop' ? desktopConfig : undefined);
				const lhr = res && res.lhr;
				if (!lhr) return { error: 'Lighthouse returned no result' };
				if (lhr.runtimeError && lhr.runtimeError.code) return { error: 'Lighthouse could not load the page: ' + lhr.runtimeError.message };
				return { data: { lighthouseResult: lhr } };
			} catch (e) {
				return { error: 'Lighthouse failed: ' + e.message };
			}
		},
		async close() {
			try {
				await chrome.kill();
			} catch (e) {}
		},
	};
}

async function runPageSpeed(opts) {
	const log = opts.log || console.log;
	const urls = [...new Set(opts.urls || [])];
	const engineOpt = opts.engine || 'auto'; // auto | psi | local
	const rows = [];
	let local = null;
	const usedEngines = new Set();
	try {
	for (const url of urls) {
		let p = url;
		try {
			p = new URL(url).pathname;
		} catch (e) {}
		const row = { url, path: p };
		const usePsi = engineOpt === 'psi' || (engineOpt === 'auto' && opts.key && isPublic(url));
		if (usePsi && !isPublic(url)) {
			row.mobile = row.desktop = { verdict: 'not-verified', error: 'The PageSpeed API can only test public links. Use the Vercel link, or the local Lighthouse engine.' };
			log('PageSpeed skipped (not a public link): ' + url);
			rows.push(row);
			continue;
		}
		if (!usePsi && !local) {
			log('Starting Lighthouse on this PC (Chrome)…');
			local = await startLocal();
		}
		row.engine = usePsi ? 'PageSpeed Insights API' : 'Lighthouse on this PC';
		row.local = !isPublic(url);
		usedEngines.add(row.engine);
		for (const st of opts.strategies || ['mobile', 'desktop']) {
			log('PageSpeed ' + st + ': ' + url + '  (' + row.engine + ')');
			let r;
			if (usePsi) r = await callApi(url, st, opts.key);
			else {
				const runs = Math.max(1, opts.runs || 3);
				const ok = [];
				let lastErr = null;
				for (let k = 0; k < runs; k++) {
					const one = await local.run(url, st);
					if (one.error) lastErr = one;
					else ok.push(one);
				}
				if (!ok.length) r = lastErr;
				else {
					const perf = (x) => ((x.data.lighthouseResult.categories || {}).performance || {}).score || 0;
					ok.sort((x, y) => perf(x) - perf(y));
					r = ok[Math.floor(ok.length / 2)];
					if (runs > 1) log('  median of ' + ok.length + ' runs');
				}
			}
			if (r.error) {
				row[st] = { verdict: 'not-verified', error: r.error };
				log('  not verified: ' + r.error);
			} else {
				const s = summarise(r.data);
				row[st] = { summary: s, verdict: verdict(s, st) };
				log('  ' + st + ' performance ' + s.scores.performance + ' · LCP ' + fmtMs(s.lcp) + ' · CLS ' + fmtCls(s.cls) + (row[st].verdict === 'fail' ? '  (below target)' : ''));
			}
		}
		rows.push(row);
	}
	} finally {
		if (local) await local.close();
	}
	const hist = readHistory();
	const files = writeReport(rows, { siteName: opts.siteName, origin: urls[0] ? new URL(urls[0]).origin : '', engines: [...usedEngines].join(' + ') || 'none', strategies: opts.strategies || ['mobile', 'desktop'] }, opts.out, hist);
	writeHistory(rows, opts.projectKey);
	return { rows, files };
}

function configKey() {
	try {
		return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'checklist.config.json'), 'utf8')).pagespeedKey || '';
	} catch (e) {
		return '';
	}
}

// Used by run.js and server.js after a checklist run. "This page": tests the checked page.
// Full site: tests only the landing (home) page by default; --pagespeed-pages key|all on the
// command line adds key pages (home + one per layout) or every page.
async function runPageSpeedForRun(result, opts, log) {
	const pages = result.pages && result.pages.length ? result.pages : [opts.url];
	const home = new URL('/', opts.url).href;
	const urls = !opts.full ? [opts.url] : opts.psPages === 'all' ? pages : opts.psPages === 'key' ? pickKeyPages(pages) : [home];
	return runPageSpeed({
		urls,
		engine: opts.psEngine || 'auto',
		key: opts.psKey || process.env.PAGESPEED_API_KEY || configKey(),
		out: result.files.dir,
		siteName: result.siteName,
		projectKey: result.projectKey,
		log,
	});
}

module.exports = { runPageSpeed, runPageSpeedForRun, pickKeyPages, isPublic, TARGETS };
