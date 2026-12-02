// One results page per run: verdict, every checklist row with a pass/fail mark (click a row
// for what is wrong and how to fix it), tabs for the live comparison and PageSpeed, and the
// downloads. Self-contained (one HTML file) so it also works when the online version returns it.
const fs = require('fs');
const path = require('path');
const { plain } = require('./plain');

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const readJson = (f) => {
	try {
		return JSON.parse(fs.readFileSync(f, 'utf8'));
	} catch (e) {
		return null;
	}
};
const readText = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
const clean = (s) => String(s || '').replace(/\*\*/g, '').replace(/`/g, '');
const pathOf = (u) => {
	try {
		const x = new URL(u);
		return x.pathname + x.search;
	} catch (e) {
		return u || '';
	}
};

const ICON = {
	pass: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
	fail: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
	check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="8" cy="12" r="1.2" fill="currentColor"/></svg>',
	nv: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 8h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
	todo: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
	na: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 11l6-6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
};
const KEY = { PASS: 'pass', FAIL: 'fail', CHECK: 'check', 'NOT VERIFIED': 'nv', 'TO DO': 'todo', 'N/A': 'na' };
const LABEL = { pass: 'Passed', fail: 'Failed', check: 'Check', nv: 'Not verified', todo: 'To do', na: 'N/A' };
const MEANING = {
	pass: 'The runner tested it and it is fine.',
	fail: 'The runner found a problem. Fix it and run again.',
	check: 'The runner found something a person must decide. Decide, then note why.',
	nv: 'Could not be tested in this run. The reason is given.',
	todo: 'Not something the runner can test. The developer, AI agent or QA checks it by hand.',
	na: 'Does not apply to this site.',
};

function writeResultsPage(dir) {
	const st = readJson(path.join(dir, 'checklist-status.json'));
	if (!st) return null;
	const results = readJson(path.join(dir, 'results.json')) || {};
	const issues = results.issues || [];
	const { rows, count, verdict, meta } = st;

	const byRule = new Map();
	for (const i of issues) {
		if (!byRule.has(i.id)) byRule.set(i.id, []);
		byRule.get(i.id).push(i);
	}

	const rowHtml = (r) => {
		const k = KEY[r.status] || 'todo';
		const found = r.std.flatMap((id) => (byRule.get(id) || []).map((i) => Object.assign({ rule: id }, i)));
		let more = '';
		if (found.length && (k === 'fail' || k === 'check')) {
			const groups = new Map();
			for (const i of found) {
				if (!groups.has(i.rule)) groups.set(i.rule, []);
				groups.get(i.rule).push(i);
			}
			more = [...groups]
				.map(([id, list]) => {
					const p = plain(id);
					const fixes = [...new Set(list.map((i) => i.fix).filter(Boolean))];
					return (
						'<div class="iss"><p class="it"><span class="rid">' + esc(id) + '</span>' + esc(p.title) + (list.length > 1 ? ' <span class="n">×' + list.length + '</span>' : '') + '</p>' +
						(p.why ? '<p class="why">' + esc(p.why) + '</p>' : '') +
						'<ul>' + list.slice(0, 8).map((i) => '<li><code>' + esc(pathOf(i.where)) + '</code> ' + esc(i.detail) + '</li>').join('') + (list.length > 8 ? '<li class="n">and ' + (list.length - 8) + ' more in the full report</li>' : '') + '</ul>' +
						(fixes.length ? '<p class="fix"><b>How to fix:</b> ' + esc(fixes.slice(0, 2).join(' ')) + '</p>' : '') +
						'</div>'
					);
				})
				.join('');
		} else if (r.note) more = '<p class="note">' + esc(r.note) + '</p>';
		const open = k === 'fail' ? ' open' : '';
		return (
			'<li class="row" data-s="' + k + '"><details' + open + '><summary><span class="mk ' + k + '" title="' + LABEL[k] + '">' + ICON[k] + '</span><span class="cid">' + esc(r.id) + '</span><span class="ct">' + esc(clean(r.check)) + '</span><span class="sl ' + k + '">' + LABEL[k] + '</span></summary>' +
			'<div class="more">' + more + '<p class="meta">' + esc(r.how) + (r.std.length ? ' · Rules ' + esc(r.std.join(', ')) : '') + '</p></div></details></li>'
		);
	};

	const sections = [...new Set(rows.map((r) => r.section))];
	const listHtml = sections
		.map((sec) => {
			const rs = rows.filter((r) => r.section === sec);
			const ok = rs.filter((r) => r.status === 'PASS' || r.status === 'N/A').length;
			const bad = rs.filter((r) => r.status === 'FAIL').length;
			const name = sec.replace(/\s*\(.*\)\s*$/, '');
			return '<section class="grp"><h2><span>' + esc(name) + '</span><small>' + (bad ? '<b>' + bad + ' failed</b> · ' : '') + ok + ' of ' + rs.length + ' done</small></h2><ul class="rows">' + rs.map(rowHtml).join('') + '</ul></section>';
		})
		.join('');

	const order = ['fail', 'check', 'nv', 'todo', 'pass', 'na'];
	const n = (k) => count[Object.keys(KEY).find((s) => KEY[s] === k)] || 0;
	const tally = order.map((k) => '<button type="button" class="tl" data-f="' + k + '" aria-pressed="false"><span class="mk ' + k + '">' + ICON[k] + '</span><b>' + n(k) + '</b><span>' + LABEL[k] + '</span></button>').join('');
	const legend = order.map((k) => '<li><span class="mk ' + k + '">' + ICON[k] + '</span><b>' + LABEL[k] + '</b> ' + MEANING[k] + '</li>').join('');

	const live = readText(path.join(dir, 'live-compare.html'));
	const ps = readText(path.join(dir, 'pagespeed.html'));
	const runner = readText(path.join(dir, 'report.html'));
	// Pages tab: every page checked, with its own result (sitemap runs send pageStats; full-site
	// runs work it out from where each problem was found).
	const pageList = results.pages || [];
	let pagesHtml = '';
	if (pageList.length > 1) {
		const stats = results.pageStats || {};
		const failedPages = new Set(results.failedPages || []);
		const all0 = pageList.concat([...failedPages].filter((u) => !pageList.includes(u)));
		const st = all0.map((u) => {
			let s = stats[u];
			if (s && !s.fi && s.ids) s = Object.assign({}, s, { fi: s.f ? s.ids : [], wi: s.f ? [] : s.ids });
			if (!s || !s.fi) {
				const mine = issues.filter((i) => i.where === u || String(i.where || '').startsWith(u + ' '));
				s = Object.assign({ fi: [...new Set(mine.filter((i) => i.severity === 'fail').map((i) => i.id))], wi: [...new Set(mine.filter((i) => i.severity !== 'fail').map((i) => i.id))] }, s && s.err ? { err: s.err } : {});
			}
			return { u, s };
		});
		// Problems found on (nearly) every page come from the shared template: list them once,
		// and mark each page only by its own problems.
		const seenOn = new Map();
		for (const { s } of st) for (const id of new Set(s.fi.concat(s.wi))) seenOn.set(id, (seenOn.get(id) || 0) + 1);
		const minShare = Math.max(3, Math.ceil(st.length * 0.8));
		const sitewide = new Set([...seenOn].filter(([, n]) => n >= minShare && st.length >= 5).map(([id]) => id));
		const pr = st.map(({ u, s }) => {
			const pf = s.fi.filter((id) => !sitewide.has(id));
			const pw = s.wi.filter((id) => !sitewide.has(id));
			const k = s.err ? 'nv' : pf.length ? 'fail' : pw.length ? 'check' : 'pass';
			const label = s.err ? s.err : pf.length ? pf.length + ' problem' + (pf.length > 1 ? 's' : '') + ' on this page' : pw.length ? pw.length + ' to check' : sitewide.size ? 'Only the every-page problems' : 'No problems found';
			return { u, k, label, ids: pf.concat(pw) };
		});
		const nf = pr.filter((p) => p.k === 'fail').length;
		const swHtml = sitewide.size
			? '<div class="sw"><p class="lab">On every page · fix once in the shared template</p><ul>' + [...sitewide].map((id) => '<li><span class="rid">' + esc(id) + '</span>' + esc(plain(id).title) + ' <span class="n">' + seenOn.get(id) + ' of ' + st.length + ' pages</span></li>').join('') + '</ul></div>'
			: '';
		pagesHtml =
			swHtml +
			'<div class="pbar"><label class="srch"><span class="lab">Find a page</span><input type="search" id="psearch" placeholder="e.g. blog, contact" autocomplete="off"></label><label class="only"><input type="checkbox" id="ponly"> Only pages with failures (' + nf + ')</label><span id="pcount">' + pr.length + ' pages</span></div>' +
			'<ul class="plist">' +
			pr
				.map((p) => '<li data-s="' + p.k + '" data-u="' + esc(p.u.toLowerCase()) + '"><span class="mk ' + p.k + '">' + ICON[p.k] + '</span><a href="' + esc(p.u) + '" target="_blank" rel="noopener">' + esc(pathOf(p.u)) + '</a><span class="pl ' + p.k + '">' + esc(p.label) + '</span>' + (p.ids.length ? '<span class="pids">' + esc(p.ids.join(' · ')) + '</span>' : '') + '</li>')
				.join('') +
			'</ul>';
	}
	const aiHtml = readText(path.join(dir, 'ai-review.html'));
	const tabs = [['list', 'Checklist', '']];
	if (pagesHtml) tabs.push(['pages', 'Pages (' + pageList.length + ')', '']);
	if (aiHtml) tabs.push(['ai', 'AI review', aiHtml]);
	if (live) tabs.push(['live', 'Live comparison', live]);
	if (ps) tabs.push(['ps', 'PageSpeed', ps]);
	if (runner) tabs.push(['runner', 'Runner details', runner]);

	const downloads = [
		['site-qa-report.pdf', 'PDF report'],
		['checklist-status.md', 'Status table (.md)'],
		['fix-prompt.md', 'Fix prompt for the AI agent'],
		['report.md', 'Runner report (.md)'],
	].filter(([f]) => fs.existsSync(path.join(dir, f)));

	const vk = verdict === 'NEEDS FIXES' ? 'fail' : verdict === 'READY FOR REVIEW' ? 'pass' : 'check';
	const vtext =
		vk === 'fail'
			? n('fail') + ' checklist ' + (n('fail') === 1 ? 'row fails' : 'rows fail') + '. Fix ' + (n('fail') === 1 ? 'it' : 'them') + ' and run the checklist again.'
			: vk === 'check'
				? 'Nothing fails. ' + (n('check') + n('nv') + n('todo')) + ' rows still need a person: decide each Check, explain each Not verified, and do each To do.'
				: 'Every row passed or does not apply. Ready to hand over.';
	const when = new Date(meta.when);
	const scope = (results.options || {}).sitemap ? 'Every sitemap page (' + meta.pages + ' pages)' : meta.full ? 'Full site, ' + meta.pages + ' pages' : 'One page';
	const site = meta.site || 'Website';

	const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>Results · ${esc(site)}</title>
<script>try{var t=localStorage.getItem('cr-theme');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>
<link rel="preconnect" href="https://api.fontshare.com"><link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=switzer@400,500,600,700,800&display=swap">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap">
<style>
:root{--desk:#ECECEC;--paper:#FFFFFF;--ink:#0B0B0B;--graphite:#4A4A4A;--hair:#D6D6D6;--field:#F5F5F5;--red:#E70000;--green:#0A7A3D;--amber:#9A5B00;--quiet:#8A8A8A;--display:Switzer,"Segoe UI",system-ui,sans-serif;--mono:"JetBrains Mono",ui-monospace,Consolas,monospace}
:root[data-theme=dark]{--desk:#0C0C0C;--paper:#151515;--ink:#F2F2F2;--graphite:#B4B4B4;--hair:#2C2C2C;--field:#1D1D1D;--red:#FF5A5A;--green:#5FD39A;--amber:#F0B45A;--quiet:#7A7A7A;color-scheme:dark}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--desk:#0C0C0C;--paper:#151515;--ink:#F2F2F2;--graphite:#B4B4B4;--hair:#2C2C2C;--field:#1D1D1D;--red:#FF5A5A;--green:#5FD39A;--amber:#F0B45A;--quiet:#7A7A7A;color-scheme:dark}}
*{box-sizing:border-box}
body{margin:0;background:var(--desk);color:var(--ink);font:15px/1.55 var(--display);padding:26px max(16px,env(safe-area-inset-right,0px)) 64px max(16px,env(safe-area-inset-left,0px))}
.top{max-width:980px;margin:0 auto 12px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:13px;color:var(--graphite)}
.mark{display:flex;align-items:center;gap:8px;font-weight:700;color:var(--ink)}.mark i{width:10px;height:10px;background:var(--red);display:block}
.theme{display:inline-grid;place-items:center;width:32px;height:32px;padding:0;border:1px solid var(--hair);border-radius:4px;background:var(--paper);color:var(--ink);cursor:pointer}
.theme:hover{border-color:var(--ink)}.theme svg{width:16px;height:16px}.theme .sun{display:none}
:root[data-theme=dark] .theme .sun{display:block}:root[data-theme=dark] .theme .moon{display:none}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .theme .sun{display:block}:root:not([data-theme=light]) .theme .moon{display:none}}
.sheet{max-width:980px;margin:0 auto;background:var(--paper);border-top:5px solid var(--ink);padding:34px 40px 40px}
.lab{font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}
h1{font-size:44px;line-height:1.05;letter-spacing:-.025em;font-weight:800;margin:6px 0 10px}
.facts{display:flex;flex-wrap:wrap;gap:6px 22px;margin:0 0 22px;font-size:13px;color:var(--graphite)}.facts code{font-family:var(--mono);color:var(--ink)}
.verdict{display:grid;grid-template-columns:160px 1fr;gap:6px 24px;align-items:baseline;border-top:1.5px solid var(--ink);border-bottom:1.5px solid var(--ink);padding:16px 0}
.verdict .val{font-size:30px;font-weight:800;letter-spacing:-.01em;line-height:1.1}.verdict .val.fail{color:var(--red)}.verdict .val.pass{color:var(--green)}.verdict .val.check{color:var(--amber)}
.verdict p{grid-column:2;margin:0;color:var(--graphite);font-size:14px}
.tally{display:grid;grid-template-columns:repeat(6,1fr);border-bottom:1px solid var(--hair);margin:0 0 4px}
.tl{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:14px 10px 12px 0;background:none;border:0;border-bottom:3px solid transparent;color:var(--ink);font:inherit;text-align:left;cursor:pointer}
.tl b{font-size:26px;font-weight:700;line-height:1}.tl span:last-child{font-size:12px;color:var(--graphite)}
.tl:hover b{text-decoration:underline}.tl[aria-pressed=true]{border-bottom-color:var(--ink)}
.tl:focus-visible,.tab:focus-visible,summary:focus-visible,.dl a:focus-visible,.theme:focus-visible{outline:2px solid var(--red);outline-offset:2px}
.mk{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;flex:none}.mk svg{width:14px;height:14px}
.mk.pass{background:var(--green);color:var(--paper)}.mk.fail{background:var(--red);color:var(--paper)}.mk.check{background:var(--amber);color:var(--paper)}
.mk.nv{border:1.5px dashed var(--quiet);color:var(--quiet)}.mk.todo{border:1.5px solid var(--graphite);color:var(--graphite)}.mk.na{border:1.5px solid var(--hair);color:var(--quiet)}
.tabs{display:flex;gap:0;margin:26px 0 0;border-bottom:1.5px solid var(--ink);overflow-x:auto;overflow-y:hidden;scrollbar-width:none}
.tabs::-webkit-scrollbar{display:none}
.tab{background:none;border:0;padding:10px 16px 9px;font:inherit;font-size:14px;font-weight:600;color:var(--graphite);cursor:pointer;white-space:nowrap;border-bottom:3px solid transparent}
.tab[aria-selected=true]{color:var(--ink);border-bottom-color:var(--red)}
.panel[hidden]{display:none}
.filterbar{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:16px 0 4px;font-size:13px;color:var(--graphite)}
.filterbar button{background:none;border:0;padding:0;font:inherit;color:var(--ink);text-decoration:underline;cursor:pointer}
.grp h2{display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-size:13px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;margin:26px 0 0;padding:0 0 8px;border-bottom:1px solid var(--ink)}
.grp h2 small{font-size:12px;font-weight:500;letter-spacing:0;text-transform:none;color:var(--graphite);white-space:nowrap}.grp h2 small b{color:var(--red);font-weight:700}
.rows{list-style:none;margin:0;padding:0}.row{border-bottom:1px solid var(--hair)}
summary{display:grid;grid-template-columns:22px 52px 1fr auto;gap:12px;align-items:start;padding:11px 0;cursor:pointer;list-style:none}
summary::-webkit-details-marker{display:none}
.cid{font-family:var(--mono);font-size:12.5px;color:var(--graphite);padding-top:2px}.ct{font-size:14.5px;line-height:1.45}
.sl{font-size:12px;font-weight:600;white-space:nowrap;padding-top:2px}.sl.pass{color:var(--green)}.sl.fail{color:var(--red)}.sl.check{color:var(--amber)}.sl.nv,.sl.na{color:var(--quiet)}.sl.todo{color:var(--graphite)}
.row[data-s=fail] .ct{font-weight:600}
.more{padding:0 0 14px 86px;font-size:13.5px}
.more p{margin:0 0 6px}.more .meta{font-size:12px;color:var(--quiet);margin-top:8px}.more .note{color:var(--graphite)}
.iss{border-left:3px solid var(--red);padding:2px 0 2px 12px;margin:0 0 12px}.row[data-s=check] .iss{border-left-color:var(--amber)}
.iss .it{font-weight:600}.rid{font-family:var(--mono);font-size:12px;font-weight:500;color:var(--graphite);margin-right:8px}.n{color:var(--graphite);font-weight:500}
.iss .why{color:var(--graphite)}.iss ul{margin:6px 0;padding-left:18px}.iss li{margin:3px 0;overflow-wrap:anywhere}.iss code{font-family:var(--mono);font-size:12px;background:var(--field);padding:1px 4px}
.fix{background:var(--field);padding:8px 10px}
.legend{list-style:none;margin:28px 0 0;padding:16px 0 0;border-top:1px solid var(--hair);display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;font-size:12.5px;color:var(--graphite)}
.legend li{display:flex;gap:8px;align-items:flex-start}.legend b{color:var(--ink);margin-right:2px}.legend .mk{width:18px;height:18px}.legend .mk svg{width:11px;height:11px}
iframe{display:block;width:100%;min-height:600px;border:0;background:var(--paper);margin-top:12px}
.dl{margin:30px 0 0;padding:18px 0 0;border-top:1.5px solid var(--ink);display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.dl .lab{margin-right:8px}
.dl a{display:inline-block;padding:9px 14px;border:1.5px solid var(--ink);color:var(--ink);text-decoration:none;font-size:13.5px;font-weight:600}
.dl a:first-of-type{background:var(--ink);color:var(--paper)}.dl a:hover{background:var(--ink);color:var(--paper)}
.empty{padding:24px 0;color:var(--graphite)}
.pbar{display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px 22px;margin:16px 0 8px;font-size:13px;color:var(--graphite)}
.srch{display:flex;flex-direction:column;gap:4px;flex:1 1 220px}.srch .lab{color:var(--ink)}
.srch input{font:inherit;font-size:14px;padding:8px 10px;border:0;border-bottom:1.5px solid var(--ink);background:var(--field);color:var(--ink)}
.srch input:focus-visible{outline:2px solid var(--red);outline-offset:1px}
.only{display:flex;align-items:center;gap:6px;color:var(--ink);cursor:pointer}.only input{accent-color:var(--ink);width:16px;height:16px}
.plist{list-style:none;margin:0;padding:0}
.plist li{display:grid;grid-template-columns:22px 1fr auto;gap:4px 12px;align-items:center;padding:9px 0;border-bottom:1px solid var(--hair)}
.plist a{font-family:var(--mono);font-size:12.5px;color:var(--ink);text-decoration:none;overflow-wrap:anywhere}.plist a:hover{text-decoration:underline}
.pl{font-size:12px;font-weight:600;white-space:nowrap}.pl.fail{color:var(--red)}.pl.check{color:var(--amber)}.pl.pass{color:var(--green)}.pl.nv{color:var(--quiet)}
.sw{margin:16px 0 4px;padding:12px 14px;background:var(--field);border-left:3px solid var(--red)}.sw ul{margin:8px 0 0;padding:0;list-style:none;font-size:13.5px}.sw li{margin:4px 0}
.pids{grid-column:2/4;font-family:var(--mono);font-size:11.5px;color:var(--quiet)}
@media (max-width:720px){.sheet{padding:24px 18px 30px}h1{font-size:32px}.verdict{grid-template-columns:1fr}.verdict p{grid-column:1}.tally{grid-template-columns:repeat(3,1fr)}
summary{grid-template-columns:22px 1fr;gap:4px 10px}.cid{grid-column:2}.ct{grid-column:2}.sl{grid-column:2}.more{padding-left:32px}.legend{grid-template-columns:1fr}}
@media print{body{background:#fff;padding:0}.top,.tabs,.filterbar,.dl,.theme{display:none}.sheet{border:0;padding:0}details:not([open]) .more{display:block}}
</style></head><body>
<div class="top"><span class="mark"><i aria-hidden="true"></i>Checklist Runner</span><button type="button" class="theme" id="theme" aria-label="Switch to dark mode"><svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg><svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button></div>
<main class="sheet">
<span class="lab">Site QA results</span>
<h1>${esc(site)}</h1>
<div class="facts"><code>${esc(meta.url)}</code><span>${esc(scope)}</span><span>${esc(when.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }))}</span>${results.redesign && results.redesign.cobFiles && results.redesign.cobFiles.length ? '<span>COB: ' + esc(results.redesign.cobFiles.join(', ')) + '</span>' : '<span>No COB checked</span>'}</div>
<div class="verdict"><span class="lab">Verdict</span><span class="val ${vk}">${esc(verdict)}</span><p>${esc(vtext)}</p></div>
<div class="tally" role="group" aria-label="Show rows by result">${tally}</div>
<div class="tabs" role="tablist">${tabs.map((t, i) => '<button type="button" class="tab" role="tab" id="tab-' + t[0] + '" aria-controls="p-' + t[0] + '" aria-selected="' + (i ? 'false' : 'true') + '">' + esc(t[1]) + '</button>').join('')}</div>
<div class="panel" id="p-list" role="tabpanel" aria-labelledby="tab-list">
<div class="filterbar"><span id="fl">All ${rows.length} checklist rows</span><button type="button" id="clr" hidden>Show all</button></div>
${listHtml}
<p class="empty" id="none" hidden>No rows with this result.</p>
<ul class="legend">${legend}</ul>
</div>
${pagesHtml ? '<div class="panel" id="p-pages" role="tabpanel" aria-labelledby="tab-pages" hidden>' + pagesHtml + '</div>' : ''}
${tabs.filter((t) => t[2]).map((t) => '<div class="panel" id="p-' + t[0] + '" role="tabpanel" aria-labelledby="tab-' + t[0] + '" hidden><iframe title="' + esc(t[1]) + '" loading="lazy" srcdoc="' + esc(t[2]) + '"></iframe></div>').join('\n')}
${downloads.length ? '<div class="dl"><span class="lab">Download</span>' + downloads.map(([f, l]) => '<a href="' + f + '" download="' + f + '">' + esc(l) + '</a>').join('') + '</div>' : ''}
</main>
<script>
(function(){
var $=function(s){return document.querySelector(s)},all=function(s){return Array.prototype.slice.call(document.querySelectorAll(s))};
var b=$('#theme'),root=document.documentElement,mq=window.matchMedia('(prefers-color-scheme: dark)');
function dark(){var t=root.getAttribute('data-theme');return t?t==='dark':mq.matches}
function lbl(){var l=dark()?'Switch to light mode':'Switch to dark mode';b.setAttribute('aria-label',l);b.title=l}
lbl();mq.addEventListener('change',lbl);b.addEventListener('click',function(){var n=dark()?'light':'dark';root.setAttribute('data-theme',n);try{localStorage.setItem('cr-theme',n)}catch(e){}lbl()});
var names=${JSON.stringify(LABEL)},total=${rows.length};
function filter(k){all('.tl').forEach(function(t){t.setAttribute('aria-pressed',String(t.getAttribute('data-f')===k))});
all('.row').forEach(function(r){r.hidden=!!k&&r.getAttribute('data-s')!==k;if(k&&!r.hidden)r.querySelector('details').open=true});
all('.grp').forEach(function(g){g.hidden=!g.querySelector('.row:not([hidden])')});
var shown=all('.row:not([hidden])').length;$('#fl').textContent=k?shown+' '+names[k].toLowerCase()+' of '+total+' rows':'All '+total+' checklist rows';
$('#clr').hidden=!k;$('#none').hidden=shown>0;select('list')}
all('.tl').forEach(function(t){t.addEventListener('click',function(){filter(t.getAttribute('aria-pressed')==='true'?'':t.getAttribute('data-f'))})});
$('#clr').addEventListener('click',function(){filter('')});
function fit(f){try{var d=f.contentDocument;if(d&&d.body)f.style.height=Math.max(600,d.documentElement.scrollHeight+20)+'px'}catch(e){}}
function select(id){all('.tab').forEach(function(t){var on=t.id==='tab-'+id;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1});
all('.panel').forEach(function(p){p.hidden=p.id!=='p-'+id});var f=document.querySelector('#p-'+id+' iframe');if(f){if(f.contentDocument&&f.contentDocument.readyState==='complete')fit(f);f.addEventListener('load',function(){fit(f)})}}
all('.tab').forEach(function(t,i,list){t.addEventListener('click',function(){select(t.id.slice(4))});
t.addEventListener('keydown',function(e){var j=e.key==='ArrowRight'?i+1:e.key==='ArrowLeft'?i-1:-9;if(j===-9)return;j=(j+list.length)%list.length;list[j].focus();select(list[j].id.slice(4))})});
select('list');
var ps=$('#psearch'),po=$('#ponly');
function pf(){var q=(ps.value||'').trim().toLowerCase(),only=po.checked,n=0;all('.plist li').forEach(function(li){var show=(!q||li.getAttribute('data-u').indexOf(q)>=0)&&(!only||li.getAttribute('data-s')==='fail');li.hidden=!show;if(show)n++});$('#pcount').textContent=n+' pages'}
if(ps){ps.addEventListener('input',pf);po.addEventListener('change',pf)}
})();
</script></body></html>`;
	const file = path.join(dir, 'results.html');
	fs.writeFileSync(file, html);
	return file;
}

module.exports = { writeResultsPage };
