// Builds the checklist status table: one status for every row in checklist.md, using the
// runner's per-rule results (results.json → ruleStatus), the PageSpeed report and the live
// comparison when they exist. Rows the tools can't decide are left as TO DO for the
// developer / AI / QA, so nothing is silently skipped.
const fs = require('fs');
const path = require('path');

const MASTER_CHECKLIST = path.join(__dirname, '..', '..', 'ai-workflow', 'checklist.md');
const STATUS_ORDER = ['FAIL', 'CHECK', 'NOT VERIFIED', 'TO DO', 'PASS', 'N/A'];

// "CSS-01…07" → CSS-01..CSS-07 · "CON-02/03/04" → CON-02, CON-03, CON-04 · "—" → none
function expandIds(cell) {
	const out = [];
	for (const raw of String(cell || '').split(',')) {
		const tok = raw.trim();
		const m = tok.match(/^([A-Z0-9]+)-(\d+)(.*)$/);
		if (!m) continue;
		const [, pre, first, rest] = m;
		out.push(pre + '-' + first);
		const range = rest.match(/^\s*(?:…|\.\.\.)\s*(\d+)/);
		if (range) {
			for (let i = +first + 1; i <= +range[1]; i++) out.push(pre + '-' + String(i).padStart(first.length, '0'));
			continue;
		}
		for (const part of rest.split('/').slice(1)) {
			const n = part.trim().match(/^(\d+)/);
			if (n) out.push(pre + '-' + n[1].padStart(first.length, '0'));
		}
	}
	return out;
}

function parseChecklist(file) {
	const text = fs.readFileSync(file, 'utf8');
	const rows = [];
	let section = '';
	for (const line of text.split(/\r?\n/)) {
		const h = line.match(/^##\s+([A-Z])\.\s+(.*)$/);
		if (h) {
			section = h[1] + '. ' + h[2].trim();
			continue;
		}
		if (!/^\|/.test(line)) continue;
		const c = line.split('|').slice(1, -1).map((s) => s.trim());
		if (c.length < 4 || !/^[A-Z]{1,2}-\d+$/.test(c[0])) continue;
		rows.push({ id: c[0], section, check: c[1], how: c[2], std: expandIds(c[3]), stdText: c[3] });
	}
	return rows;
}

function readJson(file) {
	try {
		return JSON.parse(fs.readFileSync(file, 'utf8'));
	} catch (e) {
		return null;
	}
}

const plainCheck = (s) => s.replace(/\*\*/g, '').replace(/`/g, '');

function rowStatus(row, ctx) {
	const { rs, legal, ps, lc, o } = ctx;
	const aiOrManual = /AI|MANUAL/.test(row.how);
	const howWho = /MANUAL/.test(row.how) && !/AI/.test(row.how) ? 'manual check' : /AI/.test(row.how) && !/MANUAL/.test(row.how) ? 'AI / developer check' : 'AI / manual check';

	// Legal-only rows on a non-legal site
	if (!legal && (/^C-0[67]$/.test(row.id) || /legal sites only|\(legal\)/i.test(row.check))) return { status: 'N/A', note: 'Not a legal site' };

	// PageSpeed rows from pagespeed.json
	if (/^PS-0[123]$/.test(row.id)) {
		if (!ps) return { status: 'TO DO', note: 'Run the PageSpeed report (tick "PageSpeed report", Check on: Vercel)' };
		const strategies = (ps.meta && ps.meta.strategies) || ['mobile', 'desktop'];
		const pub = ps.rows.filter((r) => !r.local);
		if (!pub.length) return { status: 'NOT VERIFIED', note: 'Only local results; run the PageSpeed report on the Vercel link' };
		if (row.id === 'PS-03') {
			const fails = [];
			for (const r of pub) for (const st of strategies) if (r[st] && r[st].verdict === 'fail') fails.push(r.path + ' ' + st + ': ' + r[st].summary.problems.join(', '));
			const tested = pub.some((r) => strategies.some((st) => r[st] && r[st].summary));
			if (!tested) return { status: 'NOT VERIFIED', note: 'No PageSpeed results' };
			return fails.length ? { status: 'FAIL', note: fails.slice(0, 3).join(' · ') + (fails.length > 3 ? ' · +' + (fails.length - 3) + ' more' : '') } : { status: 'PASS', note: 'All ' + pub.length + ' Vercel/live page(s) meet the targets' };
		}
		const st = row.id === 'PS-01' ? 'mobile' : 'desktop';
		if (!strategies.includes(st)) return { status: 'NOT VERIFIED', note: st + ' was not tested' };
		const got = pub.filter((r) => r[st] && r[st].summary);
		const scores = got.map((r) => r.path + ': ' + r[st].summary.scores.performance).join(', ');
		return got.length === pub.length ? { status: 'PASS', note: 'Recorded (' + (ps.meta.engines || '') + '): Performance ' + scores } : { status: 'NOT VERIFIED', note: got.length + '/' + pub.length + ' page(s) recorded' };
	}

	// Live comparison rows from live-compare.json
	if (lc && (row.id === 'L-03' || row.id === 'L-09' || row.id === 'L-08')) {
		const done = lc.filter((r) => r.cmp);
		if (row.id === 'L-09') {
			if (!done.length) return { status: 'NOT VERIFIED', note: 'Live content not read: ' + ((lc[0] && lc[0].tried) || []).join(' · ') };
			return { status: 'PASS', note: done.map((r) => new URL(r.dev).pathname + ': ' + r.source + (r.snapshotDate ? ' (' + r.snapshotDate + ')' : '')).join(' · ') };
		}
		if (row.id === 'L-03') {
			if (!done.length) return { status: 'NOT VERIFIED', note: 'No page could be compared' };
			const bad = done.filter((r) => r.cmp.coverage < 95 || r.cmp.rows.some((x) => x.status === 'missing'));
			const txt = done.map((r) => new URL(r.dev).pathname + ' ' + r.cmp.coverage + '% (' + r.cmp.rows.filter((x) => x.status === 'missing').length + ' missing, ' + r.cmp.rows.filter((x) => x.status === 'changed').length + ' changed)').join(' · ');
			return bad.length ? { status: 'CHECK', note: txt + '. Fix transfer errors or post the client comments from live-compare' } : { status: 'PASS', note: txt };
		}
		if (row.id === 'L-08') {
			const home = done.find((r) => new URL(r.dev).pathname === '/');
			if (home && home.cmp.h1.live && home.cmp.h1.live.toLowerCase().trim() !== home.cmp.h1.dev.toLowerCase().trim()) return { status: 'CHECK', note: 'Homepage H1 changed: "' + home.cmp.h1.live + '" → "' + home.cmp.h1.dev + '". Needs SEO sign-off' };
		}
	}
	if (/^L-/.test(row.id) && !o.redesign && !lc) return { status: 'NOT VERIFIED', note: 'Redesign mode / live comparison not run (N/A if this site is not a redesign)' };

	// Generic: map to runner rule results
	const S = row.std.map((id) => ({ id, ...(rs[id] || { status: 'unknown' }) }));
	const of = (st) => S.filter((x) => x.status === st);
	if (S.length && of('na').length === S.length) return { status: 'N/A', note: 'Not applicable to this site' };
	if (of('fail').length) return { status: 'FAIL', note: of('fail').map((x) => x.id + ' ×' + x.count + ': ' + x.detail).join(' · ') };
	if (of('warn').length) return { status: 'CHECK', note: 'Runner warning, decide and note why: ' + of('warn').map((x) => x.id + ' ×' + x.count + ': ' + x.detail).join(' · ') };
	if (of('not-run').length) return { status: 'NOT VERIFIED', note: of('not-run').map((x) => x.id + ': ' + x.detail).join(' · ') };
	const passed = of('pass');
	if (passed.length) {
		const ids = passed.map((x) => x.id).join(', ');
		const left = S.filter((x) => x.status === 'manual' || x.status === 'unknown').map((x) => x.id);
		if (!aiOrManual && !left.length) return { status: 'PASS', note: 'Runner: ' + ids + ' passed' + (o.full ? '' : ' (on the checked page)') };
		return { status: 'TO DO', note: 'Runner part passed (' + ids + '). Still needs the ' + howWho + (left.length ? ' (' + left.join(', ') + ')' : '') };
	}
	return { status: 'TO DO', note: 'Needs the ' + howWho };
}

function buildStatus(opts) {
	const dir = opts.dir;
	const results = readJson(path.join(dir, 'results.json')) || {};
	const project = opts.project || '';
	const projectList = project ? path.join(project, '_ai-workflow', 'checklist.md') : '';
	const file = projectList && fs.existsSync(projectList) ? projectList : MASTER_CHECKLIST;
	const rows = parseChecklist(file);
	const lcRaw = readJson(path.join(dir, 'live-compare.json'));
	const ctx = {
		rs: results.ruleStatus || {},
		legal: !!results.legal,
		ps: readJson(path.join(dir, 'pagespeed.json')),
		lc: Array.isArray(lcRaw) ? lcRaw : null,
		o: results.options || {},
	};
	for (const r of rows) Object.assign(r, rowStatus(r, ctx));
	const count = Object.fromEntries(STATUS_ORDER.map((s) => [s, rows.filter((r) => r.status === s).length]));
	const verdict = count.FAIL ? 'NEEDS FIXES' : count.CHECK + count['NOT VERIFIED'] + count['TO DO'] ? 'IN PROGRESS' : 'READY FOR REVIEW';
	const meta = { site: results.siteName || '', url: (results.options || {}).url || '', full: !!(results.options || {}).full, pages: (results.pages || []).length, when: results.finished || new Date().toISOString(), checklist: file, legal: ctx.legal };
	const files = writeStatus(rows, count, verdict, meta, dir);
	return { rows, count, verdict, files };
}

// ---------- output ----------

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cellMd = (s) => String(s || '').replace(/\|/g, '/').replace(/\r?\n/g, ' ');
const short = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function writeStatus(rows, count, verdict, meta, dir) {
	const verdictText =
		verdict === 'NEEDS FIXES'
			? count.FAIL + ' row(s) fail. Fix them and run again.'
			: verdict === 'IN PROGRESS'
				? 'No failures. ' + (count.CHECK + count['NOT VERIFIED'] + count['TO DO']) + ' row(s) still need a person or the AI agent: decide each CHECK, run or explain each NOT VERIFIED, and do each TO DO (set it to PASS, FIXED, ASK or N/A).'
				: 'Every row passed or does not apply. Add any ASK rows, then hand over.';

	const md = [];
	md.push('# Checklist status: ' + meta.site);
	md.push('');
	md.push('Checked ' + (meta.full ? 'the full site (' + meta.pages + ' pages)' : 'one page') + ' at ' + meta.url + ' · ' + new Date(meta.when).toLocaleString());
	md.push('Checklist: `' + meta.checklist + '`');
	md.push('');
	md.push('**Verdict: ' + verdict + '.** ' + verdictText);
	md.push('');
	md.push(STATUS_ORDER.map((s) => s + ' ' + count[s]).join(' · '));
	md.push('');
	md.push('Copy this table into `_ai-workflow/qa-report.md`. The developer / AI agent changes every TO DO, CHECK and NOT VERIFIED row to PASS, FIXED, ASK or N/A (with a note), or leaves NOT VERIFIED with the reason and an owner. A page is ready for review only when no row is FAIL, CHECK or TO DO.');
	md.push('');
	md.push('| ID | Status | Check | Notes |');
	md.push('|---|---|---|---|');
	for (const r of rows) md.push('| ' + r.id + ' | ' + r.status + ' | ' + cellMd(short(plainCheck(r.check), 90)) + ' | ' + cellMd(short(r.note || '', 260)) + ' |');
	fs.writeFileSync(path.join(dir, 'checklist-status.md'), md.join('\n'));
	fs.writeFileSync(path.join(dir, 'checklist-status.json'), JSON.stringify({ verdict, count, meta, rows }, null, 2));

	const cls = { FAIL: 'fail', CHECK: 'check', 'NOT VERIFIED': 'nv', 'TO DO': 'todo', PASS: 'pass', 'N/A': 'na' };
	const sections = [...new Set(rows.map((r) => r.section))];
	const body = sections
		.map((sec) => {
			const rs = rows.filter((r) => r.section === sec);
			return (
				'<section><h2>' + esc(sec) + '<span>' + rs.filter((r) => r.status === 'PASS' || r.status === 'N/A').length + '/' + rs.length + ' done</span></h2><div class="tw"><table><thead><tr><th>ID</th><th>Status</th><th>Check</th><th>Notes</th><th>Rules</th></tr></thead><tbody>' +
				rs.map((r) => '<tr data-s="' + cls[r.status] + '"><td class="id">' + esc(r.id) + '</td><td><span class="pill ' + cls[r.status] + '">' + esc(r.status) + '</span></td><td>' + esc(plainCheck(r.check)) + '<div class="how">' + esc(r.how) + '</div></td><td class="note">' + esc(r.note || '') + '</td><td class="std">' + esc(r.std.join(', ') || '—') + '</td></tr>').join('') +
				'</tbody></table></div></section>'
			);
		})
		.join('');
	const vcls = verdict === 'NEEDS FIXES' ? 'fail' : verdict === 'IN PROGRESS' ? 'check' : 'pass';
	const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Checklist status · ${esc(meta.site)}</title><style>
:root{--bg:#f5f7fa;--surface:#fff;--ink:#18212d;--muted:#5a6577;--line:#dde2ea;--pass:#0c7a43;--pass-bg:#e2f5ea;--check:#9a5b00;--check-bg:#fdf1dc;--fail:#b3261e;--fail-bg:#fbe5e3;--todo:#1F1F1F;--todo-bg:#ECECEC;--accent:#C40000}
@media (prefers-color-scheme:dark){:root{--bg:#0f141c;--surface:#161e2a;--ink:#e4e9f1;--muted:#9ba7b9;--line:#283345;--pass:#5fd39a;--pass-bg:#15301f;--check:#f0b45a;--check-bg:#33270f;--fail:#ff8f86;--fail-bg:#3a1a18;--todo:#E6E6E6;--todo-bg:#2A2A2A;--accent:#FF4D4D;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 "Segoe UI",system-ui,-apple-system,sans-serif;padding:32px max(16px,env(safe-area-inset-left,0px)) 56px}
.wrap{max-width:1180px;margin:0 auto}h1{font-size:26px;margin:0 0 4px}.sub{color:var(--muted);margin:0 0 16px;font-size:14px}
.verdict{border-radius:10px;padding:14px 18px;margin:12px 0 16px;border:1px solid var(--line);background:var(--surface)}.verdict b{font-size:18px;display:block}.verdict.fail{border-left:5px solid var(--fail)}.verdict.check{border-left:5px solid var(--check)}.verdict.pass{border-left:5px solid var(--pass)}
.filters{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 6px}.filters button{font:inherit;font-size:13px;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:999px;padding:5px 12px;cursor:pointer}.filters button.on{border-color:var(--accent);color:var(--accent);font-weight:600}.filters button:focus-visible{outline:2px solid var(--accent)}
h2{font-size:16px;margin:28px 0 10px;display:flex;justify-content:space-between;gap:10px}h2 span{font-size:13px;color:var(--muted);font-weight:400}
.tw{overflow-x:auto;background:var(--surface);border:1px solid var(--line);border-radius:10px}table{border-collapse:collapse;width:100%;min-width:860px;font-size:14px}th,td{padding:9px 11px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);background:var(--bg)}tr:last-child td{border-bottom:0}
td.id{font-family:Consolas,ui-monospace,monospace;font-weight:600;white-space:nowrap}td.std{font-family:Consolas,ui-monospace,monospace;font-size:12px;color:var(--muted)}td.note{font-size:13.5px;max-width:420px;overflow-wrap:anywhere}.how{font-size:12px;color:var(--muted);margin-top:2px}
.pill{font-size:11.5px;font-weight:700;padding:3px 8px;border-radius:5px;white-space:nowrap}.pill.pass{background:var(--pass-bg);color:var(--pass)}.pill.fail{background:var(--fail-bg);color:var(--fail)}.pill.check{background:var(--check-bg);color:var(--check)}.pill.todo{background:var(--todo-bg);color:var(--todo)}.pill.nv{background:var(--fail-bg);color:var(--fail);outline:1px dashed var(--fail)}.pill.na{background:var(--bg);color:var(--muted);border:1px solid var(--line)}
.legend{font-size:13px;color:var(--muted);margin-top:10px}
</style></head><body><div class="wrap">
<h1>Checklist status</h1><p class="sub">${esc(meta.site)} · ${esc(meta.url)} · ${meta.full ? 'full site, ' + meta.pages + ' pages' : 'one page'} · ${esc(new Date(meta.when).toLocaleString())}</p>
<div class="verdict ${vcls}"><b>${esc(verdict)}</b>${esc(verdictText)}</div>
<div class="filters" role="group" aria-label="Filter by status"><button type="button" class="on" data-f="all">All ${rows.length}</button>${STATUS_ORDER.map((s) => '<button type="button" data-f="' + cls[s] + '">' + s + ' ' + count[s] + '</button>').join('')}</div>
<p class="legend">PASS = runner checked it and it's fine. FAIL = runner found a problem. CHECK = runner warning, a person decides. NOT VERIFIED = couldn't run (reason given). TO DO = needs the developer, AI agent or QA. N/A = doesn't apply. Copy <code>checklist-status.md</code> into <code>qa-report.md</code> and finish every TO DO, CHECK and NOT VERIFIED row.</p>
${body}
</div><script>
document.querySelectorAll('.filters button').forEach(function(b){b.addEventListener('click',function(){document.querySelectorAll('.filters button').forEach(function(x){x.classList.toggle('on',x===b)});var f=b.getAttribute('data-f');document.querySelectorAll('tbody tr').forEach(function(tr){tr.hidden=!(f==='all'||tr.getAttribute('data-s')===f)});document.querySelectorAll('section').forEach(function(s){s.hidden=!s.querySelector('tbody tr:not([hidden])')})})});
</script></body></html>`;
	fs.writeFileSync(path.join(dir, 'checklist-status.html'), html);
	return { html: path.join(dir, 'checklist-status.html'), md: path.join(dir, 'checklist-status.md') };
}

// ---------- ID map (standards rule → checklist rows) ----------

function buildIdMap(checklistFile, standardsRules) {
	const rows = parseChecklist(checklistFile || MASTER_CHECKLIST);
	const map = {};
	for (const id of Object.keys(standardsRules)) map[id] = [];
	const unknown = [];
	for (const r of rows) {
		for (const id of r.std) {
			if (map[id]) map[id].push(r.id);
			else unknown.push(r.id + ' → ' + id);
		}
	}
	const uncovered = Object.keys(standardsRules).filter((id) => !map[id].length);
	return { rows, map, uncovered, unknown };
}

module.exports = { buildStatus, parseChecklist, expandIds, buildIdMap, MASTER_CHECKLIST };
