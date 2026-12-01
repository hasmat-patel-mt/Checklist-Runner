const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const { loadStandards } = require('./standards');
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
	const j = await r.json();
	return (j.messages || []).filter((m) => m.type === 'error');
}

async function run(input, log = console.log) {
	const opts = Object.assign({}, DEFAULTS, input);
	opts.project = expand(opts.project || '');
	if (!opts.project && !require('./browser').HOSTED) {
		opts.project = await detectProject(opts.url);
		log(opts.project ? 'Project detected from the link: ' + opts.project : 'No local project matches this link. Page checks only; code checks are skipped.');
	}
	const info = projectInfo(opts.project, opts.url);
	const hasProject = info.exists;
	if (!input.cob) opts.cob = info.cob;
	// The COB is required: command-line runs check it whenever the project's COB folder has one.
	if (opts.cobCheck === undefined) opts.cobCheck = countCob(opts.cob) > 0;
	if (!opts.cobCheck) log('No COB found (' + opts.cob + '). Phone, email and address are NOT checked; add the COB, it is required.');
	if (!input.live) opts.live = info.live;
	const siteName = input.siteName || info.siteName;
	opts.widths = opts.widths || DEFAULTS.widths;
	const started = new Date();
	const standards = loadStandards();
	const issues = [];
	const add = (id, severity, where, detail, fix) => issues.push({ id, severity, where, detail, fix });

	const cfg = hasProject ? runSourceChecks(opts.project, add, log) : { phone: '', legal: false };
	if (!hasProject && input.project) log('Project folder not found or not a Jekyll project. Code checks are skipped.');
	opts.prodBuild = !!opts.prodBuild && hasProject;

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

	if (opts.full) {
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

	while (queue.length && pages.length < (opts.full ? opts.maxPages : 1)) {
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
	const checked = new Set(pages.map((p) => p.url));
	const entries = [...linkRefs.entries()].filter(([href, refs]) => opts.external || !refs[0].external);
	for (let i = 0; i < entries.length; i += 8) {
		await Promise.all(
			entries.slice(i, i + 8).map(async ([href, refs]) => {
				if (checked.has(href)) return;
				const status = await linkStatus(href, refs[0].external);
				if (status >= 400 || status === 0) {
					const ext = refs[0].external;
					const pagesUsing = [...new Set(refs.map((r) => r.page))];
					add(
						refs.some((r) => /btn|button/i.test(r.sel)) ? 'NAV-04' : 'HTML-08',
						ext && (status === 0 || status === 403 || status === 429) ? 'warn' : 'fail',
						pagesUsing[0] + (pagesUsing.length > 1 ? ' (+' + (pagesUsing.length - 1) + ' more pages)' : ''),
						(status ? status : 'No response') + ' → ' + href + ' (link text "' + refs[0].text + '", ' + refs[0].sel + ')',
						ext ? 'Update or remove the external link.' : 'Fix the link or add a 301 redirect in vercel.json.',
					);
				}
			}),
		);
	}

	log('Checking sitemap.xml');
	try {
		const r = await fetch(origin + '/sitemap.xml');
		const xml = r.ok ? await r.text() : '';
		if (!/<urlset[\s\S]*<\/urlset>\s*$/.test(xml.trim())) add('SEO-06', 'fail', origin + '/sitemap.xml', 'sitemap.xml is missing or not valid XML', 'Fix the sitemap template.');
		const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
		const sitemapPaths = new Set(locs.map((l) => new URL(l, origin).pathname.replace(/\/$/, '')));
		for (const l of locs) {
			const local = origin + new URL(l, origin).pathname;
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
		for (const p of pages.slice(0, 10)) {
			log('W3C validating ' + p.url);
			try {
				const errs = await w3cValidate(p.url);
				for (const e of errs.slice(0, 15)) add('HTML-11', 'fail', p.url + (e.lastLine ? ' (line ' + e.lastLine + ')' : ''), e.message.slice(0, 160), 'Fix the markup.');
			} catch (e) {
				add('HTML-11', 'warn', p.url, 'W3C validator did not respond', 'Validate manually at validator.w3.org.');
			}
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
	if (redesign && redesign.live) result.options.live = redesign.live;
	const out = writeReports(result);
	log('Done. Report: ' + out.html);
	return Object.assign(result, { files: out, project: hasProject ? info.project : "" });
}

module.exports = { run, DEFAULTS, projectInfo, listProjects, detectProject, findBrowser };
