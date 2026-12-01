const fs = require('fs');
const path = require('path');

const STANDARDS_FILE = path.join(__dirname, '..', '..', 'PROJECT-STANDARDS.md');

function loadStandards(file = STANDARDS_FILE) {
	const text = fs.readFileSync(file, 'utf8');
	const rules = {};
	let section = '';
	for (const line of text.split(/\r?\n/)) {
		const h = line.match(/^##\s+\d+\.\s+(.*)$/);
		if (h) {
			section = h[1].trim();
			continue;
		}
		const m = line.match(/^\|\s*([A-Z0-9]+-\d+)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*$/);
		if (!m) continue;
		rules[m[1]] = {
			id: m[1],
			section,
			rule: m[2].replace(/\*\*/g, ''),
			check: m[3],
			auto: /AUTO/.test(m[3]),
			na: /N\/A/i.test(m[3]) && !/AUTO|MANUAL/.test(m[3]),
			legalOnly: /legal sites only/i.test(m[3]),
		};
	}
	return { file, rules };
}

module.exports = { loadStandards, STANDARDS_FILE };
