// Where the checklist runs: on a team PC (local Chrome, reports in ./reports) or hosted on
// Vercel (serverless Chrome from @sparticuz/chromium, reports in the temp folder).
const os = require('os');
const path = require('path');

// HOSTED=1 forces hosted mode (for testing it on a PC); Vercel sets VERCEL=1 automatically.
const HOSTED = !!(process.env.HOSTED || process.env.VERCEL);
const SERVERLESS = HOSTED && process.platform === 'linux';

const REPORTS_DIR = process.env.REPORTS_DIR || (SERVERLESS ? path.join(os.tmpdir(), 'checklist-reports') : path.join(__dirname, '..', 'reports'));

async function launchBrowser() {
	const { chromium } = require('playwright-core');
	if (SERVERLESS) {
		// @sparticuz/chromium is an ES module, so it must be loaded with import(), not require().
		const mod = await import('@sparticuz/chromium');
		const sparticuz = mod.default || mod;
		return chromium.launch({ executablePath: await sparticuz.executablePath(), args: sparticuz.args, headless: true });
	}
	const { findBrowser } = require('./runner');
	const exe = findBrowser();
	if (!exe) throw new Error('Chrome or Edge not found. Install Google Chrome.');
	return chromium.launch({ executablePath: exe, headless: true });
}

module.exports = { HOSTED, SERVERLESS, REPORTS_DIR, launchBrowser };
