const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execSync } = require('child_process');

// Find a real Ruby. On Windows the "bundle" on PATH can be a broken Microsoft Store
// shortcut (WindowsApps), so prefer RubyInstaller's own ruby.exe and call its bundler directly.
function findRuby() {
	let cfg = {};
	try {
		cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'checklist.config.json'), 'utf8'));
	} catch (e) {}
	const candidates = [];
	if (process.env.RUBY_EXE) candidates.push(process.env.RUBY_EXE);
	if (cfg.ruby) candidates.push(typeof cfg.ruby === 'string' ? cfg.ruby : process.platform === 'win32' ? cfg.ruby.windows : cfg.ruby.mac);
	if (process.platform === 'win32') {
		try {
			for (const d of fs.readdirSync('C:/').filter((n) => /^Ruby[0-9]/i.test(n)).sort().reverse()) candidates.push(path.join('C:/', d, 'bin', 'ruby.exe'));
		} catch (e) {}
		try {
			for (const p of execSync('where ruby', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(String.fromCharCode(10))) if (p.trim() && !/WindowsApps/i.test(p)) candidates.push(p.trim());
		} catch (e) {}
	}
	const ruby = candidates.find((c) => c && fs.existsSync(c));
	if (!ruby) return null;
	const bundle = path.join(path.dirname(ruby), 'bundle');
	return { ruby, bundle: fs.existsSync(bundle) ? bundle : null };
}

function buildCommand(dest) {
	const r = findRuby();
	const tail = 'exec jekyll build --quiet -d "' + dest + '"';
	if (r && r.bundle) return { cmd: '"' + r.ruby + '" "' + r.bundle + '" ' + tail, label: r.ruby };
	if (r) return { cmd: '"' + r.ruby + '" -S bundle ' + tail, label: r.ruby };
	return { cmd: 'bundle ' + tail, label: 'bundle on PATH' };
}

function prodBuild(root, add, log) {
	return new Promise((resolve) => {
		if (!fs.existsSync(path.join(root, '_config.yml'))) return resolve(false);
		const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'checklist-prod-'));
		const { cmd, label } = buildCommand(dest);
		log('Production build: JEKYLL_ENV=production bundle exec jekyll build (Ruby: ' + label + ')');
		const env = Object.assign({}, process.env, { JEKYLL_ENV: 'production' });
		let out = '';
		let done = false;
		const finish = (code) => {
			if (done) return;
			done = true;
			clearTimeout(timer);
			fs.rm(dest, { recursive: true, force: true }, () => {});
			const clean = out.replace(/\x1b\[[0-9;]*m/g, '');
			const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
			if (code === 'missing') {
				add('CFG-07', 'warn', root, 'Could not start `bundle exec jekyll build` (Ruby/Bundler not found)', 'Install Ruby and run `bundle install` in the project, or test production mode by hand.');
			} else if (code === 'timeout') {
				add('CFG-07', 'fail', root, 'Production build did not finish in 5 minutes', 'Run `JEKYLL_ENV=production bundle exec jekyll build` and look for what hangs.');
			} else if (code !== 0) {
				const gems = lines.find((l) => /Could not find .* in locally installed gems|GemNotFound|run `bundle install`/i.test(l));
				if (gems) add('CFG-07', 'warn', root, 'Production build could not start: gems are not installed (' + gems.slice(0, 160) + ')', 'Run `bundle install` in the project, then run the checklist again.');
				else {
					const err = lines.filter((l) => /error|liquid|exception/i.test(l)).slice(0, 5);
					add('CFG-07', 'fail', root, 'Production build failed: ' + (err.join(' · ') || lines.slice(-3).join(' · ')).slice(0, 300), 'Fix the error, then run the build again.');
				}
			} else {
				// CFG-11: working files that should not be published (they end up on the live site)
				try {
					const found = [];
					const scan = (dir, depth) => {
						for (const name of fs.readdirSync(dir)) {
							const full = path.join(dir, name);
							const relp = path.relative(dest, full).replace(/\\/g, '/');
							const isDir = fs.statSync(full).isDirectory();
							if (isDir) {
								if (/^(audit|reports?|_ai-workflow|\.claude|node_modules|checklist)/i.test(name) || /audit-reports/i.test(name)) found.push(relp + '/');
								else if (depth < 2) scan(full, depth + 1);
							} else if (/^(readme.*|claude\.md|agents\.md|gemfile(\.lock)?|package(-lock)?\.json|.*\.(xlsx?|py|docx?|csv|log|sh|bat|psd|sketch|fig))$/i.test(name) || /^readme-.*\.md$/i.test(name)) found.push(relp);
						}
					};
					scan(dest, 0);
					if (found.length) add('CFG-11', 'fail', root, found.length + ' working file(s) would be published: ' + found.slice(0, 8).join(', ') + (found.length > 8 ? ' +' + (found.length - 8) + ' more' : ''), 'Add them to `exclude:` in _config.yml (or delete them), then build again.');
				} catch (e) {}
				for (const l of [...new Set(lines.filter((x) => /^(warning|deprecation|liquid warning)|\bwarning:/i.test(x)))].slice(0, 10)) {
					add('CFG-07', 'warn', root, 'Production build warning: ' + l.slice(0, 200), 'Check the warning; fix it if it affects the site.');
				}
			}
			resolve(true);
		};
		let child;
		try {
			child = spawn(cmd, { cwd: root, env, shell: true });
		} catch (e) {
			return finish('missing');
		}
		const timer = setTimeout(() => {
			child.kill();
			finish('timeout');
		}, 300000);
		child.stdout.on('data', (b) => (out += b));
		child.stderr.on('data', (b) => (out += b));
		child.on('error', () => finish('missing'));
		child.on('close', (code) => finish(code !== 0 && /not recognized as an internal|command not found|ruby: No such file/i.test(out) ? 'missing' : code));
	});
}

module.exports = { prodBuild };
