const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { digits, normalizeUrl } = require('./page-checks');

function unzipEntry(buf, wanted) {
	let eocd = -1;
	for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
		if (buf.readUInt32LE(i) === 0x06054b50) {
			eocd = i;
			break;
		}
	}
	if (eocd < 0) return null;
	const count = buf.readUInt16LE(eocd + 10);
	let p = buf.readUInt32LE(eocd + 16);
	for (let n = 0; n < count; n++) {
		const method = buf.readUInt16LE(p + 10);
		const csize = buf.readUInt32LE(p + 20);
		const nameLen = buf.readUInt16LE(p + 28);
		const extraLen = buf.readUInt16LE(p + 30);
		const commentLen = buf.readUInt16LE(p + 32);
		const local = buf.readUInt32LE(p + 42);
		const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
		if (name === wanted) {
			const lNameLen = buf.readUInt16LE(local + 26);
			const lExtraLen = buf.readUInt16LE(local + 28);
			const start = local + 30 + lNameLen + lExtraLen;
			const data = buf.subarray(start, start + csize);
			return method === 0 ? data : zlib.inflateRawSync(data);
		}
		p += 46 + nameLen + extraLen + commentLen;
	}
	return null;
}

function decodeXmlText(s) {
	return s
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'")
		.replace(/&amp;/g, '&');
}

async function pdfText(file) {
	const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
	const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0, useSystemFonts: true }).promise;
	let text = '';
	for (let i = 1; i <= doc.numPages; i++) {
		const page = await doc.getPage(i);
		let last = null;
		for (const it of (await page.getTextContent()).items) {
			if (last !== null && Math.abs(it.transform[5] - last) > 2) text += '\n';
			text += it.str + ' ';
			last = it.transform[5];
		}
		for (const a of await page.getAnnotations()) {
			if (a.fieldValue && typeof a.fieldValue === 'string') text += '\n' + (a.alternativeText || a.fieldName || '') + ': ' + a.fieldValue;
		}
		text += '\n';
	}
	return text;
}

async function readCob(folder, log) {
	const out = { files: [], text: '', skipped: [] };
	if (!folder || !fs.existsSync(folder)) return out;
	for (const name of fs.readdirSync(folder)) {
		const full = path.join(folder, name);
		if (fs.statSync(full).isDirectory() || name.startsWith('~$') || /^readme/i.test(name)) continue;
		let text = '';
		try {
			if (/\.(txt|md|csv)$/i.test(name)) text = fs.readFileSync(full, 'utf8');
			else if (/\.html?$/i.test(name)) text = fs.readFileSync(full, 'utf8').replace(/<[^>]+>/g, ' ');
			else if (/\.docx$/i.test(name)) {
				const xml = unzipEntry(fs.readFileSync(full), 'word/document.xml');
				if (xml) text = decodeXmlText(xml.toString('utf8').replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, ' ').replace(/<[^>]+>/g, ''));
			} else if (/\.pdf$/i.test(name)) {
				text = await pdfText(full);
				if (text.replace(/\s+/g, '').length < 40) {
					out.skipped.push(name + ' (scanned PDF with no readable text; save it as .docx or .txt)');
					continue;
				}
			} else {
				out.skipped.push(name);
				continue;
			}
		} catch (e) {
			out.skipped.push(name + ' (' + e.message + ')');
			continue;
		}
		out.files.push(name);
		out.text += '\n' + text;
	}
	log('COB: read ' + out.files.length + ' file(s)' + (out.skipped.length ? ', skipped ' + out.skipped.join(', ') : ''));
	return out;
}

function extractContacts(text) {
	const phones = [...new Set((text.match(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/g) || []).map(digits))];
	const emails = [...new Set((text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) || []).map((e) => e.toLowerCase()))];
	const STREET = '(?:Road|Rd|Street|St|Avenue|Ave|Drive|Dr|Lane|Ln|Boulevard|Blvd|Way|Court|Ct|Pike|Highway|Hwy|Parkway|Pkwy|Place|Pl|Circle|Cir|Terrace|Ter|Trail|Trl|Square|Sq|Route|Rte|Suite|Ste)';
	const found = text.match(new RegExp("\\d{1,6}\\s+[A-Za-z0-9.' ]{2,40}\\b" + STREET + '\\b\\.?[^\\n]{0,60}?\\b[A-Z]{2}\\b(?:\\s+\\d{5}(?:-\\d{4})?)?', 'g')) || [];
	const addresses = [...new Set(found.map((a) => a.replace(/\s+/g, ' ').trim()))];
	const field = (re) => {
		const m = text.match(re);
		return m ? m[1].replace(/\s+/g, ' ').trim() : '';
	};
	const website = field(/(?:Website URL|Current Website|Website|Domain)\s*:\s*(https?:\/\/[^\s|]+)/i);
	const clientName = field(/(?:Client Name|Business Name|Company Name|Firm Name)\s*:\s*([^\n|]{2,80})/i);
	return { phones, emails, addresses, website, clientName };
}

const norm = (s) =>
	(s || '')
		.toLowerCase()
		.replace(/[’‘]/g, "'")
		.replace(/[“”]/g, '"')
		.replace(/[^a-z0-9' ]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

function readRedirects(root) {
	const file = path.join(root, 'vercel.json');
	const map = [];
	if (!fs.existsSync(file)) return map;
	try {
		const j = JSON.parse(fs.readFileSync(file, 'utf8'));
		for (const r of j.redirects || []) map.push({ source: r.source.replace(/\/$/, '') || '/', destination: r.destination });
	} catch (e) {}
	return map;
}

async function fetchText(url) {
	try {
		const r = await fetch(url, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (checklist-runner)' } });
		return r.ok ? await r.text() : null;
	} catch (e) {
		return null;
	}
}

// <loc> values, with or without <![CDATA[ ]]> (WordPress / All in One SEO sitemaps use CDATA).
const locsOf = (xml) => [...xml.matchAll(/<(url|sitemap)>\s*<loc>\s*(?:<!\[CDATA\[)?\s*([^<\s\]]+)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => decodeXmlText(m[2]));

async function liveSitemapUrls(liveUrl, log) {
	const origin = new URL(liveUrl).origin;
	let found = await readSitemaps(origin, (u) => u);
	if (!found.size) {
		// The live site blocks automated requests (e.g. Cloudflare): use the Wayback Machine copy.
		found = await readSitemaps(origin, (u) => 'https://web.archive.org/web/2id_/' + u);
		if (found.size) log('Live sitemap blocked; using the Wayback Machine copy');
	}
	log('Live: ' + found.size + ' URL(s) found in the live sitemap');
	return [...found].map(([url, source]) => ({ url, source }));
}

async function readSitemaps(origin, via) {
	const found = new Map();
	const queue = ['/sitemap.xml', '/sitemap_index.xml', '/wp-sitemap.xml', '/page-sitemap.xml'].map((p) => origin + p);
	const seen = new Set();
	while (queue.length && seen.size < 40) {
		const u = queue.shift();
		if (seen.has(u)) continue;
		seen.add(u);
		const xml = await fetchText(via(u));
		if (!xml || !/<(urlset|sitemapindex)/i.test(xml)) continue;
		const locs = locsOf(xml);
		if (/<sitemapindex/i.test(xml)) locs.filter((l) => !/(image|attachment|media|tag|author|format|product_tag)[-_]?sitemap|sitemap[-_]?(image|attachment|media|tag|author)/i.test(l)).forEach((l) => queue.push(l));
		else
			locs
				.filter((l) => !/\.(jpe?g|png|gif|webp|svg|pdf|mp4|zip)(\?|$)/i.test(l) && !/\/(tag|author|feed|attachment)\//i.test(l))
				.forEach((l) => {
					const key = l.replace(/^http:/, 'https:');
					if (!found.has(key)) found.set(key, u.split('/').pop());
				});
		if (found.size && u.endsWith('/sitemap.xml') && !/<sitemapindex/i.test(xml)) break;
	}
	return found;
}

async function runRedesign({ cobOnly, root, cobFolder, liveUrl, devOrigin, phone, pages, context, add, log }) {
	const summary = { cobFiles: [], live: liveUrl || '', contacts: null };
	const allDevText = pages.map((p) => p.mainText + ' ' + p.footerText).join(' ');

	const cob = await readCob(cobFolder, log);
	summary.cobFiles = cob.files;
	if (cobFolder && !cob.files.length) {
		add('CNT-08', 'warn', cobFolder, 'No readable COB file found' + (cob.skipped.length ? ' (skipped: ' + cob.skipped.join(', ') + ')' : ''), 'Put the COB in this folder as .pdf, .docx, .txt or .md.');
	}
	if (cob.files.length) {
		const c = extractContacts(cob.text);
		summary.contacts = c;
		if (!liveUrl && c.website && !cobOnly) {
			liveUrl = c.website;
			summary.live = liveUrl;
			log('Live site link taken from the COB: ' + liveUrl);
		}
		const sitePhone = digits(phone);
		if (c.phones.length && sitePhone && !c.phones.some((p) => p === sitePhone || p.endsWith(sitePhone) || sitePhone.endsWith(p))) {
			add('CNT-08', 'fail', '_config.yml', 'Site phone ' + phone + ' is not in the COB (COB has: ' + c.phones.join(', ') + ')', 'Confirm the number with the COB and Google My Business, then update _config.yml and every tel: link.');
		}
		const siteDigits = digits(allDevText.replace(/\D+/g, ' '));
		for (const p of c.phones) {
			const pretty = p.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
			if (!allDevText.replace(/\D/g, '').includes(p)) add('CNT-08', 'warn', 'COB', 'COB phone ' + pretty + ' does not appear on the checked pages', 'Check whether this number should be on the site (main line, fax, events…).');
		}
		const devNorm = norm(allDevText);
		for (const e of c.emails) {
			if (!devNorm.includes(norm(e))) add('CNT-08', 'warn', 'COB', 'COB email ' + e + ' does not appear on the checked pages', 'Add it where the COB asks for it (contact page/footer).');
		}
		for (const a of c.addresses) {
			const street = norm(a.split(',')[0]);
			if (!devNorm.includes(street)) add('CON-04', 'fail', 'COB', 'COB address "' + a + '" not found on the checked pages', 'Add/correct the address (cross-check Google My Business).');
		}
		void siteDigits;
	}

	if (!liveUrl || cobOnly) return summary;
	const liveOrigin = new URL(liveUrl).origin;
	const redirects = readRedirects(root);
	const devPaths = new Set(pages.map((p) => new URL(p.url).pathname.replace(/\/$/, '') || '/'));

	const liveUrls = await liveSitemapUrls(liveUrl, log);
	if (!liveUrls.length) add('CNT-07', 'warn', liveOrigin, 'Could not read a sitemap on the live site', 'Compare pages manually or give the live sitemap URL.');
	const toCheck = [];
	const seenPaths = new Set();
	for (const { url: lu, source } of liveUrls) {
		let p;
		try {
			p = decodeURI(new URL(lu).pathname).replace(/\/$/, '') || '/';
		} catch (e) {
			continue;
		}
		if (seenPaths.has(p) || devPaths.has(p)) continue;
		seenPaths.add(p);
		if (redirects.some((r) => r.source === p || r.source === p + '/' || (r.source.includes(':') && new RegExp('^' + r.source.replace(/:[\w]+\*?/g, '.*') + '$').test(p)))) continue;
		toCheck.push({ lu, p, source });
	}
	log('Live: checking ' + toCheck.length + ' live page(s) against the dev site');
	const missingPages = [];
	for (let i = 0; i < toCheck.length; i += 12) {
		await Promise.all(
			toCheck.slice(i, i + 12).map(async (item) => {
				let ok = false;
				try {
					const r = await fetch(devOrigin + item.p + (item.p === '/' || /\.\w+$/.test(item.p) ? '' : '/'), { redirect: 'manual' });
					ok = r.status < 400;
				} catch (e) {}
				if (!ok) missingPages.push(item);
			}),
		);
	}
	summary.missingPages = missingPages.map((m) => m.lu);
	const bySource = new Map();
	for (const m of missingPages) {
		if (!bySource.has(m.source)) bySource.set(m.source, []);
		bySource.get(m.source).push(m);
	}
	for (const [source, list] of bySource) {
		if (list.length <= 25 || /page/i.test(source)) {
			for (const { lu, p } of list) {
				add('CNT-07', 'fail', lu, 'Live page has no dev page and no 301 redirect in vercel.json (from ' + source + ')', 'Build the page, or add a redirect { "source": "' + p + '", "destination": "/new-path/", "permanent": true }.');
			}
		} else {
			add(
				'CNT-07',
				'fail',
				liveOrigin + '/' + source,
				list.length + ' live URLs from ' + source + ' have no dev page or redirect, e.g. ' + list.slice(0, 6).map((m) => m.p).join(', ') + ' (full list in results.json → redesign.missingPages)',
				'Decide with SEO: rebuild these, or add a pattern redirect in vercel.json (e.g. { "source": "/' + (list[0].p.split('/')[1] || 'old') + '/:path*", "destination": "/new-section/", "permanent": true }).',
			);
		}
	}

	const page = await context.newPage();
	const compared = [];
	const blocked = [];
	for (const dp of pages) {
		const devPath = new URL(dp.url).pathname.replace(/\/$/, '') || '/';
		const fromRedirect = redirects.find((r) => (r.destination.replace(/\/$/, '') || '/') === devPath);
		const livePath = fromRedirect ? fromRedirect.source : devPath;
		const lurl = liveOrigin + (livePath === '/' ? '/' : livePath + '/');
		let live;
		try {
			const resp = await page.goto(lurl, { waitUntil: 'domcontentloaded', timeout: 45000 });
			if (!resp || resp.status() >= 400) {
				blocked.push({ devPath, lurl, status: resp ? resp.status() : 0 });
				continue;
			}
			await page.waitForTimeout(800);
			live = await page.evaluate(() => {
				const t = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
				const socials = [...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => /\/\/([a-z]+\.)?(facebook|fb|instagram|twitter|x|linkedin|youtube|tiktok|pinterest|yelp)\.com\//i.test(h) && !/sharer|intent\/tweet|shareArticle/i.test(h));
				const main = document.querySelector('main, #main, .main, article, .entry-content, #content') || document.body;
				main.querySelectorAll('script,style,noscript,nav,header,footer,form').forEach((n) => n.remove());
				return {
					title: document.title,
					description: (document.querySelector('meta[name="description"]') || {}).content || '',
					h1: [...document.querySelectorAll('h1')].map(t),
					h2: [...document.querySelectorAll('h2')].map(t),
					text: t(main),
					pdfs: [...document.querySelectorAll('a[href$=".pdf" i]')].map((a) => a.href),
					socials,
				};
			});
		} catch (e) {
			blocked.push({ devPath, lurl, status: 0 });
			continue;
		}
		compared.push(devPath);
		log('Live compare: ' + lurl);
		const devH1 = dp.headings.filter((h) => h.level === 1).map((h) => h.text);
		live.h1 = live.h1.filter(Boolean);
		if (live.h1.length && devH1.length && norm(live.h1[0]) !== norm(devH1[0])) {
			add('HTML-03', 'warn', dp.url, 'h1 differs from live. Live: "' + live.h1[0].slice(0, 70) + '" · Dev: "' + devH1[0] + '"', 'Keep the live h1 unless the design changes it; if it changes, comment for SEO to review.');
		}
		if (devPath === '/') {
			const key = (u) => {
				try {
					const x = new URL(u);
					return x.hostname.replace(/^(www|m)\./, '').replace(/^fb\.com$/, 'facebook.com').replace(/^x\.com$/, 'twitter.com') + x.pathname.replace(/\/+$/, '').toLowerCase();
				} catch (e) {
					return u;
				}
			};
			const liveSoc = new Set(live.socials.map(key));
			const devSoc = new Set((dp.socials || []).map(key));
			for (const u of new Set(live.socials)) if (!devSoc.has(key(u))) add('CON-08', 'fail', dp.url, 'The old site links to ' + u + ' but the new site does not', 'Add this social link (or confirm with the client it is no longer used).');
			for (const u of new Set(dp.socials || [])) if (liveSoc.size && !liveSoc.has(key(u))) add('CON-08', 'warn', dp.url, 'Social link ' + u + ' is not the one on the old site', 'Confirm with the client this is the client\'s account.');
			if (norm(live.title) !== norm(dp.title)) add('SEO-04', 'warn', dp.url, 'Homepage title differs. Live: "' + live.title + '" · Dev: "' + dp.title + '"', 'Confirm the new homepage title tag with SEO.');
			if (norm(live.description) !== norm(dp.description)) add('SEO-04', 'warn', dp.url, 'Homepage description differs from live', 'Confirm the homepage description with SEO.');
		}
		const devNorm = norm(dp.mainText);
		const sentences = live.text
			.split(/(?<=[.!?])\s+/)
			.map((s) => s.trim())
			.filter((s) => s.split(' ').length >= 8);
		const missing = sentences.filter((s) => {
			const words = norm(s).split(' ');
			const probe = words.slice(0, Math.min(8, words.length)).join(' ');
			return !devNorm.includes(probe);
		});
		if (sentences.length && missing.length / sentences.length > 0.2) {
			add(
				'CNT-07',
				'warn',
				dp.url,
				missing.length + ' of ' + sentences.length + ' live sentences not found on dev (' + lurl + '). e.g. "' + missing.slice(0, 3).map((s) => s.slice(0, 90)).join('" · "') + '"',
				'Bring the missing live content over (or confirm the COB/design replaces it).',
			);
		}
		const devPdfNames = new Set(dp.pdfs.map((u) => u.split('/').pop().toLowerCase()));
		for (const pdf of live.pdfs) {
			if (!devPdfNames.has(pdf.split('/').pop().toLowerCase())) add('IMG-06', 'fail', dp.url, 'Live PDF not on dev: ' + pdf, 'Download it into assets and link it from the page.');
		}
	}
	await page.close();
	// Rules that need a live page we could not open did not run: never report them as passed.
	summary.notRun = {};
	const why = (b) => 'Live page could not be opened (' + (b.status ? 'HTTP ' + b.status : 'no response') + ', ' + b.lurl + '), e.g. bot protection. Use live-compare (Wayback / saved page) instead';
	const homeBlocked = blocked.find((b) => b.devPath === '/');
	if (homeBlocked && !compared.includes('/')) for (const id of ['HTML-03', 'SEO-04', 'CON-08']) summary.notRun[id] = why(homeBlocked);
	if (blocked.length && !compared.length) for (const id of ['HTML-03', 'IMG-06']) summary.notRun[id] = summary.notRun[id] || why(blocked[0]);
	summary.livePagesCompared = compared.length;
	summary.livePagesBlocked = blocked.length;
	return summary;
}

module.exports = { runRedesign, readCob, extractContacts, liveSitemapUrls };
