const FILE_EXT = /\.(pdf|jpe?g|png|gif|webp|svg|mp4|mov|zip|docx?|xlsx?|ico|xml|txt|css|js|woff2?)$/i;
const SPECIAL_PAGES = /\/(thank-you|privacy-policy|accessibility-statement|disclaimer|404)(\.html)?\/?$/i;
const SKIP_CRAWL = /^\/(admin|components)\//i;

function digits(s) {
	return (s || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
}

function samePhone(a, b) {
	if (!a || !b) return false;
	if (a === b) return true;
	return Math.min(a.length, b.length) >= 7 && (a.endsWith(b) || b.endsWith(a));
}

function normalizeUrl(href, base) {
	try {
		const u = new URL(href, base);
		u.hash = '';
		return u.toString();
	} catch (e) {
		return null;
	}
}

async function collectPage(page) {
	return page.evaluate(() => {
		const vis = (el) => {
			const s = getComputedStyle(el);
			if (s.display === 'none' || s.visibility === 'hidden') return false;
			const r = el.getBoundingClientRect();
			return r.width > 0 && r.height > 0;
		};
		const selectorOf = (el) => {
			const parts = [];
			let n = el;
			while (n && n.nodeType === 1 && parts.length < 4) {
				let p = n.tagName.toLowerCase();
				if (n.id) {
					parts.unshift(p + '#' + n.id);
					break;
				}
				const cls = [...n.classList].filter((c) => !/^(fade|is-|lazy|gsap)/.test(c)).slice(0, 2);
				if (cls.length) p += '.' + cls.join('.');
				parts.unshift(p);
				n = n.parentElement;
			}
			return parts.join(' > ');
		};
		const text = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();

		const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')]
			.filter((h) => !h.closest('[hidden]') && getComputedStyle(h).display !== 'none')
			.map((h) => ({
				level: +h.tagName[1],
				text: text(h).slice(0, 80),
				sel: selectorOf(h),
				transform: getComputedStyle(h).textTransform,
				inlineTransform: h.style.textTransform || '',
			}));

		const meta = (sel) => {
			const el = document.querySelector(sel);
			return el ? el.getAttribute('content') || el.getAttribute('href') || '' : null;
		};

		const links = [...document.querySelectorAll('a')].map((a) => ({
			raw: a.getAttribute('href'),
			href: a.href,
			text: text(a).slice(0, 60) || a.getAttribute('aria-label') || (a.querySelector('img') ? '[img] ' + (a.querySelector('img').alt || '') : ''),
			sel: selectorOf(a),
			isBtn: /btn|button/i.test(a.className) || a.getAttribute('role') === 'button',
			inFooter: !!a.closest('footer, .footer'),
			inCopyright: !!a.closest('.copyright'),
			inMain: !!a.closest('main'),
			visible: vis(a),
			hasName: !!(text(a) || a.getAttribute('aria-label') || a.getAttribute('title') || (a.querySelector('img') && a.querySelector('img').alt)),
			label: [a.getAttribute('aria-label'), a.getAttribute('title'), text(a), a.className, ...[...a.querySelectorAll('img,svg use,i,span')].map((n) => (n.getAttribute('alt') || '') + ' ' + (n.getAttribute('src') || '') + ' ' + (n.getAttribute('href') || '') + ' ' + (n.getAttribute('class') || ''))].join(' '),
			// Text right around the link (its own label + the nearest container), used to spot "Fax" numbers.
			near: ((a.closest('li, p, td, dd, div') || a.parentElement || a).textContent || '').replace(/\s+/g, ' ').trim().slice(0, 160) + ' ' + (a.className || '') + ' ' + ((a.parentElement && a.parentElement.className) || ''),
		}));

		const videos = [...document.querySelectorAll('video, iframe')]
			.map((v) => {
				const src = v.tagName === 'VIDEO' ? v.currentSrc || v.getAttribute('src') || (v.querySelector('source') || { src: '' }).src || v.getAttribute('data-src') || '' : v.src || v.getAttribute('data-src') || '';
				return { tag: v.tagName.toLowerCase(), src, title: v.getAttribute('title') || '', tracks: [...v.querySelectorAll('track')].map((t) => t.src), sel: selectorOf(v), background: v.tagName === 'VIDEO' && v.muted && v.autoplay && !v.controls };
			})
			.filter((v) => v.tag === 'video' || /youtube|youtu\.be|vimeo|wistia|loom|facebook\.com\/plugins\/video/i.test(v.src));

		const phoneRe = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/g;
		const loosePhones = [];
		const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) {
			const n = walker.currentNode;
			const p = n.parentElement;
			if (!p || p.closest('script,style,noscript,a[href^="tel:"]')) continue;
			const m = n.textContent.match(phoneRe);
			if (m && vis(p)) m.forEach((num) => loosePhones.push({ num, sel: selectorOf(p) }));
		}

		const vh = 900;
		const images = [...document.querySelectorAll('img')].map((img) => {
			const r = img.getBoundingClientRect();
			const top = r.top + window.scrollY;
			const pic = img.closest('picture');
			return {
				src: img.getAttribute('data-src') || img.getAttribute('src') || '',
				alt: img.getAttribute('alt'),
				hidden: img.getAttribute('aria-hidden') === 'true' || img.getAttribute('role') === 'presentation',
				belowFold: top > vh,
				lazy: img.classList.contains('lazyload') || img.classList.contains('lazyloaded') || img.classList.contains('lazyloading') || img.hasAttribute('data-src') || img.loading === 'lazy',
				mobileSource: !!(pic && pic.querySelector('source[media]')),
				big: r.width >= 400,
				sel: selectorOf(img),
				isLogo: /logo/i.test(img.className + ' ' + (img.getAttribute('src') || '') + ' ' + (img.getAttribute('data-src') || '')),
			};
		});

		const forms = [...document.querySelectorAll('form')].map((f) => {
			const fields = [...f.querySelectorAll('input,select,textarea')].filter((i) => !['hidden', 'submit', 'button'].includes(i.type));
			const phone = fields.find((i) => i.type === 'tel' || /phone/i.test(i.name + ' ' + i.id));
			return {
				sel: selectorOf(f),
				hasPhone: !!phone,
				phoneRequired: !!(phone && (phone.required || phone.getAttribute('aria-required') === 'true')),
				badNames: fields
					.map((i) => i.name)
					.filter((n) => n && !/^(g-recaptcha|h-captcha|_|bot|form-name|cf-turnstile)/i.test(n) && !/^[A-Z]/.test(n)),
				unlabeled: fields
					.filter((i) => !(i.id && document.querySelector('label[for="' + i.id + '"]')) && !i.closest('label') && !i.getAttribute('aria-label') && !i.getAttribute('aria-labelledby'))
					.map((i) => i.name || i.id || i.type),
			};
		});

		const contactBtns = [...document.querySelectorAll('main a, main .btn, main button, main form')]
			.filter((el) => {
				if (!vis(el)) return false;
				if (el.tagName === 'FORM') return true;
				if (el.tagName === 'A' && el.host && el.host !== location.host) return false;
				const isBtn = /btn|button/i.test(el.className) || el.tagName === 'BUTTON';
				const isContactLink = el.tagName === 'A' && /\/contact/i.test(el.pathname || '');
				return (isBtn && /contact|schedule|get in touch|send us/i.test(text(el))) || (isContactLink && isBtn);
			})
			.map((el) => ({ sel: selectorOf(el), text: text(el).slice(0, 40) }));

		const parseColor = (c) => {
			const m = c.match(/rgba?\(([^)]+)\)/);
			if (!m) return null;
			const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
			return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
		};
		const lum = ({ r, g, b }) => {
			const f = (v) => {
				v /= 255;
				return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
			};
			return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
		};
		const bgOf = (el) => {
			let n = el;
			while (n && n.nodeType === 1) {
				const s = getComputedStyle(n);
				if (s.backgroundImage && s.backgroundImage !== 'none') return null;
				if (n.tagName === 'VIDEO' || n.tagName === 'IMG') return null;
				const c = parseColor(s.backgroundColor);
				if (c && c.a > 0.9) return c;
				n = n.parentElement;
			}
			return { r: 255, g: 255, b: 255, a: 1, assumed: true };
		};
		let painterList = null;
		const painters = () => {
			if (painterList) return painterList;
			const hasPaint = (cs) => (cs.backgroundImage && cs.backgroundImage !== 'none') || ((parseColor(cs.backgroundColor) || { a: 0 }).a > 0.05 && cs.content !== 'none');
			painterList = [...document.querySelectorAll('body *')].filter((n) => {
				if (/^(IMG|VIDEO|CANVAS|IFRAME|PICTURE)$/.test(n.tagName)) return true;
				const cs = getComputedStyle(n);
				if (cs.display === 'none' || cs.visibility === 'hidden') return false;
				if (cs.backgroundImage && cs.backgroundImage !== 'none') return true;
				const own = parseColor(cs.backgroundColor);
				if (own && own.a > 0.05 && /absolute|fixed|sticky/.test(cs.position)) return true;
				return hasPaint(getComputedStyle(n, '::before')) || hasPaint(getComputedStyle(n, '::after'));
			});
			return painterList;
		};
		const overImage = (el, fg, need) => {
			const r = el.getBoundingClientRect();
			const pts = [
				[r.left + r.width / 2, r.top + r.height / 2],
				[r.left + 2, r.top + 2],
			];
			for (const [x, y] of pts) {
				if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
				for (const pEl of painters()) {
					if (pEl === el || el.contains(pEl) || pEl.contains(el)) continue;
					const pr = pEl.getBoundingClientRect();
					if (pr.width > 0 && pr.height > 0 && x >= pr.left && x <= pr.right && y >= pr.top && y <= pr.bottom) return true;
				}
				for (const under of document.elementsFromPoint(x, y)) {
					if (/^(IMG|VIDEO|PICTURE|CANVAS|IFRAME)$/.test(under.tagName)) return true;
					const us = getComputedStyle(under);
					if (us.backgroundImage && us.backgroundImage !== 'none') return true;
					const uc = parseColor(us.backgroundColor);
					if (uc && uc.a > 0.05 && uc.a <= 0.9) return true;
					if (uc && uc.a > 0.9) {
						const a = lum(fg), b = lum(uc);
						if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= need) return true;
						break;
					}
					for (const pseudo of ['::before', '::after']) {
						const ps = getComputedStyle(under, pseudo);
						if (ps.backgroundImage && ps.backgroundImage !== 'none') return true;
					}
				}
			}
			let n = el;
			while (n && n.nodeType === 1) {
				if (n.querySelector(':scope > img, :scope > picture, :scope > video')) return true;
				n = n.parentElement;
			}
			return false;
		};
		const contrast = [];
		const seenC = new Set();
		document.querySelectorAll('body *').forEach((el) => {
			if (!vis(el) || el.closest('svg,script,style')) return;
			const own = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim().length > 1);
			if (!own) return;
			const s = getComputedStyle(el);
			if (parseFloat(s.opacity) < 0.95) return;
			const fg = parseColor(s.color);
			const bg = bgOf(el);
			if (!fg || !bg) return;
			if (fg.a < 1) {
				fg.r = fg.r * fg.a + bg.r * (1 - fg.a);
				fg.g = fg.g * fg.a + bg.g * (1 - fg.a);
				fg.b = fg.b * fg.a + bg.b * (1 - fg.a);
			}
			const l1 = lum(fg), l2 = lum(bg);
			const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
			const size = parseFloat(s.fontSize);
			const bold = parseInt(s.fontWeight, 10) >= 700;
			const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5;
			if (el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"]')) return;
			if (ratio < need && !(bg.assumed && ratio < 1.6)) {
				const r = el.getBoundingClientRect();
				el.scrollIntoView({ block: 'center' });
				const under = overImage(el, fg, need);
				window.scrollTo(0, 0);
				if (under) return;
				void r;
				const hex = '#' + [fg.r, fg.g, fg.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
				const key = hex + '|' + selectorOf(el);
				if (seenC.has(key)) return;
				seenC.add(key);
				contrast.push({ sel: selectorOf(el), text: text(el).slice(0, 40), ratio: Math.round(ratio * 100) / 100, need, color: hex, decorative: size >= 48 });
			}
		});

		const testimonials = [...document.querySelectorAll('[class*="testimonial"] blockquote, [class*="testimonial"] [class*="text"], [class*="testimonial"] [class*="quote"], [class*="review"] [class*="text"]')]
			.map((el) => text(el))
			.filter((t) => t.length > 30);

		const footer = document.querySelector('footer, .footer');
		const bodyText = text(document.body);
		const main = document.querySelector('main') || document.body;

		return {
			title: document.title,
			description: meta('meta[name="description"]'),
			ogImage: meta('meta[property="og:image"]'),
			themeColor: meta('meta[name="theme-color"]'),
			favicon: !!document.querySelector('link[rel~="icon"]'),
			headings,
			links,
			loosePhones,
			images,
			forms,
			contactBtns,
			contrast: contrast.slice(0, 40),
			testimonials,
			footerText: footer ? text(footer) : '',
			lorem: /lorem ipsum|dolor sit amet/i.test(bodyText),
			// Template placeholders (statute "XX-XX-XXX", "Section XX") and text cut off with [...] / […]
			placeholders: (text(main).match(/\b(?:X{2,3}-X{2,3}(?:-X{2,4})?|Section XX\b|\[(?:insert|add|client|name|city|phone)[^\]]{0,30}\])/gi) || []).slice(0, 5),
			cutOff: (text(main).match(/.{0,70}\[\s*(?:\.\.\.|…)\s*\]/g) || []).slice(0, 5),
			mainText: text(main),
			pdfs: [...document.querySelectorAll('a[href$=".pdf" i]')].map((a) => a.href),
			videos,
		};
	});
}

const SOCIAL = [
	['Facebook', /(^|\.)(facebook|fb)\.com$/i, /facebook/i],
	['Instagram', /(^|\.)instagram\.com$/i, /instagram/i],
	['X / Twitter', /(^|\.)(twitter|x)\.com$/i, /twitter|x-twitter|\bx-logo/i],
	['LinkedIn', /(^|\.)linkedin\.com$/i, /linkedin/i],
	['YouTube', /(^|\.)(youtube\.com|youtu\.be)$/i, /youtube/i],
	['TikTok', /(^|\.)tiktok\.com$/i, /tiktok/i],
	['Pinterest', /(^|\.)pinterest\.[a-z.]+$/i, /pinterest/i],
	['Yelp', /(^|\.)yelp\.[a-z.]+$/i, /\byelp/i],
];

function socialOf(l) {
	let host = '';
	try {
		host = new URL(l.href).hostname;
	} catch (e) {}
	const byHost = SOCIAL.find((s) => host && s[1].test(host));
	const byLabel = SOCIAL.find((s) => s[2].test(l.label || ''));
	if (!byHost && !byLabel) return null;
	return { byHost: byHost && byHost[0], byLabel: byLabel && byLabel[0], host };
}

function checkSocial(l, s, url, origin, add) {
	const name = s.byLabel || s.byHost;
	const raw = (l.raw || '').trim();
	if (!raw || raw === '#' || /^javascript:/i.test(raw)) {
		add('CON-08', 'fail', url, name + ' link has no address (' + l.sel + ')', 'Link it to the client\'s ' + name + ' page (ask the client for the address).');
		return;
	}
	if (/sharer|share\?|intent\/tweet|shareArticle|pin\/create/i.test(l.href)) return;
	if (s.byLabel && !s.byHost) {
		add('CON-08', 'fail', url, name + ' icon links to ' + (l.href.startsWith(origin) ? 'this website' : s.host || l.href) + ' instead of ' + name + ': ' + l.raw, 'Link it to the client\'s ' + name + ' page.');
		return;
	}
	if (s.byLabel && s.byHost && s.byLabel !== s.byHost) {
		add('CON-08', 'fail', url, s.byLabel + ' icon links to ' + s.byHost + ': ' + l.href, 'Swap the links so each icon goes to the right network.');
		return;
	}
	let p = '/';
	try {
		p = new URL(l.href).pathname.replace(/\/+$/, '');
	} catch (e) {}
	if (!p || /^\/(home|login|index\.php)?$/i.test(p)) add('CON-08', 'fail', url, name + ' link goes to the ' + name + ' homepage, not the client\'s account: ' + l.href, 'Use the client\'s own ' + name + ' address.');
}

async function axeScan(page, url, add) {
	const SKIP = new Set(['color-contrast', 'image-alt', 'label', 'link-name']);
	try {
		await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
		const v = await page.evaluate(async () => {
			const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] });
			return r.violations.map((x) => ({ id: x.id, impact: x.impact, help: x.help, helpUrl: x.helpUrl, count: x.nodes.length, targets: x.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
		});
		for (const x of v) {
			if (SKIP.has(x.id)) continue;
			add('A11Y-01', x.impact === 'critical' || x.impact === 'serious' ? 'fail' : 'warn', url, x.help + ' (' + x.count + ' element' + (x.count > 1 ? 's' : '') + ', ' + (x.impact || 'minor') + '): ' + x.targets.join(' · '), 'See ' + x.helpUrl.replace(/\?.*$/, ''));
		}
	} catch (e) {
		add('A11Y-01', 'warn', url, 'Accessibility scan could not run: ' + String(e.message || e).split('\n')[0], 'Run WAVE on this page by hand.');
	}
}

async function checkPage(context, url, opts, add, log) {
	const page = await context.newPage();
	const consoleErrors = [];
	const badResponses = [];
	const fonts = [];
	page.on('console', (m) => {
		if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200));
	});
	page.on('pageerror', (e) => consoleErrors.push(String(e.message || e).slice(0, 200)));
	page.on('response', (r) => {
		const u = r.url();
		if (r.request().resourceType() === 'font') fonts.push(u);
		if (r.status() >= 400 && u.startsWith(opts.origin)) badResponses.push(r.status() + ' ' + u);
	});

	let status = 0;
	try {
		await page.setViewportSize({ width: 1440, height: 900 });
		const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
		status = resp ? resp.status() : 0;
	} catch (e) {
		add('HTML-08', 'fail', url, 'Page failed to load: ' + e.message.split('\n')[0], 'Check the page builds and the server is running.');
		await page.close();
		return null;
	}
	if (status >= 400) {
		add('HTML-08', 'fail', url, 'Page returned ' + status, 'Fix or redirect this URL.');
	}

	await page.evaluate(async () => {
		for (let y = 0; y < document.body.scrollHeight; y += 600) {
			window.scrollTo(0, y);
			await new Promise((r) => setTimeout(r, 60));
		}
		window.scrollTo(0, 0);
	});
	await page.waitForTimeout(1500);

	const d = await collectPage(page);
	const path = new URL(url).pathname;
	const isSpecial = SPECIAL_PAGES.test(path);

	const h1s = d.headings.filter((h) => h.level === 1);
	if (h1s.length !== 1) add('HTML-02', 'fail', url, 'Page has ' + h1s.length + ' <h1> elements' + (h1s.length ? ': ' + h1s.map((h) => '"' + h.text + '"').join(', ') : ''), 'Use exactly one h1.');
	if (d.headings.length && d.headings[0].level !== 1) add('HTML-02', 'fail', url, 'First heading is <h' + d.headings[0].level + '> "' + d.headings[0].text + '" (before the h1)', 'Make the h1 the first heading, or change the earlier heading to a <p>.');
	let prev = 0;
	for (const h of d.headings) {
		if (prev && h.level > prev + 1) add('HTML-02', 'fail', url, 'Heading jumps from h' + prev + ' to h' + h.level + ': "' + h.text + '" (' + h.sel + ')', 'Use the next heading level in order.');
		prev = h.level;
	}
	for (const h of d.headings) {
		if (/uppercase|capitalize/.test(h.transform) && !h.inlineTransform) add('CSS-06', 'fail', url, '<h' + h.level + '> "' + h.text + '" has text-transform: ' + h.transform + ' (' + h.sel + ')', 'Remove text-transform from the heading; type the text in the case you need (or use a <p> for eyebrow labels).');
	}

	const odd = /&#\d+;|&amp;|&hellip;|&quot;|&rsquo;|&nbsp;/i;
	if (!d.title || /need to add/i.test(d.title)) add('SEO-01', 'fail', url, 'Title tag missing or default', 'Set seo.titletag.');
	if (!d.description || /need to add/i.test(d.description)) add('SEO-01', 'fail', url, 'Meta description missing or default', 'Set seo.description.');
	if (odd.test(d.title)) add('SEO-02', 'fail', url, 'Title shows odd characters: ' + d.title, 'Use plain & and \' in seo.titletag.');
	if (d.description && odd.test(d.description)) add('SEO-02', 'fail', url, 'Description shows odd characters', 'Use plain & and \' in seo.description.');
	if (!d.favicon) add('SEO-09', 'fail', url, 'No favicon link', 'Add the favicon links in header-meta-include.html.');
	if (!d.ogImage) add('SEO-09', 'fail', url, 'No og:image', 'Add the social share image.');
	if (!d.themeColor || !/^#[0-9a-f]{3,8}$/i.test(d.themeColor)) add('SEO-09', 'fail', url, 'theme-color is `' + d.themeColor + '`', 'Set a real theme-color.');

	const phone = digits(opts.phone);
	const internal = [];
	const socials = [];
	for (const l of d.links) {
		const s = l.visible ? socialOf(l) : null;
		if (s) {
			socials.push(l);
			checkSocial(l, s, url, opts.origin, add);
			if (!(l.raw || '').trim() || l.raw.trim() === '#') continue;
		}
		if (l.raw === null) {
			if (l.visible) add('HTML-06', 'fail', url, '<a> without href: "' + l.text + '" (' + l.sel + ')', 'Add the real link.');
			continue;
		}
		if (l.raw.trim() === '' || l.raw.trim() === '#' || /^javascript:/i.test(l.raw)) {
			if (l.visible && (l.isBtn || l.inMain || l.inFooter)) add('HTML-06', 'fail', url, 'Link with href="' + l.raw + '": "' + l.text + '" (' + l.sel + ')', 'Add the real destination or use a <button>.');
			continue;
		}
		if (/findlaw/i.test(l.href)) add('SEO-10', 'fail', url, 'FindLaw link: ' + l.href, 'Remove it.');
		if (l.href.startsWith('tel:')) {
			const isFax = /\bfax\b/i.test(l.near) && !(phone && samePhone(digits(l.href), phone));
			if (isFax) {
				add('CON-09', 'fail', url, 'Fax number is a tel: link: ' + l.raw + ' (' + l.sel + ')', 'Show the fax number as plain text (e.g. <span>), not a tap-to-call link.');
				continue;
			}
			if (phone && !samePhone(digits(l.href), phone)) add('CON-01', 'fail', url, 'tel: link ' + l.raw + ' does not match ' + opts.phone, 'Use the confirmed number ' + opts.phone + '.');
			continue;
		}
		if (l.visible && !l.hasName) add('A11Y-03', 'fail', url, 'Link with no accessible text (' + l.sel + ')', 'Add text or aria-label.');
		if (l.href.startsWith(opts.origin)) {
			const u = new URL(l.href);
			if (/[A-Z]/.test(u.pathname)) add('HTML-07', 'fail', url, 'Uppercase in link: ' + u.pathname, 'Use lowercase URLs and add a 301 redirect for the old one.');
			internal.push({ href: normalizeUrl(l.href), text: l.text, sel: l.sel, isBtn: l.isBtn });
		} else if (/^https?:/.test(l.href)) {
			internal.push({ href: normalizeUrl(l.href), text: l.text, sel: l.sel, external: true });
		}
	}

	for (const p of d.loosePhones) {
		add('CON-02', 'fail', url, 'Phone "' + p.num + '" is not a tel: link (' + p.sel + ')', 'Wrap it in <a href="tel:' + phone + '">.');
		if (phone && !samePhone(digits(p.num), phone)) add('CON-01', 'fail', url, 'Phone "' + p.num + '" does not match ' + opts.phone, 'Use the confirmed number.');
	}
	if (phone && /\d{3}\D{0,2}\d{3}\D\d{4}/.test(d.title + ' ' + d.description)) {
		const m = (d.title + ' ' + d.description).match(/\(?\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}/);
		if (m && !samePhone(digits(m[0]), phone)) add('CON-01', 'fail', url, 'Phone in title/description ' + m[0] + ' does not match', 'Use ' + opts.phone + '.');
	}

	const footerLinks = d.links.filter((l) => l.inFooter);
	if (footerLinks.length) {
		if (!footerLinks.some((l) => /privacy/i.test(l.href))) add('CON-06', 'fail', url, 'Footer has no privacy policy link', 'Add it to the footer.');
		if (!d.links.some((l) => l.inCopyright && /accessibility/i.test(l.href))) add('CON-06', 'fail', url, 'Accessibility statement link is not in the copyright section', 'Move/add it to the .copyright area.');
		if (!opts.legal && footerLinks.some((l) => /disclaimer/i.test(l.href))) add('CON-06', 'fail', url, 'Footer links to the disclaimer on a non-legal site', 'Remove the disclaimer link from the footer.');
		const year = String(new Date().getFullYear());
		if (/copyright|©/i.test(d.footerText) && !d.footerText.includes(year)) add('CON-07', 'fail', url, 'Copyright does not show ' + year, 'Use the template year script.');
	}

	for (const f of d.forms) {
		if (!f.hasPhone) add('FRM-01', 'fail', url, 'Form has no phone field (' + f.sel + ')', 'Add a required phone input.');
		else if (!f.phoneRequired) add('FRM-01', 'fail', url, 'Phone field is not required (' + f.sel + ')', 'Add required to the phone input.');
		if (f.badNames.length) add('FRM-02', 'fail', url, 'Field names not capitalized: ' + f.badNames.join(', '), 'Use clean names like "Name", "Phone Number", "Email".');
		if (f.unlabeled.length) add('A11Y-03', 'fail', url, 'Form fields without labels: ' + f.unlabeled.join(', '), 'Add <label for> or aria-label.');
	}
	if (isSpecial && d.contactBtns.length) {
		add('FRM-04', 'fail', url, 'Contact form/button on a special page: ' + d.contactBtns.map((b) => b.text || b.sel).join(', '), 'Hide it with {% unless page.bodyClass == "disclaimer" %}.');
	}

	for (const img of d.images) {
		if (img.alt === null && !img.hidden) add('IMG-03', 'fail', url, 'Image without alt: ' + img.src.split('/').pop() + ' (' + img.sel + ')', 'Add descriptive alt text.');
		else if (img.alt !== null && !img.alt.trim() && !img.hidden) add('IMG-03', 'warn', url, 'Empty alt: ' + img.src.split('/').pop(), 'Add alt text unless the image is decorative.');
		if (img.belowFold && !img.lazy) add('IMG-01', 'fail', url, 'Below-the-fold image not lazyloaded: ' + img.src.split('/').pop(), 'Use class="lazyload" with data-src.');
		if (img.belowFold && img.big && !img.mobileSource && /\/(index\.html)?$/.test(path)) add('IMG-02', 'warn', url, 'No mobile image source: ' + img.src.split('/').pop(), 'Add a <picture> with a mobile <source>.');
		if (img.isLogo && /\.svg(\?|$)/i.test(img.src)) add('IMG-04', 'fail', url, 'Logo is SVG: ' + img.src, 'Use the .webp logo.');
	}
	for (const c of d.contrast) {
		add('CSS-09', c.decorative ? 'warn' : 'fail', url, (c.decorative ? 'Large display text — ' : '') + 'Contrast ' + c.ratio + ':1 (needs ' + c.need + ':1) for ' + c.color + ' "' + c.text + '" (' + c.sel + ')', 'Darken the text colour (muted text: $muted-font-color #6B6F76).');
	}
	const seenT = new Map();
	for (const t of d.testimonials) seenT.set(t, (seenT.get(t) || 0) + 1);
	for (const [t, n] of seenT) if (n > 1) add('CNT-02', 'fail', url, 'Testimonial repeated ' + n + '×: "' + t.slice(0, 60) + '…"', 'Replace repeats with unique testimonials (ask the client if needed).');
	if (d.lorem) add('HTML-05', 'fail', url, 'Lorem ipsum on the page', 'Replace with real content or ask the client.');
	for (const p of d.placeholders || []) add('HTML-05', 'fail', url, 'Placeholder text on the page: "' + p + '"', 'Replace it with the real value (e.g. the correct statute number), or remove the sentence.');
	for (const c of d.cutOff || []) add('HTML-05', 'warn', url, 'Text cut off with [...]: "…' + c.trim().slice(-90) + '"', 'Show the full text from the approved source (e.g. the full testimonial), or a proper "Read more" link.');
	for (const f of fonts) if (!/\.woff2?(\?|$)/i.test(f)) add('FNT-01', 'fail', url, 'Non-woff font loaded: ' + f, 'Use woff2/woff only.');
	for (const e of [...new Set(consoleErrors)]) add('PERF-03', 'fail', url, 'Console error: ' + e, 'Fix the script error.');
	for (const r of [...new Set(badResponses)]) add('HTML-08', 'fail', url, 'Asset/request failed: ' + r, 'Fix the path or remove the reference.');

	if (!opts.socialChecked) {
		opts.socialChecked = true;
		if (!socials.some((l) => l.inFooter)) add('CON-08', 'warn', url, 'No social media links found in the footer', 'Add the client\'s social links, or confirm with the client that there are none.');
	}

	for (const v of d.videos) {
		if (v.background) continue;
		let numbers = [];
		for (const t of v.tracks) {
			try {
				const txt = await (await fetch(t)).text();
				numbers = numbers.concat(txt.match(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/g) || []);
			} catch (e) {}
		}
		const wrongNum = numbers.filter((n) => phone && !samePhone(digits(n), phone));
		const name = (v.title ? '"' + v.title + '" ' : '') + (v.src.split('?')[0] || v.sel);
		if (wrongNum.length) add('CON-05', 'fail', url, 'Video ' + name + ' captions show ' + [...new Set(wrongNum)].join(', '), 'Ask the client for a corrected video; the confirmed number is ' + opts.phone + '.');
		else add('CON-05', 'warn', url, 'Video on this page: ' + name, 'Watch it and confirm any phone number shown or spoken is ' + opts.phone + '.');
	}

	await axeScan(page, url, add);

	for (const w of opts.widths) {
		await page.setViewportSize({ width: w, height: w < 768 ? 812 : 900 });
		await page.waitForTimeout(300);
		const o = await page.evaluate(() => {
			const vw = document.documentElement.clientWidth;
			const sw = document.documentElement.scrollWidth;
			if (sw <= vw + 1) return null;
			const wide = [...document.querySelectorAll('body *')]
				.filter((el) => el.getBoundingClientRect().right > vw + 1 && getComputedStyle(el).position !== 'fixed')
				.slice(-3)
				.map((el) => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
			return { sw, vw, wide };
		});
		if (o) add('CSS-10', 'fail', url, 'Horizontal scroll at ' + w + 'px (page ' + o.sw + 'px wide). Overflowing: ' + o.wide.join(', '), 'Find the element wider than the viewport (often a 100vw background or fixed width).');
		if (w < 768) {
			const hasTel = await page.evaluate(() =>
				[...document.querySelectorAll('a[href^="tel:"]')].some((a) => {
					const r = a.getBoundingClientRect();
					const s = getComputedStyle(a);
					return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && r.top < 160;
				}),
			);
			if (!hasTel && !opts.mobilePhoneChecked) {
				opts.mobilePhoneChecked = true;
				add('CON-03', 'fail', url, 'No visible phone (tel:) link in the mobile header at ' + w + 'px', 'Add a phone icon linked to tel:' + phone + ' in the mobile nav.');
			}
		}
	}

	await page.close();
	return { url, title: d.title, description: d.description, headings: d.headings, links: internal, mainText: d.mainText, footerText: d.footerText, pdfs: d.pdfs, socials: socials.filter((l) => (l.raw || '').trim() && l.raw.trim() !== '#').map((l) => l.href).filter((h) => /^https?:/.test(h)) };
}

module.exports = { checkPage, normalizeUrl, digits, FILE_EXT, SKIP_CRAWL };
