#!/usr/bin/env node
require('./lib/env');
// One command for the whole checklist:
//   reachability check → checklist runner (+ production build) → live comparison (redesigns)
//   → PageSpeed → checklist status table → Site QA PDF → summary + draft client message.
// Everything lands in <project>/_ai-workflow/qa/<date>/ and qa/latest/.
const fs = require('fs');
const path = require('path');
const { run } = require('./lib/runner');
const { runCompare } = require('./lib/live-compare');
const { runPageSpeedForRun } = require('./lib/pagespeed');
const { buildStatus } = require('./lib/checklist-status');
const { siteQaPdf } = require('./lib/pdf-report');
const { plain, CLIENT_INPUT } = require('./lib/plain');
const { loadStandards } = require('./lib/standards');

const MASTER = path.join(__dirname, '..', 'ai-workflow');
const HELP = `Usage: node qa.js [--project <Jekyll folder>] [options]

  --project <path>       Jekyll project (default: current folder if it has _config.yml)
  --page </path/>        Page to check (default: /)
  --full                 Full site instead of one page
  --on <local|vercel|live>  Which site to check (default: vercel if the brief has a Vercel
                         link, otherwise local). Links come from _ai-workflow/project-brief.md
  --no-pagespeed         Skip PageSpeed
  --no-live              Skip the live-site comparison
  --no-prod-build        Skip the production build test
  --pagespeed-engine <auto|local|psi>
  --sync                 First copy the latest workflow files from the master folder into the project
  --sync-only            Only sync the workflow files, then stop

Examples:
  node qa.js --project C:/Jekyll/robert-muir                      # homepage on Vercel, everything
  node qa.js --project C:/Jekyll/robert-muir --page /about/ --on local
  node qa.js --project C:/Jekyll/robert-muir --full               # full site (slow)
  node qa.js --project C:/Jekyll/new-site --sync-only             # set up / refresh a project`;

const args = process.argv.slice(2);
if (args.includes('--help')) {
	console.log(HELP);
	process.exit(0);
}
const get = (k) => {
	const i = args.indexOf(k);
	return i >= 0 ? args[i + 1] : undefined;
};
const has = (k) => args.includes(k);
const log = (m) => console.log(m);

// ---------- project brief ----------
function readBrief(project) {
	const f = path.join(project, '_ai-workflow', 'project-brief.md');
	const t = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
	const line = (label) => {
		const m = t.match(new RegExp('^-\\s*' + label + '[^:\\n]*:\\s*(.*)$', 'im'));
		return m ? m[1].trim() : '';
	};
	const url = (v) => ((v || '').match(/https?:\/\/[^\s)`]+/) || [''])[0];
	const local = url(line('Dev URL \\(local\\)')) || 'http://127.0.0.1:4000/';
	const vercel = url(line('Dev URL \\(Vercel\\)'));
	const live = url(line('Live / old site URL'));
	return {
		exists: !!t,
		name: line('Project name') || path.basename(project),
		client: (line('Client contact') || '').replace(/\?/g, '').trim(),
		local,
		vercel,
		live,
		redesign: /redesign/i.test(line('Project type')),
		file: f,
	};
}

// ---------- sync master workflow files into a project ----------
function sync(project) {
	const dir = path.join(project, '_ai-workflow');
	fs.mkdirSync(dir, { recursive: true });
	const files = ['agent.md', 'standard.md', 'skill.md', 'checklist.md', 'id-map.md', 'project-brief.template.md', 'legal-findings.template.json'];
	for (const f of files) {
		const src = path.join(MASTER, f);
		if (!fs.existsSync(src)) continue;
		let t = fs.readFileSync(src, 'utf8');
		if (f.endsWith('.md')) t = t.split('`../PROJECT-STANDARDS.md`').join('`C:/AI Learning/checklist/PROJECT-STANDARDS.md`');
		fs.writeFileSync(path.join(dir, f), t);
	}
	const brief = path.join(dir, 'project-brief.md');
	if (!fs.existsSync(brief)) fs.copyFileSync(path.join(MASTER, 'project-brief.template.md'), brief);
	const reported = path.join(dir, 'client-reported.json');
	if (!fs.existsSync(reported)) fs.writeFileSync(reported, '[]\n');
	const claude = path.join(project, '.claude', 'CLAUDE.md');
	if (!fs.existsSync(claude)) {
		fs.mkdirSync(path.dirname(claude), { recursive: true });
		fs.writeFileSync(
			claude,
			'# AI workflow\n\nBefore any task, read in this order:\n\n1. `_ai-workflow/agent.md` (role, fix-or-ask rules, report format)\n2. `_ai-workflow/project-brief.md` (project facts, links, client contact)\n3. `_ai-workflow/standard.md` (standards)\n4. `_ai-workflow/skill.md` (procedures)\n5. `_ai-workflow/checklist.md` (verification points)\n\nRun the whole checklist with:\n`node "C:/AI Learning/checklist/checklist-runner/qa.js" --project .`\n\nRules: content follows the approved design and the live site word for word; if text conflicts, ask the client (never change wording yourself). Edit source, never `_site/`. Never mark a check passed if it did not run.\n',
		);
	}
	log('Synced workflow files into ' + dir);
}

async function reachable(url) {
	try {
		const r = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: 'follow' });
		return r.status < 500 ? r.status : 0;
	} catch (e) {
		return 0;
	}
}

// ---------- client message draft (questions only, no internal detail) ----------
function clientMessage(ctx) {
	const { brief, res, status, ps, lc, pdfName } = ctx;
	const rules = loadStandards().rules;
	const to = brief.client || '[client name]';
	const by = new Map();
	for (const i of res.issues || []) {
		if (!by.has(i.id)) by.set(i.id, []);
		by.get(i.id).push(i);
	}
	const fixCount = [...by].filter(([id, l]) => !CLIENT_INPUT.has(id) && l.some((i) => i.severity === 'fail')).length;
	// Client-facing wording: no file paths, one line per topic.
	const clean = (s) => String(s || '').replace(/\s*\((?:[^()]*\.(?:md|html|scss|yml)[^()]*)\)/g, '').replace(/\s+/g, ' ').trim();
	const questions = [];
	for (const [id, list] of by) {
		if (id === 'CNT-12') {
			const items = list.map((i) => (String(i.detail).match(/\(([A-Z]-\d+[a-z]?): (.*?)\) and it is still/) || [])[2]).filter(Boolean);
			questions.push(list.length + ' item' + (list.length > 1 ? 's' : '') + ' from your earlier reports ' + (list.length > 1 ? 'are' : 'is') + ' still open on the site (for example: ' + items.slice(0, 3).join('; ') + '). We have kept the approved wording and listed the proposed corrections for your approval.');
		} else if (id === 'CNT-09') {
			for (const i of list) questions.push(clean(i.detail).replace(/ differs between pages: /, ' differs between pages (') + '). Which is correct? We will use one figure everywhere.');
		} else if (id === 'HTML-05') {
			const cut = list.filter((i) => /cut off/i.test(i.detail));
			const ph = list.filter((i) => !/cut off/i.test(i.detail));
			if (cut.length) questions.push('Some text is cut off with "[...]" (for example a homepage testimonial). Should we show the full text from your approved source?');
			if (ph.length) questions.push('Placeholder text was found (' + clean(ph[0].detail).slice(0, 120) + '). Please send the correct text.');
		} else if (id === 'CNT-08' && list.some((i) => /email/i.test(i.detail))) {
			const emails = [...new Set(list.map((i) => (String(i.detail).match(/[\w.+-]+@[\w-]+\.[\w.]+/) || [])[0]).filter(Boolean))];
			questions.push('Please confirm which email address(es) should receive the website form leads' + (emails.length ? ' (the COB lists ' + emails.join(' and ') + ')' : '') + '.');
		} else if (CLIENT_INPUT.has(id)) {
			const p = plain(id, rules[id] || { rule: id });
			questions.push(p.title + ': ' + clean(list[0].detail).slice(0, 200) + (list.length > 1 ? ' (+' + (list.length - 1) + ' more in the report)' : ''));
		}
	}
	if (Array.isArray(lc)) {
		for (const r of lc) {
			if (!r.cmp) continue;
			const p = new URL(r.dev).pathname;
			const miss = r.cmp.rows.filter((x) => x.status === 'missing').length;
			if (miss) questions.push('Content on ' + p + ': ' + miss + ' section(s) from the current live page are not on the new page (' + r.cmp.coverage + '% match). Should we add them, or were they left out on purpose?');
			if (r.cmp.h1.live && r.cmp.h1.live.toLowerCase().trim() !== r.cmp.h1.dev.toLowerCase().trim()) questions.push('Main heading on ' + p + ' changes from "' + r.cmp.h1.live + '" to "' + r.cmp.h1.dev + '". OK for SEO?');
		}
	}
	const psLine = (() => {
		if (!ps || !ps.rows) return '';
		const pub = ps.rows.filter((r) => !r.local);
		const m = pub.map((r) => r.mobile && r.mobile.summary && r.mobile.summary.scores.performance).filter((x) => x != null);
		const d = pub.map((r) => r.desktop && r.desktop.summary && r.desktop.summary.scores.performance).filter((x) => x != null);
		if (!m.length && !d.length) return '';
		const avg = (a) => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
		return '• Page speed (Google Lighthouse): mobile ' + (m.length ? avg(m) : '–') + ', desktop ' + (d.length ? avg(d) : '–') + ' (' + pub.length + ' page' + (pub.length > 1 ? 's' : '') + ')';
	})();
	const L = [];
	L.push('Hi ' + to + ',');
	L.push('');
	L.push('We ran our pre-delivery QA on ' + brief.name + ' (' + (res.options.full ? 'full site, ' + (res.pages || []).length + ' pages' : res.options.url) + ').');
	L.push('');
	L.push('What we checked');
	L.push('• ' + (status ? status.rows.length : '') + ' checklist points: content, COB details, links, forms, SEO, accessibility (WCAG AA) and 10 screen widths');
	if (Array.isArray(lc) && lc.some((r) => r.cmp)) L.push('• Content compared with the current live site, section by section');
	if (psLine) L.push(psLine);
	L.push('');
	L.push('Status: ' + (status ? status.verdict.toLowerCase() : '') + '. ' + (fixCount ? 'We are fixing ' + fixCount + ' item' + (fixCount > 1 ? 's' : '') + ' on our side before handover.' : 'Nothing left to fix on our side.'));
	L.push('');
	if (questions.length) {
		L.push('Questions for you');
		questions.slice(0, 15).forEach((q, n) => L.push(n + 1 + '. ' + q));
		if (questions.length > 15) L.push('…and ' + (questions.length - 15) + ' more in the attached report.');
		L.push('');
	}
	L.push('The full report is attached (' + pdfName + ').');
	L.push('');
	L.push('Thanks!');
	return L.join('\n');
}

(async () => {
	let project = get('--project') || (fs.existsSync(path.join(process.cwd(), '_config.yml')) ? process.cwd() : '');
	if (!project) {
		console.log('Give --project <Jekyll folder>.\n\n' + HELP);
		process.exit(1);
	}
	project = path.resolve(project);
	if (has('--sync') || has('--sync-only')) sync(project);
	if (has('--sync-only')) return;

	const brief = readBrief(project);
	if (!brief.exists) {
		console.log('No _ai-workflow/project-brief.md in ' + project + '. Run with --sync first, then fill in the brief.');
		process.exit(1);
	}
	const on = get('--on') || (brief.vercel ? 'vercel' : 'local');
	const base = { local: brief.local, vercel: brief.vercel, live: brief.live }[on];
	if (!base) {
		console.log('No ' + on + ' link in the project brief (' + brief.file + ').');
		process.exit(1);
	}
	const url = new URL(get('--page') || '/', base.replace(/\/?$/, '/')).href;
	log('QA: ' + brief.name + ' → ' + url + (has('--full') ? ' (full site)' : ''));
	const code = await reachable(url);
	if (!code || code >= 400) {
		console.log('\nThe site is not reachable (' + (code || 'no response') + '): ' + url);
		console.log(on === 'local' ? 'Start Jekyll in the project first: bundle exec jekyll serve' : 'Check that the latest deploy finished and the link in the project brief is right.');
		process.exit(1);
	}

	const doLive = brief.redesign && brief.live && !has('--no-live');
	const opts = { url, full: has('--full'), project, prodBuild: !has('--no-prod-build'), redesign: doLive, live: doLive ? brief.live : undefined };
	const r = await run(opts, log);
	const dir = r.files.dir;

	let lc = null;
	if (doLive) {
		log('\nLive content comparison');
		try {
			const cmp = { source: 'auto', devBase: new URL(url).origin + '/', out: dir, log, saved: path.join(project, '_ai-workflow', 'live-pages') };
			if (opts.full) cmp.map = brief.file;
			else {
				cmp.live = new URL(new URL(url).pathname, brief.live.replace(/\/?$/, '/')).href;
				cmp.dev = url;
			}
			lc = (await runCompare(cmp)).results;
		} catch (e) {
			log('Live comparison failed: ' + e.message);
		}
	}

	let ps = null;
	if (!has('--no-pagespeed')) {
		log('\nPageSpeed');
		try {
			await runPageSpeedForRun(r, { url, full: opts.full, psEngine: get('--pagespeed-engine') }, log);
			ps = JSON.parse(fs.readFileSync(path.join(dir, 'pagespeed.json'), 'utf8'));
		} catch (e) {
			log('PageSpeed failed: ' + e.message);
		}
	}

	const status = buildStatus({ dir, project });
	let pdf = '';
	try {
		pdf = await siteQaPdf(dir);
	} catch (e) {
		log('PDF failed: ' + e.message);
	}
	try {
		require('./lib/results-page').writeResultsPage(dir);
	} catch (e) {
		log('Results page failed: ' + e.message);
	}

	// Collect everything in the project
	const stamp = path.basename(dir);
	const out = path.join(project, '_ai-workflow', 'qa', stamp);
	const latest = path.join(project, '_ai-workflow', 'qa', 'latest');
	fs.mkdirSync(out, { recursive: true });
	const keep = ['results.html', 'report.html', 'report.md', 'fix-prompt.md', 'checklist-status.html', 'checklist-status.md', 'site-qa-report.pdf', 'pagespeed.html', 'pagespeed.md', 'live-compare.html', 'live-compare.md'];
	for (const f of keep) if (fs.existsSync(path.join(dir, f))) fs.copyFileSync(path.join(dir, f), path.join(out, f));
	const res = JSON.parse(fs.readFileSync(path.join(dir, 'results.json'), 'utf8'));
	const pdfName = brief.name.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') + '-site-qa-' + stamp.slice(0, 10) + '.pdf';
	if (pdf) fs.copyFileSync(pdf, path.join(out, pdfName));
	fs.writeFileSync(path.join(out, 'client-message.md'), clientMessage({ brief, res, status, ps, lc, pdfName }));

	const counts = Object.entries(status.count).filter(([, v]) => v).map(([k, v]) => k + ' ' + v).join(' · ');
	const summary = [
		'# QA run: ' + brief.name,
		'',
		'- Checked: ' + url + (opts.full ? ' (full site, ' + res.pages.length + ' pages)' : ''),
		'- Run: ' + stamp,
		'- **Verdict: ' + status.verdict + '** · ' + counts,
		'',
		'## Files',
		'- Internal: `report.html` (all findings), `checklist-status.md` (copy into qa-report.md and finish the TO DO / CHECK / NOT VERIFIED rows), `fix-prompt.md` (paste into Claude Code)',
		'- For the client (after review): `' + pdfName + '`, `client-message.md`',
		'',
		'## Next step',
		status.verdict === 'NEEDS FIXES' ? 'Fix the FAIL rows (fix-prompt.md), then run qa.js again.' : status.verdict === 'IN PROGRESS' ? 'Finish the CHECK / NOT VERIFIED / TO DO rows (AI agent or QA), then run qa.js again before handover.' : 'Review the PDF and client message, then send.',
	].join('\n');
	fs.writeFileSync(path.join(out, 'qa-summary.md'), summary);
	fs.rmSync(latest, { recursive: true, force: true });
	fs.cpSync(out, latest, { recursive: true });

	log('\n================ QA RESULT ================');
	log('Verdict:  ' + status.verdict + '  (' + counts + ')');
	log('Folder:   ' + out);
	log('Client:   ' + (pdf ? pdfName + ' + ' : '') + 'client-message.md' + (brief.client ? ' (to ' + brief.client + ')' : ''));
	log('Latest:   ' + latest);
})().catch((e) => {
	console.error('Error: ' + e.message);
	process.exit(1);
});
