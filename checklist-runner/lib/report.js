const fs = require('fs');
const path = require('path');

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const md = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|');

const { AREAS, plain, CLIENT_INPUT } = require('./plain');
const { renderHtml } = require('./report-html');

function groupIssues(issues) {
	const by = new Map();
	for (const i of issues) {
		if (!by.has(i.id)) by.set(i.id, []);
		by.get(i.id).push(i);
	}
	return by;
}

function dedupe(list) {
	const seen = new Set();
	const exact = list.filter((i) => {
		const k = i.severity + '|' + i.where + '|' + i.detail;
		if (seen.has(k)) return false;
		seen.add(k);
		return true;
	});
	const merged = new Map();
	const out = [];
	for (const i of exact) {
		if (!/^https?:\/\//.test(i.where)) {
			out.push(i);
			continue;
		}
		const k = i.id + '|' + i.severity + '|' + i.detail + '|' + i.fix;
		if (merged.has(k)) {
			merged.get(k).pages.push(i.where);
			continue;
		}
		const copy = Object.assign({}, i, { pages: [i.where] });
		merged.set(k, copy);
		out.push(copy);
	}
	for (const i of out) {
		if (i.pages && i.pages.length > 1) i.where = i.pages[0] + ' (+' + (i.pages.length - 1) + ' more page' + (i.pages.length > 2 ? 's' : '') + ')';
		delete i.pages;
	}
	return out;
}

function buildFixPrompt(result, grouped, rules) {
	const o = result.options;
	const lines = [];
	lines.push('# Fix checklist issues — ' + (result.siteName || 'Website'));
	lines.push('');
	lines.push('Project folder: `' + o.project + '`');
	lines.push('Standards file: `' + result.standards.file + '` — read it first and follow every rule while fixing.');
	lines.push('Checked: ' + (o.full ? 'full site from ' : 'single page ') + o.url + ' on ' + new Date(result.finished).toLocaleString());
	if (o.redesign) lines.push('Redesign mode: live site ' + o.live + ', COB folder `' + o.cob + '`.');
	lines.push('');
	lines.push('## How to fix');
	lines.push('- Edit the project source (the collection folders such as `_pageshtml`, `_pages` and `_misc`, plus `_includes`, `_layouts`, `assets/css`, `_config.yml`, `vercel.json`), never `_site`.');
	lines.push('- For a page URL, find the page file by its permalink, then the include/layout or SCSS partial that outputs the element (the selector is given).');
	lines.push('- CSS rules: no `calc()`, no `vw`/`vmax`/`vmin`, flexbox not grid, no inline comments (only `/*** SECTION ***/` banners), unitless line-height (70/60 = 1.1667), use the colour variables from `_variables.scss`.');
	lines.push('- Content stays in front matter (follow the pattern of the existing pages); long text uses a markdown block and `markdownify`.');
	lines.push('- Do not rewrite the 404, privacy policy, accessibility statement or disclaimer content; only remove forms/buttons there.');
	lines.push('- Do **not** invent content. Items under "Needs client / designer input" go into an "Ask Client" list in your reply.');
	lines.push('- Treat "Review" items as suggestions: fix them if they are clearly wrong, otherwise explain why they stay.');
	lines.push('- When done, list what you changed per rule ID, then re-run the checklist and confirm the failures are gone:');
	lines.push('  `node "' + path.join(__dirname, '..', 'run.js') + '" --url ' + o.url + (o.full ? ' --full' : '') + (o.redesign ? ' --redesign' : '') + '`');
	lines.push('');

	const sections = [
		['Must fix', (i) => i.severity === 'fail' && !CLIENT_INPUT.has(i.id)],
		['Review', (i) => i.severity === 'warn' && !CLIENT_INPUT.has(i.id)],
		['Needs client / designer input', (i) => CLIENT_INPUT.has(i.id)],
	];
	let any = false;
	for (const [title, pick] of sections) {
		const ids = [...grouped.keys()].filter((id) => grouped.get(id).some(pick));
		if (!ids.length) continue;
		any = true;
		lines.push('## ' + title);
		lines.push('');
		for (const id of ids) {
			const items = grouped.get(id).filter(pick);
			const r = rules[id];
			lines.push('### [' + id + '] ' + (r ? r.rule : ''));
			const fixes = [...new Set(items.map((i) => i.fix).filter(Boolean))];
			if (fixes.length === 1) lines.push('Fix: ' + fixes[0]);
			const max = 40;
			for (const i of items.slice(0, max)) lines.push('- `' + i.where + '` — ' + i.detail + (fixes.length > 1 && i.fix ? ' → ' + i.fix : ''));
			if (items.length > max) lines.push('- …and ' + (items.length - max) + ' more of the same kind (see report).');
			lines.push('');
		}
	}
	if (!any) lines.push('No automated issues found. Work through the manual checks in the standards file.');
	return lines.join('\n');
}

const STATUS = {
	fix: { label: 'Must fix', cls: 'fix' },
	client: { label: 'Ask the client', cls: 'client' },
	look: { label: 'Worth a look', cls: 'look' },
};

const plainText = (s) => String(s == null ? '' : s).replace(/`/g, '').replace(/\*\*/g, '');
const pl = (n, one, many) => n + ' ' + (n === 1 ? one : many);

function originOf(u) {
	try {
		return new URL(u).origin;
	} catch (e) {
		return '';
	}
}

function makeShort(result) {
	const dev = originOf(result.options.url);
	const live = result.options.live ? originOf(result.options.live) : '';
	return (w) => {
		let s = String(w || '');
		if (dev && s.startsWith(dev)) s = s.slice(dev.length) || '/';
		if (s === '/' || s.startsWith('/ ')) s = 'Homepage' + s.slice(1);
		else if (live && s.startsWith(live)) s = 'old site ' + (s.slice(live.length) || '/');
		return s;
	};
}

function splitWhere(where, short) {
	let m = String(where).match(/^(.*?):(\d+)$/);
	if (m && !/^https?:\/\/[^/]*$/.test(m[1])) return { base: short(m[1]), line: +m[2] };
	m = String(where).match(/^(.*) \(line (\d+)\)$/);
	if (m) return { base: short(m[1]), line: +m[2] };
	return { base: short(where), line: null };
}

function splitDetail(d) {
	const m = String(d || '').match(/^(.*?)\s*\(([^()]*>[^()]*)\)\s*$/);
	return m ? { text: m[1], extra: m[2] } : { text: String(d || ''), extra: '' };
}

function buildProblems(issues, rules, short, dev) {
	const by = groupIssues(issues);
	const problems = [];
	for (const [id, list] of by) {
		const r = rules[id];
		const p = plain(id, r);
		const status = CLIENT_INPUT.has(id) ? 'client' : list.some((i) => i.severity === 'fail') ? 'fix' : 'look';
		const groups = new Map();
		for (const i of list) {
			const w = splitWhere(i.where, short);
			if (!groups.has(w.base)) groups.set(w.base, []);
			groups.get(w.base).push({ line: w.line, detail: i.detail, fix: i.fix });
		}
		const fixes = [...new Set(list.map((i) => i.fix).filter(Boolean))];
		problems.push({ id, rule: r, area: p.area, title: p.title, why: p.why, todo: p.todo || (fixes.length === 1 ? fixes[0] : ''), status, count: list.length, groups, list });
	}
	const sRank = { fix: 0, client: 1, look: 2 };
	for (const p of problems) p.rows = spotRows(p, dev);
	problems.sort((a, b) => sRank[a.status] - sRank[b.status] || b.count - a.count);
	return problems;
}

function placesText(p) {
	if (p.count === 1) return '1 place';
	if (p.groups.size === 1) return p.count + ' places';
	const first = p.groups.keys().next().value;
	const kind = first.startsWith('/') || first.startsWith('old site') || first.startsWith('Homepage') ? 'pages' : 'files';
	if (p.groups.size === p.count) return p.count + ' ' + kind;
	return p.count + ' places in ' + p.groups.size + ' ' + kind;
}

function spotRows(p, dev) {
	const rows = [];
	const tidy = (t) => (dev ? String(t).split(dev).join('') : t);
	for (const [base, items] of p.groups) {
		const lines = items.filter((i) => i.line != null).map((i) => i.line).sort((a, b) => a - b);
		if (lines.length === items.length && lines.length > 3) {
			rows.push({ loc: base, lines: 'lines ' + lines.join(', ') });
			continue;
		}
		for (const i of items) {
			const d = splitDetail(i.detail);
			rows.push({ loc: base + (i.line != null ? ' · line ' + i.line : ''), found: p.id === 'CNT-07' ? '' : tidy(d.text), extra: d.extra });
		}
	}
	const MAX = 40;
	if (rows.length <= MAX) return rows;
	const folders = new Map();
	for (const [base, items] of p.groups) {
		const isFile = !/^(\/|old site|Homepage|https?:)/.test(base);
		const key = isFile ? (base.includes('/') ? base.slice(0, base.lastIndexOf('/') + 1) : base) : null;
		if (!key) return rows.slice(0, MAX).concat([{ loc: 'and ' + (rows.length - MAX) + ' more', lines: 'see results.json for the full list' }]);
		if (!folders.has(key)) folders.set(key, { files: 0, places: 0 });
		folders.get(key).files++;
		folders.get(key).places += items.length;
	}
	return [...folders].map(([k, v]) => ({ loc: k, lines: v.files === 1 ? v.places + ' places' : v.places + ' places in ' + v.files + ' files' }));
}

function buildMarkdown(ctx) {
	const { result, o, scope, when, cob, verdict, top, problems, passed, manual, rules } = ctx;
	const L = [];
	L.push('# Website check: ' + (result.siteName || 'Website'));
	L.push('');
	L.push('Checked ' + scope + ' at ' + o.url + ' on ' + when + '.');
	if (o.redesign) L.push('Compared with the old site ' + o.live + (cob ? ' and the COB (' + cob + ')' : ' (no COB file found)') + '.');
	L.push('');
	L.push('**' + verdict + '**');
	L.push('');
	L.push('Must fix = breaks a project rule, fix before launch. Worth a look = may be fine, check and decide. Ask the client = needs content or details from the client.');
	L.push('');
	if (top.length) {
		L.push('## Start here');
		L.push('');
		top.forEach((p, k) => L.push(k + 1 + '. **' + p.title + '** (' + placesText(p) + ')'));
		L.push('');
	}
	for (const a of AREAS) {
		const ps = problems.filter((p) => p.area === a.key);
		if (!ps.length) continue;
		L.push('## ' + a.title);
		L.push('');
		L.push('_' + a.intro + '_');
		L.push('');
		for (const p of ps) {
			L.push('### ' + STATUS[p.status].label + ': ' + p.title + ' (' + placesText(p) + ')');
			L.push('');
			if (p.why) L.push('- **Why it matters:** ' + p.why);
			if (p.todo) L.push('- **What to do:** ' + p.todo);
			L.push('- **Where:**');
			for (const r of p.rows) L.push('  - [ ] ' + r.loc + (r.lines ? ': ' + r.lines : '') + (r.found ? ': ' + r.found : ''));
			L.push('- Rule: ' + p.id);
			L.push('');
		}
	}
	L.push('## Still to check by hand');
	L.push('');
	L.push(manual.map((r) => '- [ ] ' + plainText(r.rule)).join('\n'));
	L.push('');
	L.push('## What passed');
	L.push('');
	L.push(passed.map((id) => '- ✅ ' + plainText(rules[id].rule) + ' (' + id + ')').join('\n'));
	return L.join('\n');
}

function writeReports(result) {
	const rules = result.standards.rules;
	const issues = dedupe(result.issues);
	result.issues = issues;
	const grouped = groupIssues(issues);
	const stamp = result.finished.replace(/[:.]/g, '-').slice(0, 19);
	const dir = path.join(require('./browser').REPORTS_DIR, stamp);
	fs.mkdirSync(dir, { recursive: true });
	const short = makeShort(result);
	const o = result.options;

	const fails = issues.filter((i) => i.severity === 'fail').length;
	const warns = issues.filter((i) => i.severity === 'warn').length;
	const SOURCE_ONLY = new Set(['CNT-09', 'CNT-10', 'CNT-11', 'CNT-12', 'CFG-11', 'CSS-01', 'CSS-02', 'CSS-03', 'CSS-04', 'CSS-05', 'CSS-07', 'CFG-01', 'CFG-02', 'CFG-03', 'CFG-04', 'CFG-05', 'CFG-06', 'CFG-07', 'FNT-02', 'HTML-04', 'HTML-09', 'SEO-05', 'SEO-07', 'PERF-02']);
	const noProject = result.hasProject === false;
	// Phone/email/address against the COB: run whenever a COB was given (redesign or not).
	const COB_RULES = new Set(['CNT-08', 'CON-04']);
	const notRun = (r) => (COB_RULES.has(r.id) ? !o.cobChecked : /redesign/i.test(r.check) && !o.redesign) || (r.id === 'HTML-11' && !o.w3c) || ((r.id === 'CFG-07' || r.id === 'CFG-11') && !o.prodBuild) || (noProject && SOURCE_ONLY.has(r.id));
	const autoIds = Object.values(rules).filter((r) => r.auto && !notRun(r)).map((r) => r.id);
	const liveNotRun = (result.redesign && result.redesign.notRun) || {};
	const passed = autoIds.filter((id) => !grouped.has(id) && !liveNotRun[id]);
	const manual = Object.values(rules).filter((r) => !r.na && !(r.legalOnly && !result.legal) && (!r.auto || (notRun(r) && !grouped.has(r.id) && r.id !== 'HTML-11')));

	const prompt = buildFixPrompt(result, grouped, rules);
	fs.writeFileSync(path.join(dir, 'fix-prompt.md'), prompt);

	const problems = buildProblems(issues, rules, short, originOf(o.url));
	const nFix = problems.filter((p) => p.status === 'fix').length;
	const nClient = problems.filter((p) => p.status === 'client').length;
	const nLook = problems.filter((p) => p.status === 'look').length;
	const top = problems.filter((p) => p.status === 'fix' && ['visitor', 'redesign', 'seo'].includes(p.area)).slice(0, 6);
	const when = new Date(result.finished).toLocaleString();
	const scope = o.full ? 'the full site (' + result.pages.length + ' pages)' : 'one page';
	const cob = result.redesign && result.redesign.cobFiles && result.redesign.cobFiles.length ? result.redesign.cobFiles.join(', ') : '';
	const site = result.siteName || 'Website';

	const projectNote = noProject ? ' No local project matched this link, so the code checks (SCSS, front matter, config) did not run.' : '';
	const verdict0 = !problems.length
		? 'Everything the checklist can test automatically passed. Only the manual checks are left.'
		: (nFix ? pl(nFix, 'problem', 'problems') + ' must be fixed' : 'Nothing must be fixed') +
		  (nLook ? ', ' + pl(nLook, 'thing is', 'things are') + ' worth a look' : '') +
		  (nClient ? ', and ' + pl(nClient, 'item needs', 'items need') + ' input from the client' : '') +
		  '. ' + pl(passed.length, 'check', 'checks') + ' passed.';
	const verdict = verdict0 + projectNote;

	fs.writeFileSync(path.join(dir, 'report.md'), buildMarkdown({ result, o, scope, when, cob, verdict, top, problems, passed, manual, rules }));
	// Per-rule outcome, used by the checklist status table (lib/checklist-status.js).
	const notRunReason = (r) =>
		COB_RULES.has(r.id) && !o.cobChecked ? 'No COB was given, so phone, email and address were not checked against it'
		: /redesign/i.test(r.check) && !o.redesign ? 'Redesign mode was off' : r.id === 'HTML-11' && !o.w3c ? 'W3C validation option was off' : (r.id === 'CFG-07' || r.id === 'CFG-11') && !o.prodBuild ? 'Production build option was off' : noProject && SOURCE_ONLY.has(r.id) ? 'No local project matched the link, so code checks did not run' : 'Did not run';
	const ruleStatus = {};
	for (const r of Object.values(rules)) {
		const found = grouped.get(r.id);
		if (found && found.length) {
			const f = found.filter((i) => i.severity === 'fail');
			const first = f[0] || found[0];
			ruleStatus[r.id] = { status: f.length ? 'fail' : 'warn', count: found.length, detail: (first.where ? first.where + ': ' : '') + (first.detail || '') };
		} else if (r.na || (r.legalOnly && !result.legal)) ruleStatus[r.id] = { status: 'na' };
		else if (result.redesign && result.redesign.notRun && result.redesign.notRun[r.id]) ruleStatus[r.id] = { status: 'not-run', detail: result.redesign.notRun[r.id] };
		else if (r.auto && notRun(r)) ruleStatus[r.id] = { status: 'not-run', detail: notRunReason(r) };
		else if (r.auto) ruleStatus[r.id] = { status: 'pass' };
		else ruleStatus[r.id] = { status: 'manual' };
	}
	result.ruleStatus = ruleStatus;
	fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(Object.assign({}, result, { standards: undefined }), null, 2));

	const manualBySec = new Map();
	for (const r of manual) {
		if (!manualBySec.has(r.section)) manualBySec.set(r.section, []);
		manualBySec.get(r.section).push(r);
	}
	for (const p of problems) p.places = placesText(p);
	const html = renderHtml({
		site,
		when,
		stamp,
		projectKey: result.projectKey || site,
		verdict,
		prompt,
		problems,
		top,
		manualBySec,
		areas: AREAS,
		passed: passed.map((id) => rules[id]),
		pages: result.pages,
		url: o.url,
		scopeLabel: o.full ? 'Full site · ' + result.pages.length + ' pages' : 'One page',
		redesign: !!o.redesign,
		live: o.live,
		cob,
	});
	fs.writeFileSync(path.join(dir, 'report.html'), html);
	return { dir, html: path.join(dir, 'report.html'), md: path.join(dir, 'report.md'), prompt: path.join(dir, 'fix-prompt.md'), stamp, fails, warns, passed: passed.length };
}

module.exports = { writeReports };
