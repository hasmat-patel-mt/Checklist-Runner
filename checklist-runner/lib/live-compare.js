// Live site vs dev site content comparison.
// Gets the live page from (1) a normal request, (2) the Wayback Machine archive,
// or (3) an HTML file the developer saved from their own browser. It never tries
// to get around bot protection: if the live site blocks the request, it falls back.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const { findBrowser } = require('./runner');

const UA = 'ChecklistRunner-LiveCompare/1.0 (website QA)';
const BLOCK_MARKERS = /cf-chl|challenge-platform|Just a moment\.\.\.|Attention Required! \| Cloudflare|Enable JavaScript and cookies to continue/i;

// ---------- fetching ----------

async function httpGet(url) {
	try {
		const res = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
		const html = await res.text();
		return { status: res.status, html, finalUrl: res.url };
	} catch (e) {
		return { status: 0, html: '', error: e.message };
	}
}

function isBlocked(r) {
	return !r.html || [401, 403, 429, 503].includes(r.status) || BLOCK_MARKERS.test(r.html.slice(0, 20000));
}

async function fromWayback(url) {
	const bare = url.replace(/^https?:\/\//, '');
	const api = await httpGet('https://archive.org/wayback/available?url=' + encodeURIComponent(bare));
	let snap;
	try {
		snap = JSON.parse(api.html).archived_snapshots.closest;
	} catch (e) {
		return null;
	}
	if (!snap || !snap.available || snap.status !== '200') return null;
	const ts = snap.timestamp;
	const raw = 'https://web.archive.org/web/' + ts + 'id_/' + url; // id_ = original HTML, no Wayback toolbar
	const r = await httpGet(raw);
	if (r.status !== 200 || !r.html) return null;
	const date = ts.slice(0, 4) + '-' + ts.slice(4, 6) + '-' + ts.slice(6, 8);
	const ageDays = Math.round((Date.now() - new Date(date).getTime()) / 86400000);
	return { html: r.html, source: 'wayback', sourceUrl: 'https://web.archive.org/web/' + ts + '/' + url, snapshotDate: date, ageDays };
}

function slugFor(url) {
	const p = new URL(url).pathname.replace(/^\/+|\/+$/g, '');
	return p ? p.replace(/[\/]+/g, '-').replace(/\.html?$/i, '') : 'home';
}

function fromSaved(saved, liveUrl) {
	if (!saved) return null;
	let file = saved;
	if (fs.existsSync(saved) && fs.statSync(saved).isDirectory()) {
		const slug = slugFor(liveUrl);
		const hit = fs.readdirSync(saved).find((f) => /\.html?$/i.test(f) && f.replace(/\.html?$/i, '').toLowerCase() === slug.toLowerCase());
		if (!hit) return null;
		file = path.join(saved, hit);
	}
	if (!fs.existsSync(file)) return null;
	return { html: fs.readFileSync(file, 'utf8'), source: 'saved', sourceUrl: file };
}

async function getLive(liveUrl, opts) {
	const tried = [];
	const order = opts.source === 'auto' ? ['saved', 'direct', 'wayback'] : [opts.source];
	for (const s of order) {
		if (s === 'saved') {
			const r = fromSaved(opts.saved, liveUrl);
			if (r) return { ...r, tried };
			tried.push(opts.saved ? 'saved: no matching file' : 'saved: no --saved folder given');
		} else if (s === 'direct') {
			const r = await httpGet(liveUrl);
			if (r.status === 200 && !isBlocked(r)) return { html: r.html, source: 'direct', sourceUrl: r.finalUrl || liveUrl, tried };
			tried.push('direct: ' + (r.status ? 'HTTP ' + r.status : r.error) + (r.status === 200 ? ' (bot protection page)' : '') + (r.status === 404 ? ' (page not found)' : ''));
			if (r.status === 404) return { notFound: true, tried };
		} else if (s === 'wayback') {
			const r = await fromWayback(liveUrl);
			if (r) return { ...r, tried };
			tried.push('wayback: no archived copy');
		}
	}
	return { tried };
}

// ---------- extraction (runs in Chrome, JavaScript off) ----------

const EXTRACT = () => {
	const pickRoot = () => {
		const sels = ['main', '[role=main]', 'article', '#content', '.entry-content', '#main', '.content', '.main-content'];
		let best = null;
		for (const s of sels) {
			for (const el of document.querySelectorAll(s)) {
				const len = (el.textContent || '').length;
				if (!best || len > best.len) best = { el, len };
			}
		}
		return best && best.len > 200 ? best.el : document.body;
	};
	const meta = {
		title: (document.querySelector('title') || {}).textContent || '',
		description: (document.querySelector('meta[name="description"]') || { getAttribute: () => '' }).getAttribute('content') || '',
	};
	const all = document.body ? document.body.innerText || document.body.textContent || '' : '';
	const tel = [...document.querySelectorAll('a[href^="tel:"]')].map((a) => a.getAttribute('href'));
	const mail = [...document.querySelectorAll('a[href^="mailto:"]')].map((a) => a.getAttribute('href').replace(/^mailto:/i, '').split('?')[0]);
	const pdfs = [...document.querySelectorAll('a[href$=".pdf" i], a[href*=".pdf?" i]')].map((a) => a.getAttribute('href'));
	const root = pickRoot().cloneNode(true);
	root.querySelectorAll('header, nav, footer, aside, script, style, noscript, form, iframe, svg, template, [aria-hidden="true"], .sidebar, #sidebar, .breadcrumb, .breadcrumbs, .mobile-nav, .sr-only, .screen-reader-text').forEach((n) => n.remove());
	const blocks = [];
	root.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,blockquote,dt,dd,td').forEach((el) => {
		if (el.tagName === 'LI' && el.querySelector('p,li,ul,ol')) return;
		if (el.closest('blockquote') && el.tagName !== 'BLOCKQUOTE') return;
		const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
		if (text) blocks.push({ tag: el.tagName.toLowerCase(), text });
	});
	const imgs = root.querySelectorAll('img').length;
	return { meta, blocks, tel, mail, pdfs, imgs, allText: all };
};

async function extract(context, html, baseUrl) {
	const page = await context.newPage();
	const withBase = /<base\s/i.test(html) ? html : html.replace(/<head([^>]*)>/i, '<head$1><base href="' + baseUrl + '">');
	await page.setContent(withBase, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
	const data = await page.evaluate(EXTRACT);
	await page.close();
	return data;
}

// ---------- comparison ----------

function norm(s) {
	return s
		.toLowerCase()
		.replace(/[‘’‛`]/g, "'")
		.replace(/[“”]/g, '"')
		.replace(/[–—]/g, '-')
		.replace(/&amp;/g, '&')
		.replace(/[^a-z0-9$%.'&\- ]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}
const words = (s) => norm(s).split(' ').filter(Boolean);
const nums = (s) => (s.match(/\$?\d[\d,.]*%?/g) || []).map((n) => n.replace(/[.,]$/, ''));

function containment(a, b) {
	// share of a's words that appear in b (multiset)
	const wa = words(a);
	if (!wa.length) return 1;
	const bag = new Map();
	for (const w of words(b)) bag.set(w, (bag.get(w) || 0) + 1);
	let hit = 0;
	for (const w of wa) {
		const c = bag.get(w);
		if (c) {
			hit++;
			bag.set(w, c - 1);
		}
	}
	return hit / wa.length;
}

function wordDiff(a, b) {
	const wb = new Set(words(b));
	const wa = new Set(words(a));
	return {
		removed: [...new Set(words(a))].filter((w) => !wb.has(w)).slice(0, 12),
		added: [...new Set(words(b))].filter((w) => !wa.has(w)).slice(0, 12),
		numbers: {
			live: nums(a).filter((n) => !nums(b).includes(n)),
			dev: nums(b).filter((n) => !nums(a).includes(n)),
		},
	};
}

const isHeading = (t) => /^h[1-6]$/.test(t);
const phoneDigits = (s) => (s.match(/\(?\d{3}\)?[\s.\-]?\d{3}[\s.\-]?\d{4}/g) || []).map((p) => p.replace(/\D/g, '').slice(-10));

function compare(live, dev) {
	const devAll = norm(dev.blocks.map((b) => b.text).join(' '));
	const liveAll = norm(live.blocks.map((b) => b.text).join(' '));
	const devCands = [];
	dev.blocks.forEach((b, i) => {
		devCands.push({ i, text: b.text });
		if (dev.blocks[i + 1]) devCands.push({ i, text: b.text + ' ' + dev.blocks[i + 1].text });
	});

	const rows = [];
	let liveWords = 0;
	let matchedWords = 0;
	for (const b of live.blocks) {
		const n = norm(b.text);
		const wc = n.split(' ').length;
		if (!isHeading(b.tag) && wc < 4) continue; // skip tiny fragments (buttons, labels)
		liveWords += wc;
		if (devAll.includes(n)) {
			rows.push({ status: 'same', tag: b.tag, live: b.text });
			matchedWords += wc;
			continue;
		}
		let best = { score: 0 };
		for (const c of devCands) {
			// headings only match headings, text only matches text
			if (isHeading(b.tag) !== isHeading(dev.blocks[c.i].tag)) continue;
			if (isHeading(b.tag) && c.text !== dev.blocks[c.i].text) continue; // headings: single block only
			// headings use a two-way score (Dice), text uses one-way containment
			const score = isHeading(b.tag) ? (2 * containment(b.text, c.text) * words(b.text).length) / (words(b.text).length + words(c.text).length) : containment(b.text, c.text);
			if (score > best.score) best = { score, text: dev.blocks[c.i].text, back: containment(dev.blocks[c.i].text, b.text) };
		}
		const hi = isHeading(b.tag) ? 0.95 : 0.85;
		// a "changed" match must be similar both ways, so a short line is not paired with a long paragraph
		if (best.score >= 0.5 && best.score < hi && best.back < 0.4) best.score = 0;
		if (best.score >= hi) {
			const d = wordDiff(b.text, best.text);
			const numberChange = d.numbers.live.length || d.numbers.dev.length;
			rows.push({ status: numberChange ? 'changed' : 'same', tag: b.tag, live: b.text, dev: best.text, score: best.score, diff: d });
			matchedWords += wc * best.score;
		} else if (best.score >= 0.5) {
			rows.push({ status: 'changed', tag: b.tag, live: b.text, dev: best.text, score: best.score, diff: wordDiff(b.text, best.text) });
			matchedWords += wc * best.score;
		} else {
			rows.push({ status: 'missing', tag: b.tag, live: b.text, score: best.score });
		}
	}

	const extra = [];
	for (const b of dev.blocks) {
		const n = norm(b.text);
		if (n.split(' ').length < 6 || liveAll.includes(n)) continue;
		let best = 0;
		for (const lb of live.blocks) best = Math.max(best, containment(b.text, lb.text));
		if (best < 0.5) extra.push({ tag: b.tag, dev: b.text });
	}

	const lp = new Set([...live.tel.map((t) => t.replace(/\D/g, '').slice(-10)), ...phoneDigits(live.allText)]);
	const dp = new Set([...dev.tel.map((t) => t.replace(/\D/g, '').slice(-10)), ...phoneDigits(dev.allText)]);
	const fmt = (d) => d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
	const pdfName = (h) => decodeURIComponent(h.split('?')[0].split('/').pop()).toLowerCase();
	const devPdfs = new Set(dev.pdfs.map(pdfName));

	return {
		coverage: liveWords ? Math.round((matchedWords / liveWords) * 100) : 0,
		rows,
		extra,
		headings: rows.filter((r) => isHeading(r.tag)),
		phones: { liveOnly: [...lp].filter((p) => p.length === 10 && !dp.has(p)).map(fmt), devOnly: [...dp].filter((p) => p.length === 10 && !lp.has(p)).map(fmt) },
		emails: { liveOnly: [...new Set(live.mail)].filter((m) => !dev.mail.includes(m)), devOnly: [...new Set(dev.mail)].filter((m) => !live.mail.includes(m)) },
		pdfsMissing: [...new Set(live.pdfs)].filter((h) => !devPdfs.has(pdfName(h))),
		h1: { live: (live.blocks.find((b) => b.tag === 'h1') || {}).text || '', dev: (dev.blocks.find((b) => b.tag === 'h1') || {}).text || '' },
		meta: { live: live.meta, dev: dev.meta },
		imgs: { live: live.imgs, dev: dev.imgs },
	};
}

// ---------- report ----------

const q = (s, n = 240) => '"' + (s.length > n ? s.slice(0, n - 1) + '…' : s) + '"';

function pageSection(r, idx) {
	const L = [];
	const pageName = new URL(r.dev).pathname;
	L.push('## ' + (idx + 1) + '. ' + pageName);
	L.push('');
	L.push('- **Live:** ' + r.live);
	L.push('- **Dev:** ' + r.dev);
	if (!r.cmp) {
		L.push('- **Status:** NOT VERIFIED. ' + (r.notFound ? 'The live page returns 404 (page not found). Find the renamed page (sitemap, site search, Wayback) and confirm it with the developer (SK-04).' : 'The live content could not be read.'));
		L.push('- **Tried:** ' + (r.tried || []).join(' · '));
		if (!r.notFound) L.push('- **Next step:** open the live page in your own browser, press Ctrl+S ("Webpage, HTML only"), save it as `' + slugFor(r.live) + '.html` in the saved-pages folder and run again with `--saved <folder>`.');
		L.push('');
		return L.join('\n');
	}
	const c = r.cmp;
	const missing = c.rows.filter((x) => x.status === 'missing');
	const changed = c.rows.filter((x) => x.status === 'changed');
	L.push('- **Live content source:** ' + r.source + (r.snapshotDate ? ' (archived ' + r.snapshotDate + ', ' + r.ageDays + ' days old' + (r.ageDays > 180 ? '. **Old snapshot: confirm it is still current**' : '') + ')' : '') + ': ' + r.sourceUrl);
	L.push('- **Content coverage:** ' + c.coverage + '% of the live text is on the dev page · Missing: ' + missing.length + ' · Changed: ' + changed.length + ' · Extra on dev: ' + c.extra.length);
	L.push('- **H1:** live ' + q(c.h1.live || '(none)', 120) + ' → dev ' + q(c.h1.dev || '(none)', 120) + (norm(c.h1.live) === norm(c.h1.dev) ? ' ✓' : ' **(different)**'));
	L.push('- **Title tag:** live ' + q(c.meta.live.title.trim() || '(none)', 120) + ' → dev ' + q(c.meta.dev.title.trim() || '(none)', 120));
	if (c.phones.liveOnly.length || c.phones.devOnly.length) L.push('- **Phone numbers:** only on live: ' + (c.phones.liveOnly.join(', ') || 'none') + ' · only on dev: ' + (c.phones.devOnly.join(', ') || 'none') + ' (check against the COB)');
	if (c.emails.liveOnly.length) L.push('- **Emails only on live:** ' + c.emails.liveOnly.join(', '));
	if (c.pdfsMissing.length) L.push('- **PDFs linked on live but not on dev:** ' + c.pdfsMissing.join(', '));
	L.push('');

	if (c.headings.length) {
		L.push('### Headings');
		L.push('| Live heading | Status |');
		L.push('|---|---|');
		for (const h of c.headings) L.push('| ' + h.tag + ': ' + h.live.replace(/\|/g, '/') + ' | ' + (h.status === 'same' ? 'on dev' : h.status === 'changed' ? 'changed → ' + h.dev.replace(/\|/g, '/') : '**missing**') + ' |');
		L.push('');
	}
	if (missing.length) {
		L.push('### Missing on dev (live text not found)');
		for (const m of missing) L.push('- [ ] `' + m.tag + '` ' + q(m.live));
		L.push('');
	}
	if (changed.length) {
		L.push('### Changed wording (live → dev)');
		for (const ch of changed) {
			L.push('- [ ] `' + ch.tag + '` **Live:** ' + q(ch.live));
			L.push('  **Dev:** ' + q(ch.dev));
			const n = ch.diff.numbers;
			if (n.live.length || n.dev.length) L.push('  **Numbers differ:** live ' + (n.live.join(', ') || '-') + ' / dev ' + (n.dev.join(', ') || '-'));
			else if (ch.diff.removed.length || ch.diff.added.length) L.push('  Words removed: ' + (ch.diff.removed.join(', ') || '-') + ' · added: ' + (ch.diff.added.join(', ') || '-'));
		}
		L.push('');
	}
	if (c.extra.length) {
		L.push('### Extra on dev (not on the live page)');
		L.push('_Often fine (new design sections, shared CTAs). Check that any new claims, numbers or legal statements are approved._');
		for (const e of c.extra.slice(0, 25)) L.push('- `' + e.tag + '` ' + q(e.dev, 180));
		if (c.extra.length > 25) L.push('- …and ' + (c.extra.length - 25) + ' more (see results.json)');
		L.push('');
	}

	// Client comments (SK-15)
	const comments = [];
	const numChanged = changed.filter((x) => x.diff.numbers.live.length || x.diff.numbers.dev.length);
	for (const ch of numChanged.slice(0, 5)) {
		comments.push(
			'> Hi! On **' + pageName + '**, the new page text differs from the current live page (' + r.live + ').\n> **Live site:** ' + q(ch.live, 300) + '\n> **New site:** ' + q(ch.dev, 300) + '\n> The numbers differ (live: ' + (ch.diff.numbers.live.join(', ') || '-') + ' / new: ' + (ch.diff.numbers.dev.join(', ') || '-') + '). Which version is correct?',
		);
	}
	if (missing.length) {
		const list = missing.slice(0, 8).map((m) => '> - ' + q(m.live, 140)).join('\n');
		comments.push('> Hi! Some content from the current live page (' + r.live + ') is not on the new **' + pageName + '** page:\n' + list + (missing.length > 8 ? '\n> - …and ' + (missing.length - 8) + ' more' : '') + '\n> Should we add this content, or was it left out on purpose?');
	}
	if (norm(c.h1.live) !== norm(c.h1.dev) && c.h1.live) {
		comments.push('> Hi! The main heading (H1) on **' + pageName + '** changes from **' + q(c.h1.live, 120) + '** (live) to **' + q(c.h1.dev, 120) + '** (new). This can affect search rankings. Please confirm the new heading (SEO sign-off).');
	}
	if (comments.length) {
		L.push('### Client comments, ready to post (SK-15)');
		L.push('_Post on the Figma frame for this page, or on the Trello card. Review each one before posting._');
		L.push('');
		comments.forEach((cm, i) => {
			L.push('**[LC-' + String(idx + 1).padStart(2, '0') + '-' + (i + 1) + ']** ' + pageName);
			L.push(cm);
			L.push('');
		});
	}
	return L.join('\n');
}

function writeReport(results, outDir) {
	fs.mkdirSync(outDir, { recursive: true });
	const ok = results.filter((r) => r.cmp);
	const L = [];
	L.push('# Live vs dev content comparison');
	L.push('');
	L.push('Generated ' + new Date().toLocaleString() + ' · ' + results.length + ' page(s) · ' + ok.length + ' compared · ' + (results.length - ok.length) + ' not verified');
	L.push('');
	L.push('| # | Dev page | Source | Coverage | Missing | Changed | Extra |');
	L.push('|---|---|---|---|---|---|---|');
	results.forEach((r, i) => {
		const p = new URL(r.dev).pathname;
		if (!r.cmp) L.push('| ' + (i + 1) + ' | ' + p + ' | ' + (r.notFound ? '404 on live' : 'not read') + ' | NOT VERIFIED | | | |');
		else {
			const c = r.cmp;
			L.push('| ' + (i + 1) + ' | ' + p + ' | ' + r.source + ' | ' + c.coverage + '% | ' + c.rows.filter((x) => x.status === 'missing').length + ' | ' + c.rows.filter((x) => x.status === 'changed').length + ' | ' + c.extra.length + ' |');
		}
	});
	L.push('');
	L.push('_How to read this: **Missing** = live text not found on dev. **Changed** = similar text with different wording or numbers. **Extra** = text only on dev. Matching ignores letter case, punctuation and quote styles. A low coverage score on a page that was deliberately rewritten is expected; check that the client approved the rewrite._');
	L.push('');
	results.forEach((r, i) => L.push(pageSection(r, i)));
	const md = path.join(outDir, 'live-compare.md');
	fs.writeFileSync(md, L.join('\n'));
	fs.writeFileSync(path.join(outDir, 'live-compare.json'), JSON.stringify(results, null, 2));
	fs.writeFileSync(path.join(outDir, 'live-compare.html'), mdToHtml(L.join('\n')));
	return md;
}

// Small Markdown → HTML for the report view (headings, tables, lists, quotes, bold, code, links).
function mdToHtml(md) {
	const e = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	const inline = (s) =>
		e(s)
			.replace(/`([^`]+)`/g, '<code>$1</code>')
			.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
			.replace(/_([^_]{6,})_/g, '<em>$1</em>')
			.replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')
			.replace(/^\[ \] /, '<input type="checkbox"> ');
	const out = [];
	const lines = md.split('\n');
	for (let i = 0; i < lines.length; i++) {
		const l = lines[i];
		if (/^\|/.test(l)) {
			const rows = [];
			while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
			i--;
			const cells = (r) => r.split('|').slice(1, -1).map((c) => c.trim());
			out.push('<table><thead><tr>' + cells(rows[0]).map((c) => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>' + rows.slice(2).map((r) => '<tr>' + cells(r).map((c) => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>');
		} else if (/^> /.test(l)) {
			const q = [];
			while (i < lines.length && /^> /.test(lines[i])) q.push(inline(lines[i++].slice(2)));
			i--;
			out.push('<blockquote>' + q.join('<br>') + '</blockquote>');
		} else if (/^- /.test(l)) {
			const items = [];
			while (i < lines.length && (/^- /.test(lines[i]) || /^  \S/.test(lines[i]))) {
				if (/^- /.test(lines[i])) items.push(inline(lines[i].slice(2)));
				else items[items.length - 1] += '<br>' + inline(lines[i].trim());
				i++;
			}
			i--;
			out.push('<ul>' + items.map((x) => '<li>' + x + '</li>').join('') + '</ul>');
		} else if (/^#{1,3} /.test(l)) {
			const n = l.match(/^#+/)[0].length;
			out.push('<h' + n + '>' + inline(l.slice(n + 1)) + '</h' + n + '>');
		} else if (l.trim()) out.push('<p>' + inline(l) + '</p>');
	}
	return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Live vs dev comparison</title><style>body{font:15px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1d2433;max-width:1080px;margin:0 auto;padding:32px 24px;background:#fafbfc}h1{font-size:26px}h2{margin-top:40px;padding-top:16px;border-top:2px solid #1d2433}h3{margin-top:28px;font-size:16px;text-transform:uppercase;letter-spacing:.04em;color:#4a5468}table{border-collapse:collapse;width:100%;background:#fff;margin:12px 0}th,td{border:1px solid #dde2ea;padding:7px 10px;text-align:left;vertical-align:top}th{background:#f0f3f8}code{background:#eef1f6;padding:1px 5px;border-radius:4px;font-size:12px}blockquote{background:#fff8e6;border-left:4px solid #e0a100;margin:10px 0 18px;padding:12px 16px;border-radius:0 6px 6px 0}li{margin:6px 0}a{color:#C40000;word-break:break-all}em{color:#5b6475}</style></head><body>' + out.join('\n') + '</body></html>';
}

// ---------- page map ----------

function readMap(file, devBase) {
	const txt = fs.readFileSync(file, 'utf8');
	const pairs = [];
	for (const line of txt.split(/\r?\n/)) {
		let cells;
		if (/^\s*\|/.test(line)) cells = line.split('|').slice(1, -1).map((c) => c.trim());
		else if (/,|\t/.test(line)) cells = line.split(/,|\t/).map((c) => c.trim());
		else continue;
		const live = cells.find((c) => /^https?:\/\//i.test(c));
		const devCell = cells.find((c) => c !== live && (/^\//.test(c) || /^https?:\/\//i.test(c)));
		if (!live || !devCell) continue;
		pairs.push({ live, dev: /^https?:/i.test(devCell) ? devCell : new URL(devCell, devBase).href });
	}
	return pairs;
}

async function runCompare(opts) {
	let pairs = [];
	if (opts.map) pairs = readMap(opts.map, opts.devBase);
	if (opts.live && opts.dev) pairs.push({ live: opts.live, dev: opts.dev });
	if (!pairs.length) throw new Error('Nothing to compare. Give --live and --dev, or --map with a page map.');

	const browser = await require('./browser').launchBrowser();
	const context = await browser.newContext({ javaScriptEnabled: false });
	const results = [];
	try {
		for (const p of pairs) {
			opts.log('Comparing ' + p.live + '  →  ' + p.dev);
			const r = { live: p.live, dev: p.dev };
			const lv = await getLive(p.live, opts);
			r.tried = lv.tried;
			if (lv.notFound) r.notFound = true;
			const dv = await httpGet(p.dev);
			if (dv.status !== 200) {
				r.devError = 'Dev page returned ' + (dv.status || dv.error);
				opts.log('  dev page not reachable: ' + r.devError);
			}
			if (lv.html && dv.status === 200) {
				Object.assign(r, { source: lv.source, sourceUrl: lv.sourceUrl, snapshotDate: lv.snapshotDate, ageDays: lv.ageDays });
				const live = await extract(context, lv.html, p.live);
				const dev = await extract(context, dv.html, p.dev);
				r.cmp = compare(live, dev);
				opts.log('  source: ' + lv.source + ' · coverage ' + r.cmp.coverage + '%');
			} else if (!lv.html) opts.log('  live content not available: ' + lv.tried.join(' · '));
			results.push(r);
		}
	} finally {
		await browser.close();
	}
	return { results, report: writeReport(results, opts.out) };
}

module.exports = { runCompare, compare, norm, slugFor };
