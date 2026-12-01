#!/usr/bin/env node
// Downloadable PDF reports.
const path = require('path');
const fs = require('fs');
const { siteQaPdf, legalPdf } = require('./lib/pdf-report');

const HELP = `Usage:
  node pdf-report.js --site <report folder> [--out file.pdf]
      Site QA report (PDF) from a checklist runner run: verdict, fixes, warnings,
      client items, PageSpeed, live comparison and the checklist status table.
      The runner makes this automatically after every run (site-qa-report.pdf).

  node pdf-report.js --legal <legal-findings.json> [--out file.pdf]
      Legal content audit (PDF) from the findings file the AI agent writes during
      the legal review (format: ai-workflow/legal-findings.template.json).

Company name and logo on the reports: "report": { "company": "...", "logo": "path/to/logo.png" }
in checklist.config.json (optional).`;

const args = process.argv.slice(2);
const get = (k) => {
	const i = args.indexOf(k);
	return i >= 0 ? args[i + 1] : undefined;
};
if (!args.length || args.includes('--help')) {
	console.log(HELP);
	process.exit(0);
}
const job = get('--site') ? siteQaPdf(path.resolve(get('--site')), get('--out')) : get('--legal') ? legalPdf(path.resolve(get('--legal')), get('--out')) : null;
if (!job) {
	console.log(HELP);
	process.exit(1);
}
job
	.then((f) => console.log('PDF: ' + f + ' (' + Math.round(fs.statSync(f).size / 1024) + ' KB)'))
	.catch((e) => {
		console.error('Error: ' + e.message);
		process.exit(1);
	});
