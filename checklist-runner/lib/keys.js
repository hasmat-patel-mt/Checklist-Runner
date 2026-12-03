// API keys typed in the chat's popup. On a PC they are saved to the git-ignored .env file.
// Online they are never saved: the browser sends the developer's own key with each question.
const fs = require('fs');
const path = require('path');
const { PROVIDERS } = require('./ai-review');

const FILE = path.join(__dirname, '..', '.env');

// Returns what is wrong with a key, or ''. Only letters, digits, - _ . so a key can never add a
// line to .env. An Anthropic key is never sent to Google, or the other way round.
function keyProblem(provider, key) {
	if (!Object.prototype.hasOwnProperty.call(PROVIDERS, provider)) return 'Unknown AI.';
	if (typeof key !== 'string' || !/^[A-Za-z0-9_.-]{20,300}$/.test(key)) return 'That does not look like an API key.';
	if (provider === 'claude' && !key.startsWith('sk-ant-')) return 'A Claude key starts with sk-ant-.';
	if (provider === 'gemini' && key.startsWith('sk-')) return 'That is not a Gemini key.';
	return '';
}

function saveKey(provider, key, file = FILE) {
	const problem = keyProblem(provider, key);
	if (problem) throw new Error(problem);
	const name = PROVIDERS[provider].env;
	let text = '';
	try {
		text = fs.readFileSync(file, 'utf8');
	} catch (e) {
		if (e.code !== 'ENOENT') throw new Error('Could not read .env.');
	}
	const lines = text.split(/\r?\n/).filter((l) => !new RegExp('^\\s*(export\\s+)?' + name + '\\s*=').test(l));
	while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
	lines.push(name + '=' + key);
	try {
		fs.writeFileSync(file, lines.join('\n') + '\n', { mode: 0o600 });
	} catch (e) {
		throw new Error('Could not write .env.');
	}
	process.env[name] = key;
}

module.exports = { keyProblem, saveKey };
