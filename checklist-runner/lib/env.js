// Loads checklist-runner/.env on a PC (git ignores it). Variables already set in Windows or in
// Vercel win. Online there is no file: keys come from Vercel's environment variables.
const path = require('path');

try {
	if (!process.env.VERCEL) process.loadEnvFile(path.join(__dirname, '..', '.env'));
} catch (e) {
	if (e.code !== 'ENOENT') console.warn('Could not read .env: ' + e.code);
}
