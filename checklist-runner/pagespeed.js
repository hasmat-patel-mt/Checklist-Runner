#!/usr/bin/env node
// Google PageSpeed report for one or more public pages (Vercel or live), mobile + desktop.
const path = require('path');
const fs = require('fs');
const { runPageSpeed } = require('./lib/pagespeed');

const HELP = `Usage: node pagespeed.js --url <link> [--url <link> ...] [options]

  --url <link>     Page to test (repeat for more pages): Local, Vercel or live link.
                   The psi engine can only test public links (Vercel / live).
  --urls <file>    Text file with one link per line
  --engine <e>     auto (default) | local | psi. local = Lighthouse on this PC
                   (no key, works for 127.0.0.1); psi = Google API (needs a key)
  --key <key>      Google PageSpeed Insights API key (or set PAGESPEED_API_KEY,
                   or "pagespeedKey" in checklist.config.json). The psi engine
                   needs a key: Google's shared keyless quota is usually used up.
  --runs <n>       Local engine: runs per page/device, median is used (default 3)
  --mobile-only / --desktop-only
  --out <folder>   Where to write pagespeed.html (default reports/<date>-pagespeed)

Example:
  node pagespeed.js --url https://project.vercel.app/ --url https://project.vercel.app/about/`;

const args = process.argv.slice(2);
if (!args.length || args.includes('--help')) {
	console.log(HELP);
	process.exit(0);
}
const urls = [];
let key, out, runs, engine = 'auto', strategies = ['mobile', 'desktop'];
for (let i = 0; i < args.length; i++) {
	const a = args[i];
	if (a === '--url') urls.push(args[++i]);
	else if (a === '--urls') urls.push(...fs.readFileSync(args[++i], 'utf8').split(/\r?\n/).map((s) => s.trim()).filter((s) => /^https?:\/\//.test(s)));
	else if (a === '--key') key = args[++i];
	else if (a === '--engine') engine = args[++i];
	else if (a === '--out') out = args[++i];
	else if (a === '--runs') runs = parseInt(args[++i], 10);
	else if (a === '--mobile-only') strategies = ['mobile'];
	else if (a === '--desktop-only') strategies = ['desktop'];
}
let cfgKey;
try {
	cfgKey = JSON.parse(fs.readFileSync(path.join(__dirname, 'checklist.config.json'), 'utf8')).pagespeedKey;
} catch (e) {}
const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
runPageSpeed({ urls, engine, runs, key: key || process.env.PAGESPEED_API_KEY || cfgKey, strategies, out: out || path.join(__dirname, 'reports', stamp + '-pagespeed') })
	.then(({ files }) => {
		console.log('\nDone. ' + files.tested + ' page(s) tested, ' + files.fails + ' result(s) below target, ' + files.nv + ' not verified.');
		console.log('Report: ' + files.html);
	})
	.catch((e) => {
		console.error('Error: ' + e.message);
		process.exit(1);
	});
