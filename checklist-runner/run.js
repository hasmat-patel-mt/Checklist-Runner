#!/usr/bin/env node
const { run, DEFAULTS } = require('./lib/runner');

const args = process.argv.slice(2);
const opts = {};
for (let i = 0; i < args.length; i++) {
	const a = args[i];
	const next = () => args[++i];
	if (a === '--url') opts.url = next();
	else if (a === '--full') opts.full = true;
	else if (a === '--project') opts.project = next();
	else if (a === '--external') opts.external = true;
	else if (a === '--w3c') opts.w3c = true;
	else if (a === '--no-prod-build') opts.prodBuild = false;
	else if (a === '--max') opts.maxPages = parseInt(next(), 10);
	else if (a === '--redesign') opts.redesign = true;
	else if (a === '--live') {
		opts.live = next();
		opts.redesign = true;
	} else if (a === '--cob') {
		opts.cob = next();
		opts.redesign = true;
	} else if (a === '--pagespeed') opts.pagespeed = true;
	else if (a === '--pagespeed-pages') {
		opts.pagespeed = true;
		opts.psPages = next();
	} else if (a === '--pagespeed-engine') {
		opts.pagespeed = true;
		opts.psEngine = next();
	} else if (a === '--pagespeed-key') {
		opts.pagespeed = true;
		opts.psKey = next();
	} else if (a === '--help' || a === '-h') {
		console.log(`Usage: node run.js [options]

  --url <link>       Page to check (default ${DEFAULTS.url})
  --full             Crawl and check the full site from that link
  --project <path>   Jekyll project folder (default: detected from the link)
  --external         Also check external links
  --w3c              Validate HTML with validator.w3.org (sends page HTML to W3C)
  --no-prod-build    Skip the production build test (JEKYLL_ENV=production)
  --max <n>         Max pages in full-site mode (default ${DEFAULTS.maxPages})
  --redesign         Compare with the live site and the COB folder
  --live <link>      Live/old site link for redesign mode (default ${DEFAULTS.live})
  --cob <folder>     COB folder for redesign mode (default ${DEFAULTS.cob})
  --pagespeed        Also run Google PageSpeed / Lighthouse (mobile + desktop)
  --pagespeed-pages <home|key|all>  Full site: landing page only (default), key pages (home + one per layout) or all
  --pagespeed-engine <auto|local|psi>  local = Lighthouse on this PC, psi = Google API (needs a key)
  --pagespeed-key <key>         Google PageSpeed API key (or PAGESPEED_API_KEY / config "pagespeedKey")`);
		process.exit(0);
	}
}

const { runPageSpeedForRun } = require('./lib/pagespeed');
const { buildStatus } = require('./lib/checklist-status');
const { siteQaPdf } = require('./lib/pdf-report');
run(opts, (m) => console.log(m))
	.then(async (r) => {
		let ps = null;
		if (opts.pagespeed) {
			console.log('\nPageSpeed');
			ps = await runPageSpeedForRun(r, opts, (m) => console.log(m));
		}
		const st = buildStatus({ dir: r.files.dir, project: r.project });
		let pdf = '';
		try {
			pdf = await siteQaPdf(r.files.dir);
		} catch (e) {
			console.log('PDF report failed: ' + e.message);
		}
		let resultsPage = '';
		try {
			resultsPage = require('./lib/results-page').writeResultsPage(r.files.dir);
		} catch (e) {
			console.log('Results page failed: ' + e.message);
		}
		const counts = Object.entries(st.count).filter(([, v]) => v).map(([k, v]) => k + ' ' + v).join(', ');
		console.log('\n' + r.files.fails + ' failures, ' + r.files.warns + ' warnings, ' + r.files.passed + ' rules passed');
		if (resultsPage) console.log('Results:    ' + resultsPage + '  (start here)');
		console.log('Report:     ' + r.files.html);
		console.log('Checklist:  ' + st.files.html + '  (' + st.verdict + ': ' + counts + ')');
		console.log('Fix prompt: ' + r.files.prompt);
		if (pdf) console.log('PDF:        ' + pdf);
		if (ps) console.log('PageSpeed:  ' + ps.files.html + '  (' + ps.files.fails + ' below target, ' + ps.files.nv + ' not verified)');
	})
	.catch((e) => {
		console.error('Error: ' + e.message);
		process.exit(1);
	});
