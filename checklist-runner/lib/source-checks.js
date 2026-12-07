const fs = require('fs');
const path = require('path');

function walk(dir, filter, out = []) {
	if (!fs.existsSync(dir)) return out;
	for (const name of fs.readdirSync(dir)) {
		if (name === 'node_modules' || name === '_site' || name === '.git' || name === '.jekyll-cache' || name === '_ai-workflow' || name === '.claude') continue;
		const full = path.join(dir, name);
		const st = fs.statSync(full);
		if (st.isDirectory()) walk(full, filter, out);
		else if (filter(full)) out.push(full);
	}
	return out;
}

function readConfig(root) {
	const file = path.join(root, '_config.yml');
	const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
	const get = (key) => {
		const m = text.match(new RegExp('^' + key + ":\\s*['\"]?([^'\"#\\r\\n]*)['\"]?", 'm'));
		return m ? m[1].trim() : '';
	};
	const collections = [];
	const block = text.match(/^collections:\s*\r?\n((?:[ \t]+.*\r?\n|\s*\r?\n)+)/m);
	if (block) {
		for (const m of block[1].matchAll(/^[ \t]{2,4}([a-zA-Z_][\w-]*):\s*$/gm)) collections.push(m[1]);
	}
	const outputOff = new Set();
	if (block) {
		const parts = block[1].split(/^[ \t]{2,4}(?=[a-zA-Z_][\w-]*:\s*$)/m);
		for (const part of parts) {
			const n = part.match(/^([a-zA-Z_][\w-]*):/);
			if (n && /output:\s*false/.test(part)) outputOff.add(n[1]);
		}
	}
	const title = get('title');
	const company = get('company');
	const legal = /^legal:\s*true/m.test(text) || collections.some((c) => /^(attorneys?|lawyers?|practice-?areas?)$/i.test(c)) || /\b(law firm|law offices?|attorneys?|lawyers?|P\.C\.|LLP|Esq)\b/i.test(title + ' ' + company);
	return {
		text,
		url: get('url'),
		title,
		company,
		siteName: company || (title.split('|')[0].trim().length <= 45 ? title.split('|')[0].trim() : ''),
		phone: get('phone'),
		legal,
		collections,
		outputOff,
	};
}

function frontMatter(text) {
	const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
	return m ? m[1] : null;
}

function fmValue(fm, key) {
	const m = fm.match(new RegExp('^\\s*' + key + ":\\s*(.*)$", 'm'));
	if (!m) return null;
	return m[1].trim().replace(/^['"]|['"]$/g, '');
}

// Pages that must stay off the sitemap.
const UTILITY_PAGE = /^_misc\/(404|thank-you|accessibility-statement|disclaimer|sitemap)\.md$/i;

// Long text in front matter: "|" keeps line breaks as typed (addresses, lists, code); ">" joins
// wrapped lines into one paragraph. Returns at most one finding per kind, with a line offset.
function textBlockProblems(fm) {
	const lines = fm.split(/\r?\n/);
	const out = {};
	const SKIP = /^(titletag|description|title|permalink|url|image|alt)$/i;
	for (let i = 0; i < lines.length; i++) {
		const m = lines[i].match(/^(\s*)(?:-\s+)?([A-Za-z_][\w-]*):\s*(.*)$/);
		if (!m || SKIP.test(m[2])) continue;
		const indent = m[1].length;
		const val = m[3].trim();
		const block = val.match(/^([|>])[+-]?\d*\s*(?:#.*)?$/);
		if (!block) {
			const plain = val.replace(/^['"]|['"]$/g, '');
			if (plain.length > 200 && plain.split(/\s+/).length > 25 && !out.long) out.long = { line: i, key: m[2], n: plain.length };
			if (/^"[^"]*\\n/.test(val) && !out.escaped) out.escaped = { line: i, key: m[2] };
			continue;
		}
		const body = [];
		for (let j = i + 1; j < lines.length; j++) {
			if (lines[j].trim() && lines[j].match(/^\s*/)[0].length <= indent) break;
			if (lines[j].trim()) body.push(lines[j].trim());
		}
		if (block[1] === '|') {
			const wrapped = body.some((l, k) => k > 0 && !/[.!?:;)"'”’>]$/.test(body[k - 1]) && /^[a-z]/.test(l) && !/^[-*]\s/.test(l));
			if (wrapped && !out.pipe) out.pipe = { line: i, key: m[2] };
		} else if (body.some((l) => /^([-*]\s|<[a-z])/i.test(l)) && !out.fold) out.fold = { line: i, key: m[2] };
	}
	return out;
}

const SMALL_WORDS = new Set(['is', 'are', 'vs.', 'a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'so', 'yet', 'at', 'by', 'in', 'of', 'on', 'to', 'up', 'as', 'vs', 'via', 'with', 'from', 'into', 'per']);

function toTitleCase(s) {
	return s
		.split(' ')
		.map((w, i) => (i > 0 && SMALL_WORDS.has(w.toLowerCase()) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1)))
		.join(' ');
}

function titleProblem(title, strict) {
	if (!title || !/[a-z]/i.test(title)) return null;
	if (/will go here|looks like this|page name for|need to add|lorem/i.test(title)) return { sev: 'fail', why: 'placeholder text from the template', fix: 'Set the real page name.' };
	if (title.length > 3 && title === title.toUpperCase()) return { sev: 'fail', why: 'all capitals', fix: 'Use Title Case: `' + toTitleCase(title.toLowerCase()) + '`.' };
	if (!strict) return null;
	const wrong = title.split(/\s+/).filter((w, i) => /^[a-z]/.test(w) && (i === 0 || !SMALL_WORDS.has(w.toLowerCase())));
	if (wrong.length) return { sev: 'warn', why: 'not in Title Case (' + wrong.join(', ') + ')', fix: 'Use `' + toTitleCase(title) + '`.' };
	return null;
}

const ODD_ENTITY = /&#\d+;|&#x[0-9a-f]+;|&amp;|&hellip;|&quot;|&rsquo;|&lsquo;|&ldquo;|&rdquo;|&nbsp;/i;

function runSourceChecks(root, add, log) {
	const rel = (f) => path.relative(root, f).replace(/\\/g, '/');
	const cfg = readConfig(root);

	log('Source: SCSS rules');
	const varsFile = path.join(root, 'assets', 'css', '_variables.scss');
	const varHex = {};
	if (fs.existsSync(varsFile)) {
		for (const m of fs.readFileSync(varsFile, 'utf8').matchAll(/^\s*(\$[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\b/gm)) {
			const hex = m[2].toUpperCase();
			if (!varHex[hex]) varHex[hex] = m[1];
		}
	}

	const VENDOR = /\.min\.|[\\/](vendor|vendors|plugins?|modules|lib|libs|third-?party)[\\/]|slick|bootstrap|intltelinput|swiper|fancybox|font-?awesome|fontawesome|normalize|owl\.|aos\.|magnific|select2|jquery|lightbox|glightbox|flatpickr|animate\.|fonts\.css$/i;
	const isMinified = (f) => {
		const head = fs.readFileSync(f, 'utf8').slice(0, 6000);
		return head.split(/\r?\n/).some((l) => l.length > 1500);
	};
	const scss = walk(path.join(root, 'assets', 'css'), (f) => /\.s?css$/.test(f) && !VENDOR.test(f) && !isMinified(f));
	for (const file of scss) {
		const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
		let inBlock = false;
		lines.forEach((raw, i) => {
			const where = rel(file) + ':' + (i + 1);
			const line = raw.replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""');
			if (inBlock) {
				if (line.includes('*/')) inBlock = false;
				return;
			}
			const blockStart = line.indexOf('/*');
			if (blockStart !== -1) {
				const banner = /^\s*\/\*{3,}[\s\S]*\*{3,}\/\s*$/.test(line) || /^\s*\/\*{3,}\s*$/.test(line) || /^\s*\*{3,}\/\s*$/.test(line);
				const isBannerBlock = /^\s*\/\*{3,}/.test(line);
				if (!banner && !isBannerBlock) {
					add('CSS-04', 'fail', where, 'Comment: `' + raw.trim().slice(0, 90) + '`', 'Remove the comment (only /*** SECTION ***/ banners are allowed).');
				}
				if (!line.includes('*/', blockStart + 2)) inBlock = true;
			}
			const code = line.replace(/\/\*.*?\*\//g, '');
			if (/(^|[^:])\/\/(?!.*\))/.test(code)) {
				add('CSS-04', 'fail', where, 'Inline comment: `' + raw.trim().slice(0, 90) + '`', 'Remove the inline comment.');
			}
			const clean = code.replace(/(^|[^:])\/\/.*$/, '$1');
			if (/calc\(/i.test(clean)) add('CSS-01', 'fail', where, '`' + raw.trim().slice(0, 100) + '`', 'Replace calc() with the actual value.');
			if (/[\d.]\s*(vw|vmax|vmin)\b/i.test(clean)) add('CSS-02', 'fail', where, '`' + raw.trim().slice(0, 100) + '`', 'Replace vw/vmax/vmin with px, %, max-width or media queries.');
			if (/display\s*:\s*(inline-)?grid\b/i.test(clean)) add('CSS-03', 'fail', where, '`' + raw.trim().slice(0, 100) + '`', 'Rebuild this layout with flexbox.');
			const lh = clean.match(/line-height\s*:\s*([\d.]+)(px|rem|em)\b/i);
			if (lh) add('CSS-05', 'fail', where, '`' + raw.trim().slice(0, 100) + '`', 'Use a unitless ratio (line-height px ÷ font-size px, e.g. 70/60 = 1.1667).');
			if (!file.endsWith('_variables.scss')) {
				for (const hm of clean.matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)) {
					const hex = ('#' + hm[1]).toUpperCase();
					if (varHex[hex] && !/^\s*\$/.test(clean)) {
						add('CSS-07', 'warn', where, '`' + hex + '` is hard-coded; variable `' + varHex[hex] + '` exists.', 'Use ' + varHex[hex] + ' instead of the hex value.');
					}
				}
			}
		});
	}

	log('Source: config & project files');
	if (!/^https:\/\//.test(cfg.url) || /\/$/.test(cfg.url)) {
		add('CFG-01', 'fail', '_config.yml', 'url is `' + cfg.url + '`', 'Set url to https://… with no trailing slash.');
	}
	if (!cfg.company) add('CFG-02', 'fail', '_config.yml', 'company is empty', 'Add the company name under company:.');
	for (const [id, file, msg] of [
		['CFG-03', 'htaccess', 'htaccess file exists (not needed on Vercel)'],
		['CFG-03', '.htaccess', '.htaccess file exists (not needed on Vercel)'],
		['CFG-04', 'README-for-html-websites.md', 'README-for-html-websites.md exists'],
	]) {
		if (fs.existsSync(path.join(root, file))) add(id, 'fail', file, msg, 'Delete ' + file + '.');
	}
	if (fs.existsSync(path.join(root, 'search.md'))) {
		const navText = ['_includes/nav.html', '_includes/mobilenav.html', '_includes/footer.html']
			.map((f) => (fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f), 'utf8') : ''))
			.join('');
		if (!/\/search\/?["']/.test(navText)) {
			add('CFG-05', 'warn', 'search.md', 'search.md exists but no nav/footer link points to /search/', 'Delete search.md if search is not set up on the site.');
		}
	}
	if (cfg.collections.includes('components') || fs.existsSync(path.join(root, '_components'))) {
		add('CFG-06', 'fail', '_config.yml', 'The `components` collection is still configured', 'Remove the components collection from _config.yml (and the _components folder if present).');
	}

	log('Source: fonts, logo, preload, copyright');
	for (const f of walk(path.join(root, 'assets', 'fonts'), () => true)) {
		if (!/\.(woff2?)$/i.test(f)) add('FNT-01', 'fail', rel(f), 'Font file is not woff/woff2', 'Convert to woff2/woff or delete it if unused.');
	}
	const meta = path.join(root, '_includes', 'header-meta-include.html');
	if (fs.existsSync(meta)) {
		const t = fs.readFileSync(meta, 'utf8');
		if (!/rel=["']preload["'][^>]*as=["']font["']|as=["']font["'][^>]*rel=["']preload["']/i.test(t)) {
			add('FNT-02', 'fail', rel(meta), 'No <link rel="preload" as="font"> found', 'Preload the hero/titlebar fonts (woff2, crossorigin) at the bottom of header-meta-include.html.');
		}
		const tcTag = t.match(/<meta[^>]*name=["']theme-color["'][^>]*>/i);
		const tcVal = tcTag ? (tcTag[0].match(/content=["']([^"']*)["']/i) || [])[1] || '' : '';
		const tcLiquid = tcTag && /\{\{/.test(tcTag[0]);
		if (!tcLiquid && (!tcTag || !/^#[0-9a-f]{3,8}$/i.test(tcVal))) {
			add('SEO-09', 'fail', rel(meta), 'theme-color is `' + (tcTag ? tcVal : 'missing') + '`', "Set theme-color to the site's brand colour (a hex value).");
		}
	}
	for (const f of ['_includes/nav.html', '_includes/mobilenav.html']) {
		const full = path.join(root, f);
		if (!fs.existsSync(full)) continue;
		const t = fs.readFileSync(full, 'utf8');
		const logo = t.match(/<img[^>]*src=["']([^"']*logo[^"']*)["']/i);
		if (logo && /\.svg(\?|$)/i.test(logo[1])) add('IMG-04', 'fail', f, 'Logo is SVG: ' + logo[1], 'Export the logo as .webp and use that.');
	}
	const footer = path.join(root, '_includes', 'footer.html');
	if (fs.existsSync(footer)) {
		const lines = fs.readFileSync(footer, 'utf8').split(/\r?\n/);
		lines.forEach((l, i) => {
			const visible = l.replace(/<!--[\s\S]*?-->/g, '').replace(/<svg[\s\S]*?<\/svg>/gi, '');
			if (/(©|&copy;|copyright)(?![^<]*(license|fontawesome))[^<{]{0,25}\b20\d\d\b/i.test(visible)) {
				add('CON-07', 'fail', rel(footer) + ':' + (i + 1), 'Hard-coded copyright year: `' + l.trim().slice(0, 80) + '`', 'Use the template year script / {{ site.time | date: "%Y" }}.');
			}
		});
	}

	log('Source: templates & front matter');
	const seoBuckets = new Map();
	const seo3 = (core, col, kind, where, detail, fix) => {
		if (core) return add('SEO-03', 'warn', where, detail, fix);
		const k = col + '|' + kind;
		if (!seoBuckets.has(k)) seoBuckets.set(k, []);
		seoBuckets.get(k).push({ where, detail, fix });
	};
	const templates = walk(root, (f) => /\.(html|md)$/i.test(f) && !/[\\/](_site|node_modules|admin|_uilibraries|_components)[\\/]/.test(f) && !/README/i.test(f));
	// CNT-09: the same fact stated differently on different pages (years of experience,
	// number of clients/cases, Martindale-Hubbell AV vs BV). Blog posts are skipped.
	const figures = { years: new Map(), clients: new Map(), rating: new Map() };
	const note = (kind, value, where) => {
		if (!figures[kind].has(value)) figures[kind].set(value, []);
		figures[kind].get(value).push(where);
	};
	for (const file of templates) {
		const r = rel(file);
		if (/^_blogposts\//.test(r) || /^_(uilibraries|components)\//.test(r)) continue;
		const text = fs.readFileSync(file, 'utf8');
		const lineOf = (idx) => text.slice(0, idx).split('\n').length;
		for (const m of text.matchAll(/\b(\d{1,2})\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:combined\s+|legal\s+|law\s+|trial\s+|practice\s+|courtroom\s+)?experience/gi)) note('years', m[1], r + ':' + lineOf(m.index));
		for (const m of text.matchAll(/\b(\d{1,3}(?:,\d{3})+|\d{4,})\+?\s+(?:clients|cases)\b/gi)) note('clients', m[1].replace(/,/g, ''), r + ':' + lineOf(m.index));
		for (const m of text.matchAll(/\b(AV|BV)\b(?:[\s®-]{0,3})(?:Preeminent|Distinguished|Peer|rat)/g)) note('rating', m[1], r + ':' + lineOf(m.index));
	}
	const label = { years: 'Years of experience', clients: 'Number of clients/cases', rating: 'Martindale-Hubbell rating' };
	for (const kind of Object.keys(figures)) {
		if (figures[kind].size < 2) continue;
		const parts = [...figures[kind]].map(([v, w]) => '"' + (kind === 'clients' ? Number(v).toLocaleString('en-US') : v) + '" (' + w.slice(0, 2).join(', ') + (w.length > 2 ? ' +' + (w.length - 2) : '') + ')');
		add('CNT-09', 'warn', [...figures[kind].values()][0][0], label[kind] + ' differs between pages: ' + parts.join(' vs '), 'Confirm the correct figure with the client (COB) and use it on every page.');
	}

	for (const file of templates) {
		const text = fs.readFileSync(file, 'utf8');
		const r = rel(file);
		const lineOf = (idx) => text.slice(0, idx).split('\n').length;
		// HTML-05: template placeholders and text cut off with [...] (not in front matter descriptions/excerpts)
		const body = text.replace(/^\s*(description|excerpt|summary)\s*:.*$/gim, '');
		const ph = [...body.matchAll(/\b(?:X{2,3}-X{2,3}(?:-X{2,4})?|Section XX)\b/g)];
		if (ph.length) add('HTML-05', 'fail', r + ':' + lineOf(text.indexOf(ph[0][0])), 'Placeholder "' + ph[0][0] + '" (' + ph.length + ' in this file)', 'Replace it with the real value, or remove the sentence.');
		const cut = [...body.matchAll(/\[\s*(?:\.\.\.|…)\s*\]/g)];
		if (cut.length) add('HTML-05', 'warn', r + ':' + lineOf(text.indexOf(cut[0][0])), 'Text cut off with "' + cut[0][0] + '" (' + cut.length + ' in this file)', 'Use the full text from the approved source.');
		if (/^_(includes|layouts)\//.test(r)) {
			for (const m of text.matchAll(/<!--([\s\S]*?)-->/g)) {
				if (/<\/?[a-z][\s\S]*?>/i.test(m[1]) && !/^\[if/i.test(m[1].trim())) {
					add('HTML-04', 'fail', r + ':' + lineOf(m.index), 'Commented-out HTML: `' + m[0].replace(/\s+/g, ' ').slice(0, 90) + '`', 'Delete the unused commented-out markup.');
				}
			}
		}
		const lorem = [...text.matchAll(/lorem ipsum|dolor sit amet/gi)];
		if (lorem.length) {
			add('HTML-05', 'fail', r + ':' + lineOf(lorem[0].index), 'Filler text found (' + lorem.length + ' place' + (lorem.length > 1 ? 's' : '') + ' in this file)', 'Replace with real content, or add an "Ask Client" item.');
		}
		if (!/^_blogposts\//.test(r)) {
			for (const m of text.matchAll(/findlaw/gi)) add('SEO-10', 'fail', r + ':' + lineOf(m.index), 'FindLaw reference', 'Remove the FindLaw link/badge.');
		}
		const col = (r.match(/^_([\w-]+)\//) || [])[1];
		const isCollection = col && cfg.collections.includes(col) && !cfg.outputOff.has(col) && !['components', 'uilibraries'].includes(col);
		const fm = isCollection || /^[^/]+\.md$/.test(r) ? frontMatter(text) : null;
		const isCorePage = !col || /^(pages|pageshtml|misc)$/.test(col);
		if (!fm) continue;
		if (/^(README|search)\.md$/i.test(r)) continue;
		const titletag = fmValue(fm, 'titletag');
		const desc = fmValue(fm, 'description');
		const sitemap = fmValue(fm, 'sitemap');
		const fmLine = (key) => {
			const i = text.search(new RegExp('^\\s*' + key + ':', 'm'));
			return i === -1 ? '' : ':' + lineOf(i);
		};
		if (!titletag || /need to add/i.test(titletag)) add('SEO-01', 'fail', r, 'seo.titletag missing or default', 'Add a real seo.titletag.');
		if (!desc || /need to add/i.test(desc)) add('SEO-01', 'fail', r, 'seo.description missing or default', 'Add a real seo.description.');
		if (titletag && ODD_ENTITY.test(titletag)) add('SEO-02', 'fail', r + fmLine('titletag'), 'Odd characters in titletag: `' + titletag + '`', 'Replace HTML entities with plain characters (&, \').');
		if (desc && ODD_ENTITY.test(desc)) add('SEO-02', 'fail', r + fmLine('description'), 'Odd characters in description', 'Replace HTML entities with plain characters (&, \').');
		if (titletag && titletag.length > 60) seo3(isCorePage, col, 'title', r + fmLine('titletag'), 'titletag is ' + titletag.length + ' characters', 'Keep the title tag to 60 characters or less.');
		if (desc && (desc.length > 160 || desc.length < 70)) seo3(isCorePage, col, 'description', r + fmLine('description'), 'description is ' + desc.length + ' characters', 'Keep the description between 70 and 160 characters.');
		const tm = fm.match(/^title:\s*(.*)$/m);
		const title = tm ? tm[1].trim().replace(/^['"]|['"]$/g, '') : '';
		const tBad = titleProblem(title, isCorePage);
		if (tBad) add('HTML-09', tBad.sev, r + ':' + lineOf(text.indexOf(tm[0])), 'Page title `' + title + '`: ' + tBad.why, tBad.fix);
		if (sitemap === null) add('SEO-05', 'fail', r, 'No `sitemap:` key in front matter', 'Add sitemap: true (or false for pages that should not be listed).');
			if (UTILITY_PAGE.test(r) && sitemap !== null && sitemap.toLowerCase() !== 'false') add('SEO-11', 'fail', r + fmLine('sitemap'), '`sitemap: ' + sitemap + '` on a page that must stay off the sitemap', 'Set sitemap: false.');
			const fmStart = lineOf(text.indexOf(fm));
			const tb = textBlockProblems(fm);
			const at = (p) => r + ':' + (fmStart + p.line);
			if (tb.long) add('HTML-12', 'warn', at(tb.long), '`' + tb.long.key + '` is a long paragraph (' + tb.long.n + ' characters) on one line', 'Write it as a `>` block so wrapped lines show as one paragraph.');
			if (tb.pipe) add('HTML-12', 'warn', at(tb.pipe), '`' + tb.pipe.key + ': |` has lines wrapped in the middle of a sentence', 'Use `>` for a paragraph. Keep `|` only where the line breaks must stay (addresses, lists, code).');
			if (tb.fold) add('HTML-12', 'warn', at(tb.fold), '`' + tb.fold.key + ': >` holds list items or markup that need their line breaks', 'Use `|` so the line breaks stay as typed.');
			if (tb.escaped) add('HTML-12', 'warn', at(tb.escaped), '`' + tb.escaped.key + '` uses \\n inside quotes to break lines', 'Use a `|` block so line breaks stay as typed.');
	}

	for (const [k, list] of seoBuckets) {
		const [col, kind] = k.split('|');
		if (list.length <= 5) {
			for (const i of list) add('SEO-03', 'warn', i.where, i.detail, i.fix);
			continue;
		}
		const eg = list.slice(0, 3).map((i) => i.where.replace(/^.*\//, '').replace(/:\d+$/, '')).join(', ');
		add('SEO-03', 'warn', '_' + col + '/', list.length + ' files have a ' + (kind === 'title' ? 'title tag over 60 characters' : 'description outside 70 to 160 characters') + ' (for example ' + eg + ')', list[0].fix + ' For imported posts this is usually fine; review only the important ones.');
	}

	log('Source: sitemap & global scripts');
	const sm = path.join(root, 'sitemap.xml');
	if (fs.existsSync(sm)) {
		const t = fs.readFileSync(sm, 'utf8');
		for (const c of cfg.collections) {
			if (['components', 'uilibraries'].includes(c) || cfg.outputOff.has(c)) continue;
			const cdir = path.join(root, '_' + c);
			if (!fs.existsSync(cdir) || !walk(cdir, (f) => /\.(md|html)$/i.test(f)).length) continue;
			if (!new RegExp('site\\.' + c + '\\b').test(t)) add('SEO-07', 'fail', 'sitemap.xml', 'Collection `' + c + '` is not included in sitemap.xml', 'Add a loop over site.' + c + ' to sitemap.xml if those pages should be listed.');
		}
	} else {
		add('SEO-06', 'fail', 'sitemap.xml', 'sitemap.xml is missing', 'Add the sitemap template.');
	}
	const gs = path.join(root, '_includes', 'global-scripts.html');
	if (fs.existsSync(gs)) {
		const allTemplates = templates.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
		const gsLines = fs.readFileSync(gs, 'utf8').split(/\r?\n/);
		gsLines.forEach((l, i) => {
			const m = l.match(/src=["']\/?([^"']+\.js)["']/);
			if (!m || /^\s*<!--/.test(l)) return;
			const jsFile = path.join(root, m[1]);
			if (!fs.existsSync(jsFile)) {
				add('PERF-02', 'fail', rel(gs) + ':' + (i + 1), 'Script file not found: ' + m[1], 'Remove the script tag or add the file.');
				return;
			}
			if (/\.min\.js$/.test(m[1])) return;
			const js = fs.readFileSync(jsFile, 'utf8');
			const hooks = new Set();
			for (const q of js.matchAll(/(?:querySelector(?:All)?|closest|matches)\(\s*['"]([^'"]+)['"]/g)) {
				for (const tok of q[1].matchAll(/[.#]([a-zA-Z][\w-]*)/g)) hooks.add(tok[1]);
			}
			for (const q of js.matchAll(/getElement(?:s)?By(?:Id|ClassName)\(\s*['"]([^'"]+)['"]/g)) hooks.add(q[1].split(' ')[0]);
			if (!hooks.size) return;
			const used = [...hooks].some((h) => allTemplates.includes(h));
			if (!used) add('PERF-02', 'warn', rel(gs) + ':' + (i + 1), m[1] + ' looks unused (none of ' + [...hooks].slice(0, 4).join(', ') + ' found in templates)', 'Confirm and remove the script tag if it is not used.');
		});
	}

	legalContentChecks(root, templates, rel, cfg, add);
	clientReportedChecks(root, add);
	return cfg;
}

// ---------- Legal sites: advertising wording (CNT-10) and another state's law (CNT-11) ----------
const US_STATES = ['alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut', 'delaware', 'florida', 'georgia', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'maine', 'maryland', 'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska', 'nevada', 'new-hampshire', 'new-jersey', 'new-mexico', 'new-york', 'north-carolina', 'north-dakota', 'ohio', 'oklahoma', 'oregon', 'pennsylvania', 'rhode-island', 'south-carolina', 'south-dakota', 'tennessee', 'texas', 'utah', 'vermont', 'virginia', 'washington', 'west-virginia', 'wisconsin', 'wyoming'];
const STATE_ABBR = { al: 'alabama', ak: 'alaska', az: 'arizona', ar: 'arkansas', ca: 'california', co: 'colorado', ct: 'connecticut', de: 'delaware', fl: 'florida', ga: 'georgia', hi: 'hawaii', id: 'idaho', il: 'illinois', in: 'indiana', ia: 'iowa', ks: 'kansas', ky: 'kentucky', la: 'louisiana', me: 'maine', md: 'maryland', ma: 'massachusetts', mi: 'michigan', mn: 'minnesota', ms: 'mississippi', mo: 'missouri', mt: 'montana', ne: 'nebraska', nv: 'nevada', nh: 'new-hampshire', nj: 'new-jersey', nm: 'new-mexico', ny: 'new-york', nc: 'north-carolina', nd: 'north-dakota', oh: 'ohio', ok: 'oklahoma', or: 'oregon', pa: 'pennsylvania', ri: 'rhode-island', sc: 'south-carolina', sd: 'south-dakota', tn: 'tennessee', tx: 'texas', ut: 'utah', vt: 'vermont', va: 'virginia', wa: 'washington', wv: 'west-virginia', wi: 'wisconsin', wy: 'wyoming' };

// The firm's state(s): "State(s) of practice:" in _ai-workflow/project-brief.md
function practiceStates(root) {
	const brief = path.join(root, '_ai-workflow', 'project-brief.md');
	if (!fs.existsSync(brief)) return [];
	const m = fs.readFileSync(brief, 'utf8').match(/State\(s\) of practice:\s*(.+)/i);
	if (!m) return [];
	return US_STATES.filter((s) => new RegExp('\\b' + s.replace('-', '[ -]') + '\\b', 'i').test(m[1]));
}

function legalContentChecks(root, templates, rel, cfg, add) {
	if (!cfg.legal) return;
	const states = practiceStates(root);
	// Advertising claims only: "the best way to…" or "the Constitution guarantees…" are not flagged.
	const WORDING = /\b(the best (?:lawyer|attorney|law firm|firm|defense|criminal defense|dui|counsel|representation)|best (?:lawyer|attorney|law firm)s?|top[- ]rated|top (?:lawyer|attorney|law firm)s?|number one (?:lawyer|attorney|firm)|leading (?:lawyer|attorney|law firm|firm)|premier (?:lawyer|attorney|law firm|firm|defense)|unmatched|unparalleled|specialist|speciali[sz](?:e|es|ed|ing) in|experts? in|expert (?:lawyer|attorney|legal|defense|representation)|we guarantee|i guarantee|guaranteed (?:result|outcome|win|dismissal|acquittal)s?)\b/gi;
	const wording = new Map();
	for (const file of templates) {
		const r = rel(file);
		if (!/^_(blogposts|practice-areas|pages|pageshtml|attorneys?|includes|layouts)\//.test(r) && !/^[^/]+\.(md|html)$/.test(r)) continue;
		const text = fs.readFileSync(file, 'utf8');
		const lineOf = (idx) => text.slice(0, idx).split('\n').length;
		for (const m of text.matchAll(WORDING)) {
			const before = text.slice(Math.max(0, m.index - 30), m.index).toLowerCase();
			if (/not (?:a |an )?$|no |never |cannot |can't /.test(before)) continue; // "we cannot guarantee", "not a specialist"
			const k = m[0].toLowerCase();
			if (!wording.has(k)) wording.set(k, []);
			wording.get(k).push(r + ':' + lineOf(m.index));
		}
		// CNT-11: links to another state's law or agencies
		if (states.length) {
			for (const l of text.matchAll(/\]\((https?:\/\/[^)\s]+)\)|href=["'](https?:\/\/[^"']+)["']/g)) {
				const url = (l[1] || l[2]).toLowerCase();
				let host = '';
				try {
					host = new URL(url).hostname;
				} catch (e) {
					continue;
				}
				let other = '';
				const gov = host.match(/(?:^|\.)([a-z]{2})\.gov$/); // e.g. in.gov, www.in.gov
				if (gov && STATE_ABBR[gov[1]] && !states.includes(STATE_ABBR[gov[1]])) other = STATE_ABBR[gov[1]];
				const cnty = host.match(/^(?:www\.)?[a-z-]+county([a-z]{2})\.gov$/); // e.g. lakecountyin.gov
				if (!other && cnty && STATE_ABBR[cnty[1]] && !states.includes(STATE_ABBR[cnty[1]])) other = STATE_ABBR[cnty[1]];
				const byName = US_STATES.find((st) => new RegExp('(?:^|\\.)' + st.replace('-', '') + '\\.gov$').test(host)); // e.g. codes.ohio.gov
				if (!other && byName && !states.includes(byName)) other = byName;
				const named = url.match(/(?:norml\.org\/laws|statelaws\.findlaw\.com|findlaw\.com\/state|justia\.com\/codes|law\.justia\.com\/codes)\/([a-z-]+?)(?:-law|-penalties[\w-]*)?(?:\/|$)/);
				if (!other && named && US_STATES.includes(named[1]) && !states.includes(named[1])) other = named[1];
				if (other) add('CNT-11', 'fail', r + ':' + lineOf(l.index), 'Links to ' + other.replace('-', ' ') + ' law/agency (' + url.slice(0, 90) + ') on a ' + states.join('/') + ' firm site', 'Use the ' + states.join('/') + ' statute or agency instead, and check the sentence states ' + states.join('/') + ' law.');
			}
		}
	}
	for (const [k, where] of wording) add('CNT-10', 'warn', where[0], '"' + k + '" used ' + where.length + '× (' + where.slice(0, 4).join(', ') + (where.length > 4 ? ' +' + (where.length - 4) : '') + ')', 'Attorney advertising rules: remove unverifiable superlatives and "specialist/expert" wording without certification; never imply guaranteed results. Flag for the firm if unsure.');
}

// ---------- Issues the client already reported (CNT-12) ----------
// <project>/_ai-workflow/client-reported.json: [{ "id": "L-02", "what": "...", "file": "_blogposts/x.md", "text": "exact text the client flagged" }]
function clientReportedChecks(root, add) {
	const f = path.join(root, '_ai-workflow', 'client-reported.json');
	if (!fs.existsSync(f)) return;
	let list = [];
	try {
		list = JSON.parse(fs.readFileSync(f, 'utf8'));
	} catch (e) {
		return add('CNT-12', 'warn', '_ai-workflow/client-reported.json', 'Could not read the file (invalid JSON)', 'Fix the JSON so earlier client findings can be re-checked.');
	}
	for (const item of list) {
		const file = path.join(root, item.file || '');
		if (!item.file || !item.text || !fs.existsSync(file)) continue;
		const text = fs.readFileSync(file, 'utf8');
		const i = text.toLowerCase().indexOf(String(item.text).toLowerCase());
		if (i >= 0) add('CNT-12', 'fail', item.file + ':' + text.slice(0, i).split('\n').length, 'Client already reported this (' + (item.id || '?') + ': ' + (item.what || '') + ') and it is still on the site: "' + String(item.text).slice(0, 90) + '"', 'Fix it as the client asked, or record why it stays (client decision) and remove it from client-reported.json.');
	}
}

module.exports = { runSourceChecks, readConfig };
