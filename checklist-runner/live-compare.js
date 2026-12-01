#!/usr/bin/env node
// Compare live (old) site content with the dev site, page by page.
const path = require('path');
const { runCompare } = require('./lib/live-compare');

const HELP = `Usage: node live-compare.js [options]

  --live <url>        Live / old page
  --dev <url>         Matching dev page (local http://127.0.0.1:4000/... or Vercel)
  --map <file>        Many pages: project-brief.md "Page map" table, or a CSV/TSV of live,dev
  --dev-base <url>    Base for dev paths in the map (default http://127.0.0.1:4000/)
  --source <s>        auto (default) | direct | wayback | saved
  --saved <path>      HTML saved from your own browser (a file, or a folder of <slug>.html,
                      e.g. home.html, about.html, practice-areas-dui.html)
  --out <folder>      Where to write live-compare.md (default reports/<date>-live-compare)

Live content order in auto mode: saved file → normal request → Wayback Machine archive.
If the live site blocks automated requests (e.g. Cloudflare), the tool does not try to get
around it: it uses the archive or the page you saved.

Examples:
  node live-compare.js --live https://www.oldsite.com/about-us/ --dev http://127.0.0.1:4000/about/
  node live-compare.js --map C:/Jekyll/project/_ai-workflow/project-brief.md
  node live-compare.js --map pages.csv --saved C:/Jekyll/project/_ai-workflow/live-pages`;

const args = process.argv.slice(2);
const get = (k) => {
	const i = args.indexOf(k);
	return i >= 0 ? args[i + 1] : undefined;
};
if (args.includes('--help') || !args.length) {
	console.log(HELP);
	process.exit(0);
}
const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
const opts = {
	live: get('--live'),
	dev: get('--dev'),
	map: get('--map'),
	devBase: get('--dev-base') || 'http://127.0.0.1:4000/',
	source: get('--source') || 'auto',
	saved: get('--saved'),
	out: get('--out') || path.join(__dirname, 'reports', stamp + '-live-compare'),
	log: (m) => console.log(m),
};

runCompare(opts)
	.then(({ results, report }) => {
		const nv = results.filter((r) => !r.cmp).length;
		console.log('\nDone. ' + results.length + ' page(s), ' + nv + ' not verified.');
		console.log('Report: ' + report);
	})
	.catch((e) => {
		console.error('Error: ' + e.message);
		process.exit(1);
	});
