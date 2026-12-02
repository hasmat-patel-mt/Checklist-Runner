const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const { loadStandards } = require('./standards');
const { loadExceptions, applyExceptions } = require('./exceptions');
const { runSourceChecks, readConfig } = require('./source-checks');
const { checkPage, normalizeUrl, FILE_EXT, SKIP_CRAWL } = require('./page-checks');
const { runRedesign } = require('./redesign');
const { writeReports } = require('./report');
const { prodBuild } = require('./prod-build');

const os = require('os');
const RUNNER_DIR = path.join(__dirname, '..');
const CONFIG = (() => {
	try {
		return JSON.parse(fs.readFileSync(path.join(RUNNER_DIR, 'checklist.config.json'), 'utf8'));
	} catch (e) {
		return {};
	}
})();
const expand = (p) => (p && p.startsWith('~') ? path.join(os.homedir(), p.slice(1)) : p);
const projectDefault = (() => {
	const p = CONFIG.project || {};
	if (typeof p === 'string') return expand(p);
	return expand(process.platform === 'win32' ? p.windows : p.mac) || '';
})();
const pick = (v) => (typeof v === 'string' ? expand(v) : expand(process.platform === 'win32' ? (v || {}).windows : (v || {}).mac) || '');
const PROJECTS_ROOT = pick(CONFIG.projectsRoot) || (projectDefault ? path.dirname(path.resolve(projectDefault)) : '');

const DEFAULTS = {
	siteName: CONFIG.siteName || '',
	project: projectDefault,
	url: CONFIG.url || 'http://127.0.0.1:4000/',
	full: false,
	external: false,
	w3c: false,
	prodBuild: true,
	maxPages: CONFIG.maxPages || 150,
	redesign: false,
	cob: path.resolve(RUNNER_DIR, expand(CONFIG.cob || '../COB')),
	live: CONFIG.live || '',
	port: CONFIG.port || 4300,
	widths: [2560, 1920, 1690, 1440, 1366, 1280, 1024, 991, 768, 375],
};


const hostKey = (url) => {
	try {
		return new URL(url).host.replace(/[^\w.-]+/g, '_') || 'site';
	} catch (e) {
		return 'site';
	}
};

function projectInfo(project, url) {
	const root = expand(project || '');
	const exists = !!root && fs.existsSync(path.join(root, '_config.yml'));
	const cfg = exists ? readConfig(root) : { url: '', siteName: '', phone: '', legal: false };
	const key = exists ? path.basename(path.resolve(root)) : hostKey(url);
	const cfgLive = /^https:\/\//.test(cfg.url) && !/vercel\.app|netlify\.app|localhost|127\.0\.0\.1/.test(cfg.url) ? cfg.url.replace(/\/?$/, '/') : '';
	return {
		exists,
		project: exists ? path.resolve(root) : '',
		key,
		siteName: cfg.siteName || key,
		phone: cfg.phone,
		legal: !!cfg.legal,
		live: cfgLive,
		cob: path.join(DEFAULTS.cob, key),
		cobFiles: countCob(path.join(DEFAULTS.cob, key)),
	};
}

// Readable COB files in a folder (the COB is required for every project).
function countCob(dir) {
	try {
		return fs.readdirSync(dir).filter((n) => /\.(pdf|docx|txt|md|html?)$/i.test(n) && !n.startsWith('~$') && !/^readme/i.test(n)).length;
	} catch (e) {
		return 0;
	}
}

function listProjects() {
	if (!PROJECTS_ROOT) return [];
	try {
		return fs
			.readdirSync(PROJECTS_ROOT)
			.map((d) => path.join(PROJECTS_ROOT, d))
			.filter((d) => fs.existsSync(path.join(d, '_config.yml')));
	} catch (e) {
		return [];
	}
}

const titleOf = (html) => ((html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i) || ['', ''])[1].replace(/\s+/g, ' ').trim();

async function detectProject(url) {
	let u;
	try {
		u = new URL(url);
	} catch (e) {
		return '';
	}
	let html = '';
	try {
		const ctrl = new AbortController();
		const t = setTimeout(() => ctrl.abort(), 10000);
		html = await (await fetch(u, { signal: ctrl.signal, headers: { 'user-agent': 'Mozilla/5.0 (checklist-runner)' } })).text();
		clearTimeout(t);
	} catch (e) {}
	const pageTitle = titleOf(html);
	const pageDigits = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/\D+/g, '');
	const lower = html.toLowerCase();
	let best = { score: 0, dir: '', mtime: 0 };
	const squash = (h) => h.replace(/<script[^>]*livereload[\s\S]*?<\/script>/gi, '').replace(/\s+/g, '');
	let tie = false;
	for (const dir of listProjects()) {
		const cfg = readConfig(dir);
		let score = 0;
		let mtime = 0;
		try {
			if (cfg.url && new URL(cfg.url).host.replace(/^www\./, '') === u.host.replace(/^www\./, '')) score += 6;
		} catch (e) {}
		if (html) {
			const built = path.join(dir, '_site', decodeURIComponent(u.pathname), /\.html?$/i.test(u.pathname) ? '' : 'index.html');
			if (pageTitle && fs.existsSync(built)) {
				const disk = fs.readFileSync(built, 'utf8');
				if (titleOf(disk) === pageTitle) score += 4;
				if (squash(disk) === squash(html)) score += 10;
				mtime = fs.statSync(built).mtimeMs;
			}
			const ph = (cfg.phone || '').replace(/\D/g, '');
			if (ph.length >= 7 && pageDigits.includes(ph)) score += 3;
			if (cfg.company && lower.includes(cfg.company.toLowerCase())) score += 3;
			const firstTitle = (cfg.title || '').split('|')[0].trim().toLowerCase();
			if (firstTitle.length > 5 && lower.includes(firstTitle)) score += 2;
		}
		if (score > best.score || (score === best.score && score > 0 && mtime > best.mtime)) {
			best = { score, dir, mtime };
			tie = false;
		} else if (score === best.score && score > 0 && mtime === best.mtime) tie = true;
	}
	return best.score >= 4 && (!tie || best.score >= 14) ? best.dir : '';
}

function findBrowser() {
	const candidates = [
		'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
		'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
		'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
		'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
		'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
		'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
		'/usr/bin/google-chrome',
		'/usr/bin/chromium',
		'/usr/bin/chromium-browser',
	];
	return candidates.find((c) => fs.existsSync(c));
}

async function linkStatus(url, external) {
	const attempt = async (method) => {
		const ctrl = new AbortController();
		const t = setTimeout(() => ctrl.abort(), external ? 15000 : 10000);
		try {
			const r = await fetch(url, { method, redirect: 'follow', signal: ctrl.signal, headers: { 'user-agent': 'Mozilla/5.0 (checklist-runner)' } });
			return r.status;
		} finally {
			clearTimeout(t);
		}
	};
	try {
		let s = await attempt('HEAD');
		if (s === 405 || s === 403 || s === 501) s = await attempt('GET');
		return s;
	} catch (e) {
		return 0;
	}
}

async function w3cValidate(url) {
	const html = await (await fetch(url)).text();
	const r = await fetch('https://validator.w3.org/nu/?out=json', {
		method: 'POST',
		headers: { 'content-type': 'text/html; charset=utf-8', 'user-agent': 'checklist-runner' },
		body: html,
	});
	if (!r.ok) throw new Error('W3C validator replied ' + r.status);
	const j = await r.json();
	return (j.messages || []).filter((m) => m.type === 'error');
}

// Every page in the sitemap (sitemap index files are followed). Used by "Every sitemap page".
async function sitemapUrls(startUrl) {
	const origin = new URL(startUrl).origin;
	const out = [];
	const seen = new Set();
	const queue = [origin + '/sitemap.xml'];
	while (queue.length && seen.size < 50) {
		const sm = queue.shift();
		if (seen.has(sm)) continue;
		seen.add(sm);
		let xml = '';
		try {
			const r = await fetch(sm, { headers: { 'user-agent': 'Mozilla/5.0 (checklist-runner)' } });
			xml = r.ok ? await r.text() : '';
		} catch (e) {}
		const locs = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\s\]]+)\s*(?:\]\]>)?\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
		if (/<sitemapindex/i.test(xml)) locs.forEach((l) => queue.push(new URL(l, origin).href));
		else
			for (const l of locs) {
				const u = normalizeUrl(origin + new URL(l, origin).pathname);
				if (!u || out.includes(u)) continue;
				const p = new URL(u).pathname;
				if (FILE_EXT.test(p) || SKIP_CRAWL.test(p)) continue;
				out.push(u);
			}
	}
	const home = normalizeUrl(origin + '/');
	if (home && !out.includes(home)) out.unshift(home);
	return out;
}

// Link status for every collected link (shared by normal runs and the final step of sitemap runs).
async function checkLinks(linkRefs, checked, external, add) {
	const entries = [...linkRefs.entries()].filter(([href, refs]) => external || !refs[0].external);
	for (let i = 0; i < entries.length; i += 8) {
		await Promise.all(
			entries.slice(i, i + 8).map(async ([href, refs]) => {
				if (checked.has(href)) return;
				const status = await linkStatus(href, refs[0].external);
				if (status >= 400 || status === 0) {
					const ext = refs[0].external;
					const pagesUsing = [...new Set(refs.map((r) => r.page))];
					const total = Math.max(pagesUsing.length, refs.total || 0);
					add(
						refs.some((r) => /btn|button/i.test(r.sel)) ? 'NAV-04' : 'HTML-08',
						ext && (status === 0 || status === 403 || status === 429) ? 'warn' : 'fail',
						pagesUsing[0] + (total > 1 ? ' (+' + (total - 1) + ' more pages)' : ''),
						(status ? status : 'No response') + ' → ' + href + ' (link text "' + refs[0].text + '", ' + refs[0].sel + ')',
						ext ? 'Update or remove the external link.' : 'Fix the link or add a 301 redirect in vercel.json.',
					);
				}
			}),
		);
	}
}

async function run(input, log = console.log) {
	const opts = Object.assign({}, DEFAULTS, input);
	// Sitemap runs: "batch" checks a given list of pages and returns raw results (no report);
	// "merged" is the final step that gets every batch's results and writes the report.
	const BATCH = !!opts.batch;
	const MERGED = opts.merged || null;
	opts.project = expand(opts.project || '');
	if (!opts.project && !require('./browser').HOSTED && !BATCH) {
		opts.project = await detectProject(opts.url);
		log(opts.project ? 'Project detected from the link: ' + opts.project : 'No local project matches this link. Page checks only; code checks are skipped.');
	}
	const info = projectInfo(opts.project, opts.url);
	const hasProject = info.exists;
	if (!input.cob) opts.cob = info.cob;
	// The COB is required: command-line runs check it whenever the project's COB folder has one.
	if (opts.cobCheck === undefined) opts.cobCheck = countCob(opts.cob) > 0;
	if (!opts.cobCheck && !BATCH) log('No COB found (' + opts.cob + '). Phone, email and address are NOT checked; add the COB, it is required.');
	if (!input.live) opts.live = info.live;
	const siteName = input.siteName || info.siteName;
	opts.widths = opts.widths || DEFAULTS.widths;
	const started = new Date();
	const standards = loadStandards();
	const issues = [];
	const add = (id, severity, where, detail, fix) => issues.push({ id, severity, where, detail, fix });

	const cfg = hasProject && !BATCH ? runSourceChecks(opts.project, add, log) : hasProject ? { phone: info.phone, legal: info.legal } : { phone: '', legal: false };
	if (!hasProject && input.project && !BATCH) log('Project folder not found or not a Jekyll project. Code checks are skipped.');
	opts.prodBuild = !!opts.prodBuild && hasProject && !BATCH;

	if (opts.prodBuild) await prodBuild(opts.project, add, log);

	const start = new URL(opts.url);
	const origin = start.origin;
	const { launchBrowser, SERVERLESS } = require('./browser');
	const browser = await launchBrowser();
	log('Browser: ' + (SERVERLESS ? 'serverless Chrome' : findBrowser()));
	const context = await browser.newContext({ ignoreHTTPSErrors: true });

	const pageOpts = { origin, phone: cfg.phone, legal: cfg.legal, widths: opts.widths };
	const queue = [normalizeUrl(start.toString())];
	const seen = new Set(queue);
	const pages = [];
	const linkRefs = new Map();

	if (opts.full && !BATCH && !MERGED) {
		try {
			const sm = await (await fetch(origin + '/sitemap.xml')).text();
			for (const m of sm.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
				const u = normalizeUrl(origin + new URL(m[1], origin).pathname);
				if (u && !seen.has(u) && !SKIP_CRAWL.test(new URL(u).pathname)) {
					seen.add(u);
					queue.push(u);
				}
			}
		} catch (e) {}
	}

	const collect = (res, url) => {
		pages.push(res);
		for (const l of res.links) {
			if (!l.href) continue;
			if (!linkRefs.has(l.href)) linkRefs.set(l.href, []);
			linkRefs.get(l.href).push({ page: url, text: l.text, sel: l.sel, external: !!l.external });
		}
	};
	if (BATCH) {
		// A given list of pages, a few at a time; no crawling.
		const list = (opts.urls || []).slice();
		const n = Math.max(1, Math.min(6, opts.concurrency || 2));
		const failed = [];
		await Promise.all(
			Array.from({ length: n }, async () => {
				while (list.length) {
					const url = list.shift();
					log('Checking ' + url);
					const res = await checkPage(context, url, pageOpts, add, log);
					if (res) collect(res, url);
					else failed.push(url);
				}
			}),
		);
		await browser.close();
		const keepText = (p) => {
			const path0 = new URL(p.url).pathname;
			return path0 === '/' || /contact|location|office/i.test(path0);
		};
		const links = [...linkRefs.entries()].map(([href, refs]) => [href, refs.slice(0, 5), refs.length]);
		return { pages: pages.map((p) => p.url), failed, issues, links, texts: pages.filter(keepText).map((p) => ({ url: p.url, mainText: p.mainText, footerText: p.footerText })) };
	}
	if (MERGED) {
		// Final step of a sitemap run: every batch's results come in; no pages are loaded again.
		for (const i of MERGED.issues || []) issues.push(i);
		const texts = new Map((MERGED.texts || []).map((t) => [t.url, t]));
		for (const u of MERGED.pages || []) pages.push(Object.assign({ url: u, mainText: '', footerText: '', links: [] }, texts.get(u) || {}));
		for (const [href, refs, total] of MERGED.links || []) {
			const list = refs.slice();
			list.total = total;
			linkRefs.set(href, list);
		}
	}

	while (!MERGED && queue.length && pages.length < (opts.full ? opts.maxPages : 1)) {
		const url = queue.shift();
		log('Checking page ' + (pages.length + 1) + ': ' + url);
		const res = await checkPage(context, url, pageOpts, add, log);
		if (!res) continue;
		pages.push(res);
		for (const l of res.links) {
			if (!l.href) continue;
			if (!linkRefs.has(l.href)) linkRefs.set(l.href, []);
			linkRefs.get(l.href).push({ page: url, text: l.text, sel: l.sel, external: !!l.external });
			if (opts.full && !l.external) {
				const u = new URL(l.href);
				if (!seen.has(l.href) && !FILE_EXT.test(u.pathname) && !SKIP_CRAWL.test(u.pathname) && !/\/blog\/(20\d\d|category)\//.test(u.pathname)) {
					seen.add(l.href);
					queue.push(l.href);
				}
			}
		}
	}

	log('Checking ' + linkRefs.size + ' unique link(s)' + (opts.external ? ' (including external)' : ''));
	const checked = new Set(pages.map((p) => p.url).concat(MERGED ? MERGED.failed || [] : []));
	await checkLinks(linkRefs, checked, opts.external, add);

	log('Checking sitemap.xml');
	try {
		const r = await fetch(origin + '/sitemap.xml');
		const xml = r.ok ? await r.text() : '';
		if (!/<urlset[\s\S]*<\/urlset>\s*$/.test(xml.trim())) add('SEO-06', 'fail', origin + '/sitemap.xml', 'sitemap.xml is missing or not valid XML', 'Fix the sitemap template.');
		const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
		const sitemapPaths = new Set(locs.map((l) => new URL(l, origin).pathname.replace(/\/$/, '')));
		for (const l of locs) {
			const local = origin + new URL(l, origin).pathname;
			if (checked.has(normalizeUrl(local))) continue; // already loaded as a page
			const s = await linkStatus(local, false);
			if (s >= 400 || s === 0) add('SEO-06', 'fail', l, 'Sitemap URL returns ' + (s || 'no response'), 'Remove it from the sitemap (sitemap: false) or fix the page.');
		}
		if (opts.full) {
			for (const p of pages) {
				const pp = new URL(p.url).pathname.replace(/\/$/, '');
				if (!sitemapPaths.has(pp) && !/\/(thank-you|404|search)$/.test(pp) && !/\/blog\/(20\d\d|category)/.test(pp)) {
					add('SEO-06', 'warn', p.url, 'Page is not listed in sitemap.xml', 'Add sitemap: true to its front matter if it should be listed.');
				}
			}
		}
	} catch (e) {
		add('SEO-06', 'fail', origin + '/sitemap.xml', 'Could not load sitemap.xml', 'Check the sitemap template.');
	}

	if (opts.w3c) {
		// PC: every checked page. Online: first 10, to stay inside the request time limit.
		// validator.w3.org is a free shared service, so pages are sent one at a time with a pause.
		const list = require('./browser').HOSTED ? pages.slice(0, 10) : pages;
		let noReply = 0;
		for (let i = 0; i < list.length; i++) {
			const p = list[i];
			log('W3C validating ' + (i + 1) + '/' + list.length + ' ' + p.url);
			try {
				const errs = await w3cValidate(p.url);
				noReply = 0;
				for (const e of errs.slice(0, 15)) add('HTML-11', 'fail', p.url + (e.lastLine ? ' (line ' + e.lastLine + ')' : ''), e.message.slice(0, 160), 'Fix the markup.');
			} catch (e) {
				add('HTML-11', 'warn', p.url, 'W3C validator did not respond', 'Validate manually at validator.w3.org.');
				// Three failures in a row means it is refusing us: stop asking.
				if (++noReply === 3) {
					const left = list.length - i - 1;
					if (left) add('HTML-11', 'warn', list[i + 1].url, 'W3C validator stopped responding: ' + left + ' more page(s) were not validated', 'Run again later.');
					break;
				}
			}
			if (i < list.length - 1) await new Promise((done) => setTimeout(done, 1000));
		}
	}

	let redesign = null;
	if (opts.redesign || opts.cobCheck) {
		log(opts.redesign ? 'Redesign mode: comparing with the COB and the live site' : 'COB: checking phone, email and address against the client brief');
		redesign = await runRedesign({
			cobOnly: !opts.redesign,
			root: opts.project,
			cobFolder: opts.cob,
			liveUrl: opts.redesign ? opts.live : '',
			devOrigin: origin,
			phone: cfg.phone,
			pages,
			context,
			add,
			log,
		});
	}

	await browser.close();

	// Approved project exceptions turn matching failures into items to check.
	if (!BATCH && hasProject) {
		const ex = loadExceptions(opts.project);
		if (ex.error) log(ex.error);
		const n = applyExceptions(issues, ex.list);
		if (n) log('Project exceptions: ' + n + ' failure(s) changed to Check');
	}

	const result = {
		siteName,
		projectKey: info.key,
		legal: info.legal,
		hasProject,
		started: started.toISOString(),
		finished: new Date().toISOString(),
		options: { url: opts.url, full: opts.full, project: opts.project, external: opts.external, w3c: opts.w3c, prodBuild: !!opts.prodBuild, redesign: opts.redesign, cob: opts.redesign || opts.cobCheck ? opts.cob : null, live: opts.redesign ? opts.live : null, cobChecked: !!(redesign && redesign.cobFiles && redesign.cobFiles.length) },
		pages: pages.map((p) => p.url),
		issues,
		standards,
		redesign,
	};
	if (MERGED) {
		result.options.sitemap = true;
		result.pageStats = MERGED.pageStats || null;
		result.failedPages = MERGED.failed || [];
		if (MERGED.started) result.started = MERGED.started;
	}
	if (redesign && redesign.live) result.options.live = redesign.live;
	const out = writeReports(result);
	log('Done. Report: ' + out.html);
	return Object.assign(result, { files: out, project: hasProject ? info.project : "" });
}

module.exports = { run, sitemapUrls, DEFAULTS, projectInfo, listProjects, detectProject, findBrowser };
