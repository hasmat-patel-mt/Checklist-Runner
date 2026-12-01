#!/usr/bin/env node
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { run, DEFAULTS, projectInfo, listProjects, detectProject } = require('./lib/runner');
const { runCompare } = require('./lib/live-compare');
const { runPageSpeedForRun } = require('./lib/pagespeed');
const { buildStatus } = require('./lib/checklist-status');
const { siteQaPdf } = require('./lib/pdf-report');
const { writeResultsPage } = require('./lib/results-page');

const { HOSTED, REPORTS_DIR: REPORTS } = require('./lib/browser');
const jobs = new Map();
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function page() {
	const past = fs.existsSync(REPORTS)
		? fs
				.readdirSync(REPORTS)
				.filter((d) => fs.existsSync(path.join(REPORTS, d, 'report.html')))
				.sort()
				.reverse()
				.slice(0, 8)
		: [];
	const INFO = projectInfo(DEFAULTS.project, DEFAULTS.url);
	return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Checklist Runner</title>
<meta name="description" content="Checklist Runner: run the pre-delivery QA checklist on a Jekyll site and get the Site QA report.">
<meta name="robots" content="noindex, nofollow">
<script>try{var t=localStorage.getItem('cr-theme');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>
<link rel="preconnect" href="https://api.fontshare.com"><link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=switzer@400,500,600,700,800&display=swap">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap">
<meta name="theme-color" content="#E70000">
<style>
/* The start page is the cover of the QA report it produces: label column, thick ink rules,
   a verdict slot that fills in after the run. Fuel palette: ink, paper, Fuel red for the verdict and failures only. */
:root{--desk:#ECECEC;--paper:#FFFFFF;--ink:#0B0B0B;--graphite:#4A4A4A;--hair:#D6D6D6;--field:#F5F5F5;--red:#E70000;--green:#0A7A3D;--amber:#9A5B00;--display:Switzer,"Segoe UI",system-ui,sans-serif;--mono:"JetBrains Mono",ui-monospace,Consolas,monospace}
:root[data-theme=dark]{--desk:#0C0C0C;--paper:#151515;--ink:#F2F2F2;--graphite:#B4B4B4;--hair:#2C2C2C;--field:#1D1D1D;--red:#FF5A5A;--green:#5FD39A;--amber:#F0B45A;color-scheme:dark}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--desk:#0C0C0C;--paper:#151515;--ink:#F2F2F2;--graphite:#B4B4B4;--hair:#2C2C2C;--field:#1D1D1D;--red:#FF5A5A;--green:#5FD39A;--amber:#F0B45A;color-scheme:dark}}
.tright{display:flex;align-items:center;gap:14px}
.theme{display:inline-grid;place-items:center;width:32px;height:32px;padding:0;border:1px solid var(--hair);border-radius:4px;background:var(--paper);color:var(--ink);cursor:pointer}
.theme:hover{border-color:var(--ink)}
.theme:focus-visible{outline:2px solid var(--red);outline-offset:2px}
.theme svg{width:16px;height:16px}
.theme .sun{display:none}
:root[data-theme=dark] .theme .sun{display:block}:root[data-theme=dark] .theme .moon{display:none}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .theme .sun{display:block}:root:not([data-theme=light]) .theme .moon{display:none}}
*{box-sizing:border-box}
body{margin:0;background:var(--desk);color:var(--ink);font:15px/1.55 var(--display);padding:26px max(16px,env(safe-area-inset-right,0px)) 64px max(16px,env(safe-area-inset-left,0px))}
a{color:inherit}
:focus-visible{outline:2px solid var(--red);outline-offset:2px}
.top{max-width:880px;margin:0 auto 12px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:13px;color:var(--graphite)}
.mark{display:flex;align-items:center;gap:9px;font-weight:700;color:var(--ink);letter-spacing:-.01em}
.mark i{width:12px;height:12px;background:#E70000;display:inline-block}
.sheet{max-width:880px;margin:0 auto;background:var(--paper);border-top:6px solid var(--ink);padding:30px 40px 34px}
.kicker,.lab{font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase}
.kicker{margin:0 0 6px}
.title{font-weight:800;font-size:clamp(28px,4.4vw,46px);line-height:1.04;letter-spacing:-.035em;margin:0 0 22px;text-wrap:balance}
.title.empty{color:var(--graphite)}
.rule{border:0;border-top:2.5px solid var(--ink);margin:0}
.hair{border:0;border-top:1px solid var(--hair);margin:0}
.verdict{display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:14px 0}
.val{font-weight:800;font-size:22px;letter-spacing:.02em;text-align:right}
.val.idle{color:var(--graphite);font-weight:500;font-size:15px;letter-spacing:0}
.val.fail{color:var(--red)}.val.ok{color:var(--green)}.val.prog{color:var(--amber)}
.counts{display:none;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 20px;border-bottom:1px solid var(--hair)}
.counts.on{display:grid}
.counts div{padding:10px 0 12px}
.counts b{display:block;font-size:28px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.counts .bad b{color:var(--red)}
.target{display:grid;grid-template-columns:150px minmax(0,1fr);gap:4px 20px;align-items:baseline;padding:16px 0}
.target .url{font-family:var(--mono);font-size:15px;overflow-wrap:anywhere}
.target .url.empty{font-family:var(--display);color:var(--graphite)}
.note{background:var(--field);border-left:3px solid #E70000;padding:10px 14px;font-size:14px;margin:18px 0 0}
.sec{padding:22px 0 4px}
.sec>.lab{display:block;margin:0 0 14px;color:var(--graphite)}
.f{display:grid;grid-template-columns:150px minmax(0,1fr);gap:6px 20px;align-items:start;margin:0 0 14px}
.f>.lab{padding-top:12px}
.hint{grid-column:2;font-size:13px;color:var(--graphite)}
input[type=text],input[type=password],select{width:100%;height:42px;padding:0 12px;border:1px solid var(--hair);border-bottom:2px solid var(--ink);border-radius:4px 4px 0 0;background:var(--field);color:var(--ink);font:15px var(--display)}
#path,#local,#vercel,#live,#project,#cob{font-family:var(--mono);font-size:14px}
input:focus,select:focus{outline:0;border-bottom-color:var(--red);background:var(--paper)}
.seg{display:inline-flex;border:2px solid var(--ink);border-radius:4px;overflow:hidden;align-self:start;justify-self:start}
.seg label{position:relative;cursor:pointer}
.seg input{position:absolute;opacity:0;pointer-events:none}
.seg span{display:block;padding:9px 16px;font-size:14px;font-weight:600;border-left:2px solid var(--ink)}
.seg label:first-child span{border-left:0}
.hosted .seg label.local-only+label span{border-left:0}
.seg input:checked+span{background:var(--ink);color:var(--paper)}
.seg input:focus-visible+span{outline:2px solid var(--red);outline-offset:-5px}
.opts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 28px}
.opt{display:grid;grid-template-columns:18px minmax(0,1fr);gap:2px 10px;padding:11px 0;border-top:1px solid var(--hair);cursor:pointer}
.opt input{width:16px;height:16px;margin:3px 0 0;accent-color:var(--ink)}
.opt b{font-weight:600}
.opt small{grid-column:2;color:var(--graphite);font-size:13px;line-height:1.45}
.sub{display:none;padding:14px 0 2px;border-top:1px solid var(--hair)}
.sub.on{display:block}
.drop{display:block;border:1.5px dashed var(--graphite);border-radius:4px;padding:14px;text-align:center;cursor:pointer;color:var(--graphite);font-size:14px}
.drop.over{border-color:var(--red);color:var(--ink)}
.drop input{display:none}
.drop:focus-within{outline:2px solid var(--red);outline-offset:2px}
.req{font-style:normal;color:var(--red);margin-left:10px}
.files{list-style:none;margin:8px 0 0;padding:0;font-size:13px}
.files li{display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid var(--hair)}
.files button{background:none;border:0;color:var(--red);cursor:pointer;font:inherit}
.go{display:flex;flex-wrap:wrap;align-items:center;gap:12px 18px;padding-top:20px;margin-top:12px;border-top:2.5px solid var(--ink)}
#go{background:var(--ink);color:var(--paper);border:0;border-radius:4px;height:48px;padding:0 30px;font:700 15px var(--display);cursor:pointer}
#go:hover{background:#E70000;color:#fff}
#go:disabled{opacity:.6;cursor:progress}
.go small{color:var(--graphite);font-size:13px}
#status{display:none;padding:18px 0 0}
#sum{margin:0 0 10px;font-weight:600}
#done{display:none}
#done a{display:inline-flex;align-items:center;height:36px;padding:0 14px;margin:0 8px 8px 0;border:1.5px solid var(--ink);border-radius:4px;text-decoration:none;font-size:14px;font-weight:600}
#done a:hover{background:var(--ink);color:var(--paper)}
#done a.main{background:var(--ink);color:var(--paper)}
#log{display:none;margin:12px 0 0;max-height:260px;overflow:auto;background:var(--field);padding:12px;font:12px/1.5 var(--mono);white-space:pre-wrap}
.recent{max-width:880px;margin:18px auto 0;font-size:13px;color:var(--graphite)}
.recent .head{display:flex;justify-content:space-between;align-items:center}
.recent ul{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:6px}
.recent a{display:inline-block;font-family:var(--mono);font-size:12px;padding:5px 9px;border:1px solid var(--hair);border-radius:4px;text-decoration:none;background:var(--paper);color:var(--ink)}
.recent button{background:none;border:0;color:var(--red);cursor:pointer;font:inherit;font-size:13px}
.hosted .local-only{display:none!important}.hosted-only{display:none!important}.hosted .hosted-only{display:block!important}.hosted .f.hosted-only{display:grid!important}
@media (max-width:640px){.sheet{padding:22px 18px 26px}.f,.target{grid-template-columns:minmax(0,1fr)}.f>.lab{padding-top:0}.hint{grid-column:1}.opts{grid-template-columns:minmax(0,1fr)}.counts b{font-size:22px}}
</style></head><body class="${HOSTED ? 'hosted' : ''}">
<div class="top"><span class="mark"><i aria-hidden="true"></i>Checklist Runner</span><span class="tright"><span class="hosted-only">Online version</span><span class="local-only">On this PC</span><button type="button" class="theme" id="theme" aria-label="Switch to dark mode" title="Switch to dark mode"><svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg><svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button></span></div>
<form class="sheet" id="f" novalidate>
<p class="kicker">Site QA</p>
<h1 class="title empty" id="sitename">No project selected</h1>
<hr class="rule">
<div class="verdict"><span class="lab">Verdict</span><span class="val idle" id="verdict" aria-live="polite">Not run yet</span></div>
<hr class="rule">
<div class="counts" id="counts"><div class="bad"><span class="lab">Failures</span><b id="c-f">0</b></div><div><span class="lab">Warnings</span><b id="c-w">0</b></div><div><span class="lab">Rules passed</span><b id="c-p">0</b></div></div>
<div class="target"><span class="lab">Will check</span><span class="url empty" id="urlhint">Add a link below.</span></div>
<hr class="hair">
<p class="note hosted-only">Online, the checklist tests Vercel and live links. Local links, the project's code checks, the production build and the COB checks run in the checklist on your PC.</p>

<div class="sec">
<span class="lab">What to check</span>
<div class="f"><span class="lab">Site</span><div class="seg" role="radiogroup" aria-label="Site to check"><label class="local-only"><input type="radio" name="target" value="local" ${HOSTED ? '' : 'checked'}><span>Local</span></label><label><input type="radio" name="target" value="vercel" ${HOSTED ? 'checked' : ''}><span>Vercel</span></label><label><input type="radio" name="target" value="live"><span>Live</span></label></div></div>
<div class="f"><label class="lab" for="path">Page</label><input type="text" id="path" name="path" value="/" placeholder="/about/" autocomplete="off"><input type="hidden" id="url" name="url"><span class="hint">A path like /about/, or a full link.</span></div>
<div class="f"><span class="lab">Scope</span><div class="seg" role="radiogroup" aria-label="Scope"><label><input type="radio" name="scope" value="page" checked><span>This page</span></label><label><input type="radio" name="scope" value="full"><span>Full site</span></label></div><span class="hint">${HOSTED ? 'Full site follows every internal link and the sitemap, up to ' + parseInt(process.env.HOSTED_MAX_PAGES || '10', 10) + ' pages online (an online run must finish within 5 minutes). For bigger sites, run the full site on your PC.' : 'Full site follows every internal link and the sitemap, up to ' + DEFAULTS.maxPages + ' pages.'}</span></div>
</div>

<div class="sec">
<span class="lab">Links</span>
<div class="f hosted-only"><label class="lab" for="qapw">Team password</label><input type="password" id="qapw" autocomplete="current-password"><span class="hint">Remembered in this browser.</span></div>
<div class="f local-only"><label class="lab" for="local">Local</label><input type="text" id="local" name="local" value="${esc(DEFAULTS.url)}" placeholder="http://127.0.0.1:4000/" autocomplete="off"><span class="hint">Your Jekyll server (bundle exec jekyll serve).</span></div>
<div class="f"><label class="lab" for="vercel">Vercel</label><input type="text" id="vercel" name="vercel" placeholder="https://project-name.vercel.app/" autocomplete="off"><span class="hint">The dev or preview deployment.</span></div>
<div class="f"><label class="lab" for="live">Live</label><input type="text" id="live" name="live" value="" placeholder="https://www.client-site.com/" autocomplete="off"><span class="hint">The client's current site (the old site on a redesign). Links are remembered in this browser.</span></div>
<div class="f local-only"><label class="lab" for="project">Project</label><div><input type="text" id="project" name="project" list="projects" value="${esc(DEFAULTS.project)}" placeholder="Detected from the link" autocomplete="off"><datalist id="projects">${listProjects().map((p) => '<option value="' + esc(p) + '">').join('')}</datalist></div><span class="hint" id="projhint">Leave empty to detect the project from the link. Without a project, only the page checks run.</span></div>
</div>

<div class="sec">
<span class="lab">Client brief (COB) <em class="req">Required</em></span>
<div class="f"><span class="lab">COB file</span><div><label class="drop" id="drop"><input type="file" id="cobfiles" multiple accept=".pdf,.docx,.txt,.md,.html,.htm"><span id="droptext">Drop the COB here or <u>choose files</u> (.pdf, .docx, .txt, .md)</span></label><ul class="files" id="filelist"></ul></div><span class="hint" id="cobhint">${HOSTED ? 'The site’s phone, email and address are checked against it. Used for this run only, then deleted; never stored.' : 'The site’s phone, email and address are checked against it. Saved into the project’s COB folder.'}</span></div>
<div class="f local-only"><label class="lab" for="cob">COB folder</label><input type="text" id="cob" name="cob" value="" autocomplete="off"><span class="hint" id="cobfolderhint">A COB already in this folder counts; you don’t need to add it again.</span></div>
</div>

<div class="sec">
<span class="lab">Also run</span>
<div class="opts">
<label class="opt"><input type="checkbox" name="liveCompare" id="liveCompare"><b>Compare with the live site</b><small>Text differences section by section, with questions for the client.</small></label>
<label class="opt"><input type="checkbox" name="pagespeed" id="pagespeed"><b>PageSpeed</b><small>Mobile and desktop scores and what to fix, for the landing page on a full-site run (or the page you check). About 30 seconds.</small></label>
<label class="opt local-only"><input type="checkbox" name="prodBuild" ${HOSTED ? '' : 'checked'}><b>Production build</b><small>Builds with JEKYLL_ENV=production and lists errors and published working files.</small></label>
<label class="opt"><input type="checkbox" name="redesign" id="redesign"><b>Redesign checks</b><small>Live pages missing on the new site.</small></label>
<label class="opt"><input type="checkbox" name="external"><b>External links</b><small>Also tests links to other sites. Slower.</small></label>
<label class="opt"><input type="checkbox" name="w3c"><b>W3C validation</b><small>Sends the page HTML to validator.w3.org (first 10 pages).</small></label>
</div>
<div class="sub local-only" id="psopts">
<div class="f local-only"><label class="lab" for="psEngine">Engine</label><select id="psEngine" name="psEngine"><option value="auto">Google API if a key is set, otherwise Lighthouse on this PC</option><option value="local">Lighthouse on this PC (no key, works for local links)</option><option value="psi">Google PageSpeed API only (needs a key)</option></select></div>
<div class="f local-only"><label class="lab" for="psKey">API key</label><input type="password" id="psKey" name="psKey" autocomplete="off" placeholder="Optional"><span class="hint">Only for the Google API engine. Stays in this browser; never written to reports.</span></div>
</div>
</div>

<div class="go"><button type="submit" id="go">Run checklist</button><small>One page takes about a minute. PageSpeed and the live comparison add about 30 seconds each.</small></div>
<div id="status"><p id="sum">Running…</p><div id="done"></div><pre id="log"></pre></div>
</form>
${!HOSTED && past.length ? '<div class="recent" id="recentbox"><div class="head"><span class="lab">Recent runs</span><button type="button" id="clear">Clear all</button></div><ul>' + past.map((d) => '<li><a href="/reports/' + encodeURIComponent(d) + '/report.html" target="_blank">' + esc(d.slice(0, 10)) + ' ' + esc(d.slice(11, 16).replace('-', ':')) + '</a></li>').join('') + '</ul></div>' : ''}
<script>
var cl=document.getElementById('clear');if(cl)cl.addEventListener('click',function(){if(!confirm('Delete all saved reports? This removes every report folder and cannot be undone.'))return;cl.disabled=true;fetch('/clear-reports',{method:'POST'}).then(function(r){return r.json()}).then(function(j){if(j.error){alert(j.error);cl.disabled=false;return}document.getElementById('recentbox').remove()}).catch(function(){alert('Could not delete the reports.');cl.disabled=false})});
var pj=document.getElementById('project'),ul=document.getElementById('url');
var $=function(id){return document.getElementById(id)};
function target(){var t=document.querySelector('input[name=target]:checked');return t?t.value:'local'}
function pageUrl(){var p=$('path').value.trim()||'/';if(p.indexOf('http://')===0||p.indexOf('https://')===0)return p;var base=$(target()).value.trim();if(!base)return '';if(base.charAt(base.length-1)!=='/')base+='/';try{return new URL(p,base).href}catch(e){return ''}}
function syncUrl(){var u=pageUrl();ul.value=u;$('urlhint').textContent=u?u:'Add the '+({local:'Local',vercel:'Vercel',live:'Live'}[target()]||'')+' link below.';$('urlhint').classList.toggle('empty',!u)}
function linksKey(){return 'cr-links:'+(pj.value||$('local').value)}
function saveLinks(){try{localStorage.setItem(linksKey(),JSON.stringify({local:$('local').value,vercel:$('vercel').value,live:$('live').value}))}catch(e){}}
function restoreLinks(){try{var s=JSON.parse(localStorage.getItem(linksKey())||'null');if(s){if(s.local)$('local').value=s.local;if(s.vercel)$('vercel').value=s.vercel;if(s.live)$('live').value=s.live}}catch(e){}}
function loadInfo(){syncUrl();document.getElementById('projhint').textContent='Looking for the project…';fetch('/project-info?path='+encodeURIComponent(pj.value)+'&url='+encodeURIComponent(ul.value||$('local').value)).then(function(r){return r.json()}).then(function(i){document.getElementById('sitename').textContent=i.exists?i.siteName:'No project selected';document.getElementById('sitename').classList.toggle('empty',!i.exists);var h;if(i.exists){h=(pj.value?'Project: ':'Detected project: ')+i.siteName+' ('+i.project+')'+(i.phone?' · phone '+i.phone:'')+(i.legal?' · legal site':'')}else if(pj.value){h='No _config.yml in this folder. Check the path, or leave it empty to auto-detect.'}else{h='No local project matches this link. Page checks will run; the code checks (SCSS, front matter, config) are skipped.'}document.getElementById('projhint').textContent=h;if(i.project&&!pj.value)pj.value=i.project;restoreLinks();if(!$('live').value&&i.live)$('live').value=i.live;document.getElementById('cob').value=i.cob;cobInFolder=i.cobFiles||0;$('cobfolderhint').textContent=cobInFolder?cobInFolder+' COB file(s) already in this folder. That counts; you don’t need to add it again.':'No COB in this folder yet. Add the file above.';syncUrl()})}
pj.addEventListener('change',loadInfo);$('local').addEventListener('change',function(){saveLinks();loadInfo()});['vercel','live'].forEach(function(id){$(id).addEventListener('input',function(){saveLinks();syncUrl()})});$('path').addEventListener('input',syncUrl);[].forEach.call(document.querySelectorAll('input[name=target]'),function(r){r.addEventListener('change',syncUrl)});syncUrl();
var psb=document.getElementById('pagespeed');psb.addEventListener('change',function(){document.getElementById('psopts').classList.toggle('on',psb.checked)});try{document.getElementById('psKey').value=localStorage.getItem('cr-pskey')||''}catch(e){}
var cobInFolder=0;
(function(){var b=$('theme'),root=document.documentElement,mq=window.matchMedia('(prefers-color-scheme: dark)');function isDark(){var t=root.getAttribute('data-theme');return t?t==='dark':mq.matches}function label(){var l=isDark()?'Switch to light mode':'Switch to dark mode';b.setAttribute('aria-label',l);b.title=l}label();mq.addEventListener('change',label);b.addEventListener('click',function(){var n=isDark()?'light':'dark';root.setAttribute('data-theme',n);try{localStorage.setItem('cr-theme',n)}catch(e){}label()})})();
var picked=[];var drop=document.getElementById('drop'),fin=document.getElementById('cobfiles'),flist=document.getElementById('filelist');
function addFiles(list){[].forEach.call(list,function(f){if(!/\\.(pdf|docx|txt|md|html?)$/i.test(f.name)){alert(f.name+': use .pdf, .docx, .txt or .md.');return}picked=picked.filter(function(p){return p.name!==f.name});picked.push(f)});renderFiles()}
function renderFiles(){flist.innerHTML='';picked.forEach(function(f,i){var li=document.createElement('li');li.innerHTML='<span>'+f.name.replace(/</g,'&lt;')+' · '+Math.ceil(f.size/1024)+' KB</span>';var b=document.createElement('button');b.type='button';b.textContent='Remove';b.onclick=function(){picked.splice(i,1);renderFiles()};li.appendChild(b);flist.appendChild(li)})}
fin.addEventListener('change',function(){addFiles(fin.files);fin.value=''});
['dragenter','dragover'].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.add('over')})});
['dragleave','drop'].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.remove('over')})});
drop.addEventListener('drop',function(e){addFiles(e.dataTransfer.files)});
function readFiles(){return Promise.all(picked.map(function(f){return new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res({name:f.name,data:String(r.result).split(',')[1]})};r.onerror=rej;r.readAsDataURL(f)})}))}
document.getElementById('f').addEventListener('submit',function(e){e.preventDefault();syncUrl();saveLinks();if(!ul.value){alert('Add the '+target()+' link first.');return}if(($('liveCompare').checked||$('redesign').checked)&&!$('live').value.trim()){alert('Add the Live link to compare with the live site.');return}var fd=new FormData(e.target);var body={url:ul.value,target:target(),path:$('path').value.trim()||'/',local:$('local').value.trim(),vercel:$('vercel').value.trim(),full:fd.get('scope')==='full',project:fd.get('project'),external:!!fd.get('external'),w3c:!!fd.get('w3c'),prodBuild:!!fd.get('prodBuild'),redesign:!!fd.get('redesign'),liveCompare:!!fd.get('liveCompare'),pagespeed:!!fd.get('pagespeed'),psPages:fd.get('psPages'),psEngine:fd.get('psEngine'),psKey:$('psKey').value.trim(),live:$('live').value.trim(),cob:fd.get('cob')};try{localStorage.setItem('cr-pskey',$('psKey').value.trim())}catch(e){}
if(!picked.length&&(HOSTED||!cobInFolder)){alert('Add the COB (client brief) first. The site’s phone, email and address are checked against it.');$('drop').scrollIntoView({block:'center'});return}
var size=picked.reduce(function(a,f){return a+f.size},0);if(HOSTED&&size>3*1024*1024){alert('The COB files are too large to send online (over 3 MB). Save the COB as .docx or .txt, or run the checklist on your PC.');return}
readFiles().then(function(files){body.files=files;start(body)})});
function setVerdict(v,f,w,p){var el=$('verdict'),c=$('counts');if(!v){el.className='val prog';el.textContent='Running…';c.classList.remove('on');return}el.textContent=v;el.className='val '+(/FIX/.test(v)?'fail':/READY/.test(v)?'ok':'prog');if(f!=null){$('c-f').textContent=f;$('c-w').textContent=w;$('c-p').textContent=p;c.classList.add('on')}}
var HOSTED=${HOSTED ? 'true' : 'false'};
try{if($('qapw'))$('qapw').value=localStorage.getItem('cr-qapw')||''}catch(e){}
function b64url(b64,type){var bin=atob(b64),a=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return URL.createObjectURL(new Blob([a],{type:type}))}
function startHosted(body){var go=$('go'),st=$('status'),log=$('log'),sum=$('sum'),done=$('done');go.disabled=true;go.textContent='Running… (1–3 minutes)';st.style.display='block';log.style.display='block';log.textContent='Running the checklist online. This takes 1–3 minutes; keep this page open.';done.style.display='none';sum.textContent='Running…';setVerdict('');
var pw=$('qapw').value;try{localStorage.setItem('cr-qapw',pw)}catch(e){}
fetch('/run',{method:'POST',headers:{'content-type':'application/json','x-qa-password':pw},body:JSON.stringify(body)}).then(function(r){return r.json()}).then(function(j){go.disabled=false;go.textContent='Run checklist';log.textContent=(j.log||[]).join(String.fromCharCode(10));if(j.state!=='done'){sum.textContent='Error: '+(j.error||'the run failed');return}
sum.textContent=j.fails+' failures · '+j.warns+' warnings · '+j.passed+' rules passed';setVerdict(j.verdict,j.fails,j.warns,j.passed);
var f=j.files||{},TY={pdf:'application/pdf',md:'text/markdown'};function ext(n){return n.split('.').pop()}
var dl={};Object.keys(f).forEach(function(n){if(ext(n)!=='html')dl[n]=b64url(f[n],TY[ext(n)]||'application/octet-stream')});
function page(n){if(!f[n])return '';var b=atob(f[n]),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);var t=new TextDecoder().decode(a);Object.keys(dl).forEach(function(d){t=t.split('href="'+d+'"').join('href="'+dl[d]+'"').split('href=&quot;'+d+'&quot;').join('href=&quot;'+dl[d]+'&quot;')});return URL.createObjectURL(new Blob([t],{type:'text/html'}))}
var res=page('results.html'),rep=res?'':page('report.html');
done.innerHTML=(res?'<a class="main" href="'+res+'" target="_blank">Open results</a>':rep?'<a class="main" href="'+rep+'" target="_blank">Open report</a>':'')+(dl['site-qa-report.pdf']?'<a href="'+dl['site-qa-report.pdf']+'" download="site-qa-report.pdf">Download PDF report</a>':'');done.style.display='block'}).catch(function(e){go.disabled=false;go.textContent='Run checklist';sum.textContent='Error: '+e.message})}
function start(body){if(HOSTED)return startHosted(body);
var go=document.getElementById('go');go.disabled=true;go.textContent='Running…';var st=document.getElementById('status'),log=document.getElementById('log'),sum=document.getElementById('sum'),done=document.getElementById('done');st.style.display='block';log.style.display='block';log.textContent='';done.style.display='none';sum.textContent='Running…';setVerdict('');
fetch('/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json()}).then(function(j){if(j.error){go.disabled=false;go.textContent='Run checklist';sum.textContent='Error: '+j.error;return}var t=setInterval(function(){fetch('/status?id='+j.id).then(function(r){return r.json()}).then(function(s){log.textContent=s.log.join('\\n');log.scrollTop=log.scrollHeight;if(s.state==='done'){clearInterval(t);go.disabled=false;go.textContent='Run checklist';sum.textContent=s.fails+' failures · '+s.warns+' warnings · '+s.passed+' rules passed';setVerdict(s.verdict,s.fails,s.warns,s.passed);done.innerHTML=(s.results?'<a class="main" href="'+s.results+'" target="_blank">Open results</a>':'')+'<a href="'+s.report+'" target="_blank">Open runner report</a>'+(s.status?'<a href="'+s.status+'" target="_blank">Open checklist status ('+s.verdict+')</a>':'')+(s.pdf?'<a href="'+s.pdf+'" download>Download PDF report</a>':'')+(s.compare?'<a href="'+s.compare+'" target="_blank">Open live comparison</a>':'')+(s.pagespeed?'<a href="'+s.pagespeed+'" target="_blank">Open PageSpeed report</a>':'')+'<a href="'+s.prompt+'" target="_blank">Open fix prompt</a><a href="#" id="cp">Copy fix prompt</a>';done.style.display='block';document.getElementById('cp').onclick=function(ev){ev.preventDefault();fetch(s.prompt).then(function(r){return r.text()}).then(function(tx){navigator.clipboard.writeText(tx);ev.target.textContent='Copied ✓'})};window.open(s.results||s.report,'_blank')}else if(s.state==='error'){clearInterval(t);go.disabled=false;go.textContent='Run checklist';sum.textContent='Error: '+s.error}})},1000)})}
</script></body></html>`;
}

// The run steps, shared by the PC version (background job) and the hosted version (one request).
function pipeline(input, log) {
	const opts = { url: input.url, full: input.full, project: input.project, external: input.external, w3c: input.w3c, prodBuild: input.prodBuild !== false, redesign: input.redesign };
	if (input.maxPages) opts.maxPages = input.maxPages;
	if (input.redesign) opts.live = input.live;
	// COB (client brief): required for every run. Online it goes to a private temp folder for
	// this run only and is deleted afterwards; on the PC it is saved in the project's COB folder.
	const files = Array.isArray(input.files) ? input.files : [];
	let tempCob = '';
	if (HOSTED) {
		tempCob = fs.mkdtempSync(path.join(require('os').tmpdir(), 'cob-'));
		opts.cob = tempCob;
	} else opts.cob = input.cob || projectInfo(input.project, input.url).cob;
	if (files.length) {
		fs.mkdirSync(opts.cob, { recursive: true });
		for (const f of files) {
			const name = path.basename(String(f.name || '')).replace(/[^\w.\- ()]/g, '_');
			if (!/\.(pdf|docx|txt|md|html?)$/i.test(name) || !f.data) continue;
			fs.writeFileSync(path.join(opts.cob, name), Buffer.from(f.data, 'base64'));
			log('COB added: ' + name + (HOSTED ? '' : ' → ' + opts.cob));
		}
	}
	opts.cobCheck = !!opts.cob && fs.existsSync(opts.cob) && fs.readdirSync(opts.cob).some((n) => /\.(pdf|docx|txt|md|html?)$/i.test(n));
	const cleanup = () => {
		if (tempCob) fs.rmSync(tempCob, { recursive: true, force: true });
	};
	return run(opts, log).finally(cleanup).then(async (r) => {
			const rel = '/reports/' + encodeURIComponent(r.files.stamp) + '/';
			const out = { state: 'done', report: rel + 'report.html', prompt: rel + 'fix-prompt.md', fails: r.files.fails, warns: r.files.warns, passed: r.files.passed };
			if (input.liveCompare && input.live) {
				log('');
				log('Live content comparison');
				try {
					const devBase = new URL(input.url).origin + '/';
					const brief = r.project ? path.join(r.project, '_ai-workflow', 'project-brief.md') : '';
					const cmpOpts = { source: 'auto', devBase, out: path.join(REPORTS, r.files.stamp), log, saved: r.project ? path.join(r.project, '_ai-workflow', 'live-pages') : undefined };
					if (input.full && brief && fs.existsSync(brief)) cmpOpts.map = brief;
					else {
						const p = new URL(input.url).pathname;
						cmpOpts.live = new URL(p, input.live.replace(/\/?$/, '/')).href;
						cmpOpts.dev = input.url;
					}
					await runCompare(cmpOpts);
					out.compare = rel + 'live-compare.html';
				} catch (e) {
					log('Live comparison failed: ' + e.message);
				}
			}
			if (input.pagespeed) {
				log('');
				log('PageSpeed');
				try {
					const ps = await runPageSpeedForRun(r, { url: input.url, full: input.full, psPages: input.psPages, psEngine: input.psEngine, psKey: input.psKey }, log);
					out.pagespeed = rel + 'pagespeed.html';
					out.psSummary = ps.files.fails + ' below target · ' + ps.files.nv + ' not verified';
				} catch (e) {
					log('PageSpeed failed: ' + e.message);
				}
			}
			try {
				const st = buildStatus({ dir: r.files.dir, project: r.project });
				out.status = rel + 'checklist-status.html';
				try {
					await siteQaPdf(r.files.dir);
					out.pdf = rel + 'site-qa-report.pdf';
				} catch (e) {
					log('PDF report failed: ' + e.message);
				}
				out.verdict = st.verdict;
				try {
					if (writeResultsPage(r.files.dir)) out.results = rel + 'results.html';
				} catch (e) {
					log('Results page failed: ' + e.message);
				}
				log('');
				log('Checklist status: ' + st.verdict + ' · ' + Object.entries(st.count).filter(([, v]) => v).map(([k, v]) => k + ' ' + v).join(' · '));
			} catch (e) {
				log('Checklist status failed: ' + e.message);
			}
			return { r, out };
		});
}

const handler = ((req, res) => {
	const u = new URL(req.url, 'http://localhost');
	if (req.method === 'GET' && u.pathname === '/') {
		res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
		return res.end(page());
	}
	if (req.method === 'POST' && u.pathname === '/run') {
		// Body: a stream on the PC; possibly already parsed (req.body) on Vercel
		const onBody = async (body) => {
			let input = {};
			try {
				input = typeof body === 'string' ? JSON.parse(body) : body || {};
			} catch (e) {}
			if (HOSTED) {
				// Online version: password, no local/project/COB features, one request returns everything
				if (process.env.QA_PASSWORD && req.headers['x-qa-password'] !== process.env.QA_PASSWORD) {
					res.writeHead(401, { 'content-type': 'application/json' });
					return res.end(JSON.stringify({ state: 'error', error: 'Wrong or missing team password.' }));
				}
				try {
					const u2 = new URL(input.url);
					if (/^(localhost|127.0.0.1|[::1])$/.test(u2.hostname) || u2.hostname.endsWith('.local')) throw new Error('local');
				} catch (e) {
					res.writeHead(400, { 'content-type': 'application/json' });
					return res.end(JSON.stringify({ state: 'error', error: 'Online version checks Vercel or live links only. Use the checklist on your PC for local links.' }));
				}
				if (!Array.isArray(input.files) || !input.files.length) {
					res.writeHead(400, { 'content-type': 'application/json' });
					return res.end(JSON.stringify({ state: 'error', error: 'Add the COB (client brief) first. Every run checks phone, email and address against it.' }));
				}
				Object.assign(input, { project: '', prodBuild: false, cob: '', psEngine: 'psi', psKey: process.env.PAGESPEED_API_KEY || '', maxPages: parseInt(process.env.HOSTED_MAX_PAGES || '10', 10) });
				const lines = [];
				// Temp storage: keep only the 5 newest run folders (no deleting while a run is writing)
				try {
					const old = fs.existsSync(REPORTS) ? fs.readdirSync(REPORTS).filter((d) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}T/.test(d)).sort().slice(0, -5) : [];
					for (const d of old) fs.rmSync(path.join(REPORTS, d), { recursive: true, force: true });
				} catch (e) {}
				try {
					const { r, out } = await pipeline(input, (m) => lines.push(m));
					const files = {};
					for (const f of ['results.html', 'report.html', 'checklist-status.html', 'checklist-status.md', 'fix-prompt.md', 'report.md', 'pagespeed.html', 'live-compare.html', 'site-qa-report.pdf']) {
						const p = path.join(r.files.dir, f);
						if (fs.existsSync(p)) files[f] = fs.readFileSync(p).toString('base64');
					}
					res.writeHead(200, { 'content-type': 'application/json' });
					return res.end(JSON.stringify(Object.assign(out, { state: 'done', log: lines, files })));
				} catch (e) {
					res.writeHead(500, { 'content-type': 'application/json' });
					return res.end(JSON.stringify({ state: 'error', error: e.message, log: lines }));
				}
			}
			const hasFiles = Array.isArray(input.files) && input.files.length;
			const cobDir = input.cob || projectInfo(input.project, input.url).cob;
			let inFolder = 0;
			try {
				inFolder = fs.readdirSync(cobDir).filter((n) => /\.(pdf|docx|txt|md|html?)$/i.test(n)).length;
			} catch (e) {}
			if (!hasFiles && !inFolder) {
				res.writeHead(400, { 'content-type': 'application/json' });
				return res.end(JSON.stringify({ state: 'error', error: 'Add the COB (client brief) first: drop the file in the COB box, or put it in ' + cobDir + '.' }));
			}
			const id = Date.now().toString(36);
			const job = { state: 'running', log: [] };
			jobs.set(id, job);
			pipeline(input, (m) => job.log.push(m))
				.then(({ out }) => Object.assign(job, out))
				.catch((e) => Object.assign(job, { state: 'error', error: e.message }));
			res.writeHead(200, { 'content-type': 'application/json' });
			res.end(JSON.stringify({ id }));
		};
		if (req.body !== undefined && req.body !== null) onBody(req.body);
		else {
			let body = '';
			req.on('data', (ch) => (body += ch));
			req.on('end', () => onBody(body));
		}
		return;
	}
	if (req.method === 'POST' && u.pathname === '/clear-reports') {
		res.writeHead(200, { 'content-type': 'application/json' });
		if ([...jobs.values()].some((j) => j.state === 'running')) return res.end(JSON.stringify({ error: 'A check is running. Wait for it to finish, then clear.' }));
		let removed = 0;
		if (fs.existsSync(REPORTS)) {
			for (const d of fs.readdirSync(REPORTS)) {
				if (!/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}$/.test(d)) continue;
				fs.rmSync(path.join(REPORTS, d), { recursive: true, force: true });
				removed++;
			}
		}
		return res.end(JSON.stringify({ removed }));
	}
	if (u.pathname === '/project-info') {
		const p = u.searchParams.get('path') || '';
		const link = u.searchParams.get('url') || DEFAULTS.url;
		res.writeHead(200, { 'content-type': 'application/json' });
		return (p ? Promise.resolve(p) : detectProject(link)).then((found) => res.end(JSON.stringify(projectInfo(found, link))));
	}
	if (u.pathname === '/status') {
		const job = jobs.get(u.searchParams.get('id'));
		res.writeHead(job ? 200 : 404, { 'content-type': 'application/json' });
		return res.end(JSON.stringify(job || { state: 'error', error: 'Unknown job', log: [] }));
	}
	if (u.pathname.startsWith('/reports/')) {
		const file = path.normalize(path.join(REPORTS, decodeURIComponent(u.pathname).slice('/reports/'.length)));
		if (!file.startsWith(REPORTS) || !fs.existsSync(file)) {
			res.writeHead(404);
			return res.end('Not found');
		}
		const type = file.endsWith('.html') ? 'text/html' : file.endsWith('.json') ? 'application/json' : file.endsWith('.pdf') ? 'application/pdf' : 'text/plain';
		res.writeHead(200, { 'content-type': type + '; charset=utf-8' });
		return fs.createReadStream(file).pipe(res);
	}
	res.writeHead(404);
	res.end('Not found');
});

const server = http.createServer(handler);
module.exports = { handler };
if (require.main === module) {
const portArg = process.argv.indexOf('--port');
const port = portArg > -1 ? parseInt(process.argv[portArg + 1], 10) : DEFAULTS.port;
server.listen(port, '127.0.0.1', () => {
	const url = 'http://127.0.0.1:' + port + '/';
	console.log('Checklist Runner is open at ' + url + '  (close this window to stop it)');
	if (!process.argv.includes('--no-open')) {
		const cmd = process.platform === 'win32' ? 'start "" "' + url + '"' : process.platform === 'darwin' ? 'open "' + url + '"' : 'xdg-open "' + url + '"';
		exec(cmd);
	}
});
server.on('error', (e) => {
	if (e.code === 'EADDRINUSE') {
		console.log('Already running at http://127.0.0.1:' + port + '/ — opening it.');
		const url = 'http://127.0.0.1:' + port + '/';
		exec(process.platform === 'win32' ? 'start "" "' + url + '"' : process.platform === 'darwin' ? 'open "' + url + '"' : 'xdg-open "' + url + '"');
	} else throw e;
});
}
