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
<link rel="preconnect" href="https://api.fontshare.com"><link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=switzer@400,500,600,700,800&display=swap">
<meta name="theme-color" content="#E70000">
<style>
/* Colours follow fuelwebmarketing.com: black, white, red #E70000, neutral greys; font Switzer */
:root{--bg:#F2F2F2;--surface:#ffffff;--surface2:#F7F7F7;--text:#000000;--muted:#464646;--line:#D9D9D9;--brand:#000000;--brandhover:#E70000;--accent:#C40000;--accentbg:#FDE8E8;--fix:#B0271E;--fixbg:#fdecea;--look:#8A5206;--lookbg:#fff4dc;--client:#5b3fa0;--clientbg:#f0ebfb;--ok:#1B6B3C;--okbg:#e6f5ec;--codebg:#F2F2F2;--shadow:0 1px 2px rgba(0,0,0,.06),0 1px 3px rgba(0,0,0,.08);--track:#D9D9D9}
@media (prefers-color-scheme:dark){:root{--bg:#000000;--surface:#111111;--surface2:#1C1C1C;--text:#FFFFFF;--muted:#C9C9C9;--line:#333333;--brand:#000000;--brandhover:#E70000;--accent:#FF4D4D;--accentbg:#3A1010;--fix:#ff8a7e;--fixbg:#3a1d1c;--look:#f2bd5b;--lookbg:#33280f;--client:#b9a2f5;--clientbg:#2a2145;--ok:#5fd08e;--okbg:#14301f;--codebg:#1C1C1C;--shadow:0 1px 2px rgba(0,0,0,.6);--track:#333333}}
*{box-sizing:border-box}
body{margin:0;font-family:Switzer,Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:15px;line-height:1.55;color:var(--text);background:var(--bg);-webkit-font-smoothing:antialiased}
a{color:var(--accent)}
.topbar{position:sticky;top:0;z-index:5;background:#000;color:#fff;border-bottom:3px solid #E70000}
.topbar .in{max-width:1100px;margin:0 auto;padding:0 28px;height:60px;display:flex;align-items:center;gap:14px}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;letter-spacing:-.01em;color:#fff}
.logo{width:30px;height:30px;border-radius:6px;background:#E70000;color:#fff;display:flex;align-items:center;justify-content:center}
.crumb{color:#C9C9C9;font-size:14px;padding-left:14px;border-left:1px solid #333}
.hero{background:#000;color:#fff;border-bottom:1px solid #222}
.hero .in{max-width:1100px;margin:0 auto;padding:36px 28px}
.eyebrow{font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#FF4D4D;margin:0 0 8px}
.hero h1{font-size:34px;font-weight:800;line-height:1.15;letter-spacing:-.02em;margin:0 0 10px;color:#fff}
.hero p.lead{font-size:17px;color:#C9C9C9;margin:0;max-width:640px}
.steps{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}
.steps span{display:flex;align-items:center;gap:8px;font-size:13px;color:#fff;background:#1C1C1C;border:1px solid #333;border-radius:999px;padding:4px 12px 4px 5px}
.steps b{width:22px;height:22px;border-radius:999px;background:#E70000;color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px}
main{max-width:1100px;margin:0 auto;padding:28px 28px 72px;display:flex;gap:24px;align-items:flex-start;flex-wrap:wrap}
.col{flex:1 1 560px;min-width:0}
.aside{flex:0 1 320px}
.box{background:var(--surface);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);padding:24px 26px;margin-bottom:20px}
.box h2{margin:0 0 14px;font-size:13px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--muted)}
label.f{display:block;font-weight:600;margin:0 0 6px}
input[type=text]{width:100%;height:42px;padding:0 12px;border:1px solid var(--line);border-radius:10px;font:inherit;color:var(--text);background:var(--surface)}
input[type=text]:focus{outline:0;border-color:var(--accent);box-shadow:0 0 0 3px var(--accentbg)}
.row{margin-bottom:18px}
.hint{color:var(--muted);font-size:13px;margin-top:5px}
.seg{display:flex;gap:4px;background:var(--surface2);border:1px solid var(--line);border-radius:10px;padding:4px;width:max-content}
.seg label{padding:7px 16px;cursor:pointer;color:var(--muted);font-weight:600;border-radius:7px}
.seg input{display:none}
.seg label:has(input:checked){background:var(--surface);color:var(--accent);box-shadow:var(--shadow)}
.checks>label:not(.f){display:flex;gap:10px;align-items:flex-start;margin:0 0 8px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;cursor:pointer}
.checks>label:not(.f):hover{border-color:var(--accent)}
.checks input[type=checkbox]{width:16px;height:16px;margin:3px 0 0;accent-color:var(--accent);flex:0 0 16px}
.redesign{border-left:3px solid var(--accent);padding-left:16px;margin-top:14px;display:none}
.redesign.on{display:block}
.psopts{border-left:3px solid var(--accent);padding-left:16px;margin-top:14px;display:none}.psopts.on{display:block}.psopts select{width:100%}
button{font:inherit;cursor:pointer}
#go{background:#E70000;color:#fff;border:0;border-radius:8px;height:46px;padding:0 28px;font-weight:700;font-size:15px}
#go:hover{background:#B80000}
#go:disabled{opacity:.6;cursor:wait}
#log{white-space:pre-wrap;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12.5px;line-height:1.5;background:#080F16;color:#E6EAF2;border-radius:10px;padding:14px;max-height:320px;overflow:auto;display:none;margin:0}
#done{display:none;margin:0 0 14px}
#done a{display:inline-flex;align-items:center;height:36px;padding:0 14px;margin:0 8px 8px 0;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--text);font-weight:600;font-size:14px;text-decoration:none}
#done a:first-child{background:var(--brand);border-color:var(--brand);color:#fff}
.sum{font-size:18px;font-weight:600;margin:0 0 12px}
.drop{display:block;border:1.5px dashed var(--line);border-radius:10px;padding:20px;text-align:center;color:var(--muted);cursor:pointer;background:var(--surface2)}
.drop.over{border-color:var(--accent);background:var(--accentbg)}
.drop input{display:none}
.drop u{color:var(--accent)}
ul.files{list-style:none;padding:0;margin:8px 0 0}
ul.files li{display:flex;justify-content:space-between;gap:10px;padding:7px 12px;border:1px solid var(--line);border-radius:8px;margin-top:6px;font-size:14px}
ul.files button{background:none;border:0;color:var(--fix);padding:0}
.boxhead{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 14px}
.boxhead h2{margin:0}
#clear{background:none;border:1px solid var(--line);border-radius:8px;height:30px;padding:0 12px;font-size:13px;font-weight:600;color:var(--fix)}
#clear:hover{border-color:var(--fix)}
#clear:disabled{opacity:.5;cursor:wait}
ul.recent{list-style:none;margin:0;padding:0}
ul.recent li a{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;margin:0 -12px;border-radius:8px;color:var(--text);text-decoration:none;font-size:14px;font-weight:500}
ul.recent li a:hover{background:var(--surface2)}
ul.recent li a span{color:var(--muted)}
ul.feat{margin:0;padding-left:18px;color:var(--muted);font-size:14px}
ul.feat li{margin:0 0 6px}
.hosted .local-only{display:none!important}.hosted-only{display:none}.hosted .hosted-only{display:block}.hostednote{background:#FDE8E8;border:1px solid #F4B8B8;color:#000;border-radius:8px;padding:10px 14px;font-size:14px;margin:0 0 16px}
</style></head><body class="${HOSTED ? 'hosted' : ''}">
<div class="topbar"><div class="in"><span class="brand"><span class="logo"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>Checklist Runner</span><span class="crumb" id="sitename">No project selected</span></div></div>
<div class="hero"><div class="in"><p class="eyebrow">Pre-launch website check</p><h1>Check the site before it goes live</h1><p class="lead">Checks a page or the full site against the project standards and gives you a plain-language report with tick-off checklists, plus a ready-made fix prompt.</p><div class="steps"><span><b>1</b>Paste a page link</span><span><b>2</b>Run the checklist</span><span><b>3</b>Tick off the report</span></div></div></div>
<main><div class="col">
<form class="box" id="f"><h2>New check</h2>
<p class="hosted-only hostednote">Online version: checks Vercel or live links. Local links, project code checks, the production build and COB checks run only in the checklist on your PC.</p>
<div class="row hosted-only"><label class="f" for="qapw">Team password</label><input type="password" id="qapw" autocomplete="current-password"><div class="hint">Remembered in this browser.</div></div>
<div class="row local-only"><label class="f" for="local">Local link</label><input type="text" id="local" name="local" value="${esc(DEFAULTS.url)}" placeholder="http://127.0.0.1:4000/"><div class="hint">Your local Jekyll server (start it with bundle exec jekyll serve).</div></div>
<div class="row"><label class="f" for="vercel">Vercel link</label><input type="text" id="vercel" name="vercel" placeholder="https://project-name.vercel.app/"><div class="hint">The Vercel dev / preview deployment.</div></div>
<div class="row"><label class="f" for="live">Live link</label><input type="text" id="live" name="live" value="" placeholder="https://www.client-site.com/"><div class="hint">The client's current live site (old site on a redesign). Filled from _config.yml url; change it if the live domain is different. The links are remembered per project in this browser.</div></div>
<div class="row"><label class="f">Check on</label><div class="seg"><label class="local-only"><input type="radio" name="target" value="local" ${HOSTED ? '' : 'checked'}><span>Local</span></label><label><input type="radio" name="target" value="vercel" ${HOSTED ? 'checked' : ''}><span>Vercel</span></label><label><input type="radio" name="target" value="live"><span>Live</span></label></div></div>
<div class="row"><label class="f" for="path">Page</label><input type="text" id="path" name="path" value="/" placeholder="/ or /about/"><input type="hidden" id="url" name="url"><div class="hint" id="urlhint">Path of the page to check. You can also paste a full link.</div></div>
<div class="row"><label class="f">What to check</label><div class="seg"><label><input type="radio" name="scope" value="page" checked><span>This page only</span></label><label><input type="radio" name="scope" value="full"><span>Full site</span></label></div><div class="hint">Full site follows every internal link and the sitemap (max ${DEFAULTS.maxPages} pages).</div></div>
<div class="row local-only"><label class="f" for="project">Project folder</label><input type="text" id="project" name="project" list="projects" value="${esc(DEFAULTS.project)}" placeholder="Auto-detect from the page link"><datalist id="projects">${listProjects().map((p) => '<option value="' + esc(p) + '">').join('')}</datalist><div class="hint" id="projhint">Leave empty to detect the project from the page link, or pick a folder. Without a project only the page checks run.</div></div>
<div class="row checks"><label class="f">Options</label>
<label><input type="checkbox" name="external"> Check external links too (slower)</label>
<label class="local-only"><input type="checkbox" name="prodBuild" ${HOSTED ? '' : 'checked'}> Test a production build (JEKYLL_ENV=production, about 10 seconds)</label>
<label><input type="checkbox" name="w3c"> W3C HTML validation (sends page HTML to validator.w3.org; first 10 pages)</label>
<label><input type="checkbox" name="liveCompare" id="liveCompare"> Compare content with the live site: section-by-section text diff of the page (Live link vs the page checked) with ready-to-post client comments. Full site uses the page map in _ai-workflow/project-brief.md</label>
<label><input type="checkbox" name="pagespeed" id="pagespeed"> PageSpeed report (Google Lighthouse, mobile + desktop): scores, LCP, CLS and what to fix. About 30 seconds per page. Official scores come from the Vercel or Live link; Local results are indicative only</label>
<div class="psopts" id="psopts">
<div class="row"><label class="f" for="psPages">PageSpeed pages (full site)</label><select id="psPages" name="psPages"><option value="key">Key pages: home + one page per layout (recommended)</option><option value="all">All pages (slow: about 1 minute per page)</option></select></div>
<div class="row local-only"><label class="f" for="psEngine">PageSpeed engine</label><select id="psEngine" name="psEngine"><option value="auto">Auto: Google API when a key is set, otherwise Lighthouse on this PC</option><option value="local">Lighthouse on this PC (no key needed, works for Local links)</option><option value="psi">Google PageSpeed API only (needs a key, Vercel/Live links only)</option></select></div>
<div class="row local-only"><label class="f" for="psKey">Google PageSpeed API key (optional)</label><input type="password" id="psKey" name="psKey" autocomplete="off" placeholder="Leave empty to use Lighthouse on this PC"><div class="hint">Only needed for the Google API engine. Remembered in this browser only; never written to reports.</div></div>
</div>
<label><input type="checkbox" name="redesign" id="redesign"> Redesign project: check every live page exists on dev (or has a 301), and compare with the client's COB (uses the Live link above)</label>
<div class="redesign" id="rd">
<div class="row local-only"><label class="f" for="cobfiles">Upload COB</label><label class="drop" id="drop"><input type="file" id="cobfiles" multiple accept=".pdf,.docx,.txt,.md,.html,.htm"><span id="droptext">Drag the COB here or <u>choose files</u> (.pdf, .docx, .txt, .md)</span></label><ul class="files" id="filelist"></ul><div class="hint">Uploaded files are saved into the COB folder below. Each project has its own COB folder.</div></div>
<div class="row local-only"><label class="f" for="cob">COB folder</label><input type="text" id="cob" name="cob" value=""><div class="hint">Every COB file in this folder is read. Phone, email and address are checked against the site.</div></div>
</div></div>
<button type="submit" id="go">Run checklist</button>
</form>
<div class="box" id="status" style="display:none"><p class="sum" id="sum">Running…</p><div id="done"></div><pre id="log"></pre></div>
</div><div class="aside">${!HOSTED && past.length ? '<div class="box" id="recentbox"><div class="boxhead"><h2>Recent reports</h2><button type="button" id="clear" title="Delete all saved reports">Clear</button></div><ul class="recent">' + past.map((d) => '<li><a href="/reports/' + encodeURIComponent(d) + '/report.html" target="_blank">' + esc(d.slice(0, 10)) + '<span>' + esc(d.slice(11).replace(/-/g, ':')) + ' UTC →</span></a></li>').join('') + '</ul></div>' : ''}<div class="box"><h2>What it checks</h2><ul class="feat"><li>Broken links, console errors and missing files</li><li>SEO titles, descriptions and the sitemap</li><li>Phone, social links and footer</li><li>Accessibility (axe scan) and contrast</li><li>Images, fonts and unused scripts</li><li>CSS rules and project clean-up</li><li>Old site vs new site (redesign mode)</li></ul></div></div>
</main>
<script>
var cl=document.getElementById('clear');if(cl)cl.addEventListener('click',function(){if(!confirm('Delete all saved reports? This removes every report folder and cannot be undone.'))return;cl.disabled=true;fetch('/clear-reports',{method:'POST'}).then(function(r){return r.json()}).then(function(j){if(j.error){alert(j.error);cl.disabled=false;return}document.getElementById('recentbox').remove()}).catch(function(){alert('Could not delete the reports.');cl.disabled=false})});
var pj=document.getElementById('project'),ul=document.getElementById('url');
var $=function(id){return document.getElementById(id)};
function target(){var t=document.querySelector('input[name=target]:checked');return t?t.value:'local'}
function pageUrl(){var p=$('path').value.trim()||'/';if(p.indexOf('http://')===0||p.indexOf('https://')===0)return p;var base=$(target()).value.trim();if(!base)return '';if(base.charAt(base.length-1)!=='/')base+='/';try{return new URL(p,base).href}catch(e){return ''}}
function syncUrl(){var u=pageUrl();ul.value=u;$('urlhint').textContent=u?'Will check: '+u:'Add the '+target()+' link above first.'}
function linksKey(){return 'cr-links:'+(pj.value||$('local').value)}
function saveLinks(){try{localStorage.setItem(linksKey(),JSON.stringify({local:$('local').value,vercel:$('vercel').value,live:$('live').value}))}catch(e){}}
function restoreLinks(){try{var s=JSON.parse(localStorage.getItem(linksKey())||'null');if(s){if(s.local)$('local').value=s.local;if(s.vercel)$('vercel').value=s.vercel;if(s.live)$('live').value=s.live}}catch(e){}}
function loadInfo(){syncUrl();document.getElementById('projhint').textContent='Looking for the project…';fetch('/project-info?path='+encodeURIComponent(pj.value)+'&url='+encodeURIComponent(ul.value||$('local').value)).then(function(r){return r.json()}).then(function(i){document.getElementById('sitename').textContent=i.exists?i.siteName:'No project selected';var h;if(i.exists){h=(pj.value?'Project: ':'Detected project: ')+i.siteName+' ('+i.project+')'+(i.phone?' · phone '+i.phone:'')+(i.legal?' · legal site':'')}else if(pj.value){h='No _config.yml in this folder. Check the path, or leave it empty to auto-detect.'}else{h='No local project matches this link. Page checks will run; the code checks (SCSS, front matter, config) are skipped.'}document.getElementById('projhint').textContent=h;if(i.project&&!pj.value)pj.value=i.project;restoreLinks();if(!$('live').value&&i.live)$('live').value=i.live;document.getElementById('cob').value=i.cob;syncUrl()})}
pj.addEventListener('change',loadInfo);$('local').addEventListener('change',function(){saveLinks();loadInfo()});['vercel','live'].forEach(function(id){$(id).addEventListener('input',function(){saveLinks();syncUrl()})});$('path').addEventListener('input',syncUrl);[].forEach.call(document.querySelectorAll('input[name=target]'),function(r){r.addEventListener('change',syncUrl)});syncUrl();
var psb=document.getElementById('pagespeed');psb.addEventListener('change',function(){document.getElementById('psopts').classList.toggle('on',psb.checked)});try{document.getElementById('psKey').value=localStorage.getItem('cr-pskey')||''}catch(e){}
var rd=document.getElementById('redesign');rd.addEventListener('change',function(){document.getElementById('rd').classList.toggle('on',rd.checked)});
var picked=[];var drop=document.getElementById('drop'),fin=document.getElementById('cobfiles'),flist=document.getElementById('filelist');
function addFiles(list){[].forEach.call(list,function(f){if(!/\\.(pdf|docx|txt|md|html?)$/i.test(f.name)){alert(f.name+': use .pdf, .docx, .txt or .md.');return}picked=picked.filter(function(p){return p.name!==f.name});picked.push(f)});renderFiles()}
function renderFiles(){flist.innerHTML='';picked.forEach(function(f,i){var li=document.createElement('li');li.innerHTML='<span>'+f.name.replace(/</g,'&lt;')+' · '+Math.ceil(f.size/1024)+' KB</span>';var b=document.createElement('button');b.type='button';b.textContent='Remove';b.onclick=function(){picked.splice(i,1);renderFiles()};li.appendChild(b);flist.appendChild(li)})}
fin.addEventListener('change',function(){addFiles(fin.files);fin.value=''});
['dragenter','dragover'].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.add('over')})});
['dragleave','drop'].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.remove('over')})});
drop.addEventListener('drop',function(e){addFiles(e.dataTransfer.files)});
function readFiles(){return Promise.all(picked.map(function(f){return new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res({name:f.name,data:String(r.result).split(',')[1]})};r.onerror=rej;r.readAsDataURL(f)})}))}
document.getElementById('f').addEventListener('submit',function(e){e.preventDefault();syncUrl();saveLinks();if(!ul.value){alert('Add the '+target()+' link first.');return}if(($('liveCompare').checked||$('redesign').checked)&&!$('live').value.trim()){alert('Add the Live link to compare with the live site.');return}var fd=new FormData(e.target);var body={url:ul.value,target:target(),path:$('path').value.trim()||'/',local:$('local').value.trim(),vercel:$('vercel').value.trim(),full:fd.get('scope')==='full',project:fd.get('project'),external:!!fd.get('external'),w3c:!!fd.get('w3c'),prodBuild:!!fd.get('prodBuild'),redesign:!!fd.get('redesign'),liveCompare:!!fd.get('liveCompare'),pagespeed:!!fd.get('pagespeed'),psPages:fd.get('psPages'),psEngine:fd.get('psEngine'),psKey:$('psKey').value.trim(),live:$('live').value.trim(),cob:fd.get('cob')};try{localStorage.setItem('cr-pskey',$('psKey').value.trim())}catch(e){}
readFiles().then(function(files){body.files=body.redesign?files:[];start(body)})});
var HOSTED=${HOSTED ? 'true' : 'false'};
try{if($('qapw'))$('qapw').value=localStorage.getItem('cr-qapw')||''}catch(e){}
function b64url(b64,type){var bin=atob(b64),a=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return URL.createObjectURL(new Blob([a],{type:type}))}
function startHosted(body){var go=$('go'),st=$('status'),log=$('log'),sum=$('sum'),done=$('done');go.disabled=true;go.textContent='Running… (1–3 minutes)';st.style.display='block';log.style.display='block';log.textContent='Running the checklist online. This takes 1–3 minutes; keep this page open.';done.style.display='none';sum.textContent='Running…';
var pw=$('qapw').value;try{localStorage.setItem('cr-qapw',pw)}catch(e){}
fetch('/run',{method:'POST',headers:{'content-type':'application/json','x-qa-password':pw},body:JSON.stringify(body)}).then(function(r){return r.json()}).then(function(j){go.disabled=false;go.textContent='Run checklist';log.textContent=(j.log||[]).join(String.fromCharCode(10));if(j.state!=='done'){sum.textContent='Error: '+(j.error||'the run failed');return}
sum.textContent=(j.verdict||'')+' · '+j.fails+' failures · '+j.warns+' warnings · '+j.passed+' rules passed';
var f=j.files||{},T=[['report.html','Open report','text/html'],['checklist-status.html','Open checklist status','text/html'],['live-compare.html','Open live comparison','text/html'],['pagespeed.html','Open PageSpeed report','text/html'],['site-qa-report.pdf','Download PDF report','application/pdf'],['checklist-status.md','Download status table','text/markdown'],['fix-prompt.md','Download fix prompt','text/markdown']];
var h='';T.forEach(function(t){if(!f[t[0]])return;var url=b64url(f[t[0]],t[2]);h+='<a href="'+url+'" '+(t[2]==='text/html'?'target="_blank"':'download="'+t[0]+'"')+'>'+t[1]+'</a>'});done.innerHTML=h;done.style.display='block'}).catch(function(e){go.disabled=false;go.textContent='Run checklist';sum.textContent='Error: '+e.message})}
function start(body){if(HOSTED)return startHosted(body);
var go=document.getElementById('go');go.disabled=true;go.textContent='Running…';var st=document.getElementById('status'),log=document.getElementById('log'),sum=document.getElementById('sum'),done=document.getElementById('done');st.style.display='block';log.style.display='block';log.textContent='';done.style.display='none';sum.textContent='Running…';
fetch('/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json()}).then(function(j){var t=setInterval(function(){fetch('/status?id='+j.id).then(function(r){return r.json()}).then(function(s){log.textContent=s.log.join('\\n');log.scrollTop=log.scrollHeight;if(s.state==='done'){clearInterval(t);go.disabled=false;go.textContent='Run checklist';sum.textContent=s.fails+' failures · '+s.warns+' warnings · '+s.passed+' rules passed';done.innerHTML='<a href="'+s.report+'" target="_blank">Open report</a>'+(s.status?'<a href="'+s.status+'" target="_blank">Open checklist status ('+s.verdict+')</a>':'')+(s.pdf?'<a href="'+s.pdf+'" download>Download PDF report</a>':'')+(s.compare?'<a href="'+s.compare+'" target="_blank">Open live comparison</a>':'')+(s.pagespeed?'<a href="'+s.pagespeed+'" target="_blank">Open PageSpeed report</a>':'')+'<a href="'+s.prompt+'" target="_blank">Open fix prompt</a><a href="#" id="cp">Copy fix prompt</a>';done.style.display='block';document.getElementById('cp').onclick=function(ev){ev.preventDefault();fetch(s.prompt).then(function(r){return r.text()}).then(function(tx){navigator.clipboard.writeText(tx);ev.target.textContent='Copied ✓'})};window.open(s.report,'_blank')}else if(s.state==='error'){clearInterval(t);go.disabled=false;go.textContent='Run checklist';sum.textContent='Error: '+s.error}})},1000)})}
</script></body></html>`;
}

// The run steps, shared by the PC version (background job) and the hosted version (one request).
function pipeline(input, log) {
	const opts = { url: input.url, full: input.full, project: input.project, external: input.external, w3c: input.w3c, prodBuild: input.prodBuild !== false, redesign: input.redesign };
	if (input.maxPages) opts.maxPages = input.maxPages;
	if (input.redesign) {
		opts.live = input.live;
		// Online: never read the shared COB folder (other clients' documents)
		opts.cob = HOSTED ? path.join(require('os').tmpdir(), 'checklist-no-cob') : input.cob || projectInfo(input.project, input.url).cob;
		const files = Array.isArray(input.files) ? input.files : [];
		if (files.length) {
			fs.mkdirSync(opts.cob, { recursive: true });
			for (const f of files) {
				const name = path.basename(String(f.name || '')).replace(/[^\w.\- ()]/g, '_');
				if (!/\.(pdf|docx|txt|md|html?)$/i.test(name) || !f.data) continue;
				fs.writeFileSync(path.join(opts.cob, name), Buffer.from(f.data, 'base64'));
				log('COB uploaded: ' + name + ' → ' + opts.cob);
			}
		}
	}
	if (input.redesign && !opts.live) opts.live = input.live;
	return run(opts, log).then(async (r) => {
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
				Object.assign(input, { project: '', prodBuild: false, files: [], cob: '', psEngine: 'psi', psKey: process.env.PAGESPEED_API_KEY || '', maxPages: parseInt(process.env.HOSTED_MAX_PAGES || '10', 10) });
				const lines = [];
				// Temp storage: keep only the 5 newest run folders (no deleting while a run is writing)
				try {
					const old = fs.existsSync(REPORTS) ? fs.readdirSync(REPORTS).filter((d) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}T/.test(d)).sort().slice(0, -5) : [];
					for (const d of old) fs.rmSync(path.join(REPORTS, d), { recursive: true, force: true });
				} catch (e) {}
				try {
					const { r, out } = await pipeline(input, (m) => lines.push(m));
					const files = {};
					for (const f of ['report.html', 'checklist-status.html', 'checklist-status.md', 'fix-prompt.md', 'pagespeed.html', 'live-compare.html', 'site-qa-report.pdf']) {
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
