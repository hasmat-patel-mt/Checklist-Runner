const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const codeHtml = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const linkify = (h) => h.replace(/(https?:\/\/[^\s<]+[^\s<.,)])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
const pl = (n, one, many) => n + ' ' + (n === 1 ? one : many);

const STATUS = {
	fix: { label: 'Must fix', cls: 'fix' },
	client: { label: 'Ask the client', cls: 'client' },
	look: { label: 'Worth a look', cls: 'look' },
};

const ICON = {
	logo: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
	check: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 12.5l3 3 5-6"/></svg>',
	chev: '<svg class="chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
	copy: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
	moon: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.500 10.500z"/></svg>',
	search: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.500-3.500"/></svg>',
	visitor: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
	redesign: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h13l-3-3M20 17H7l3 3"/></svg>',
	seo: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V10M10 19V5M16 19v-6M22 19H2"/></svg>',
	speed: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3L5 14h6l-1 7 8-11h-6z"/></svg>',
	code: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/></svg>',
	cleanup: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
	hand: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></svg>',
};

const CSS = `
:root{--bg:#F2F2F2;--surface:#ffffff;--surface2:#F7F7F7;--text:#000000;--muted:#464646;--line:#D9D9D9;--brand:#000000;--brandhover:#E70000;--accent:#C40000;--accentbg:#FDE8E8;--fix:#B0271E;--fixbg:#fdecea;--look:#8A5206;--lookbg:#fff4dc;--client:#5b3fa0;--clientbg:#f0ebfb;--ok:#1B6B3C;--okbg:#e6f5ec;--codebg:#F2F2F2;--shadow:0 1px 2px rgba(0,0,0,.06),0 1px 3px rgba(0,0,0,.08);--track:#D9D9D9}
[data-theme=dark]{--bg:#000000;--surface:#111111;--surface2:#1C1C1C;--text:#FFFFFF;--muted:#C9C9C9;--line:#333333;--brand:#000000;--brandhover:#E70000;--accent:#FF4D4D;--accentbg:#3A1010;--fix:#ff8a7e;--fixbg:#3a1d1c;--look:#f2bd5b;--lookbg:#33280f;--client:#b9a2f5;--clientbg:#2a2145;--ok:#5fd08e;--okbg:#14301f;--codebg:#1C1C1C;--shadow:0 1px 2px rgba(0,0,0,.6);--track:#333333}
*{box-sizing:border-box}
html{scroll-behavior:smooth;scroll-padding-top:76px}
body{margin:0;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:15px;line-height:1.55;color:var(--text);background:var(--bg);-webkit-font-smoothing:antialiased}
a{color:var(--accent)}
code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.88em;background:var(--codebg);border-radius:4px;padding:1px 5px}
button{font:inherit;cursor:pointer}
.topbar{position:sticky;top:0;z-index:20;background:var(--surface);border-bottom:1px solid var(--line)}
.topbar .in{max-width:1240px;margin:0 auto;padding:0 28px;height:60px;display:flex;align-items:center;gap:14px}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;font-size:15px;letter-spacing:-.01em;color:var(--text);text-decoration:none}
.logo{width:30px;height:30px;border-radius:8px;background:#E70000;color:#fff;display:flex;align-items:center;justify-content:center}
.crumb{color:var(--muted);font-size:14px;padding-left:14px;border-left:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1 1 auto}
.btn{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 14px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--text);font-size:14px;font-weight:600;text-decoration:none;white-space:nowrap}
.btn:hover{background:var(--surface2)}
.btn.primary{background:var(--brand);border-color:var(--brand);color:#fff}
.btn.primary:hover{background:var(--brandhover);border-color:var(--brandhover)}
.btn.icon{width:36px;padding:0;justify-content:center}
.hero{background:var(--surface);border-bottom:1px solid var(--line)}
.hero .in{max-width:1240px;margin:0 auto;padding:36px 28px;display:flex;align-items:center;gap:40px;flex-wrap:wrap}
.hero-main{flex:1 1 480px}
.eyebrow{font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);margin:0 0 8px}
.hero h1{font-size:32px;line-height:1.15;letter-spacing:-.02em;margin:0 0 12px}
.verdict{font-size:18px;line-height:1.5;color:var(--text);margin:0 0 16px;max-width:680px}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{font-size:13px;color:var(--muted);background:var(--surface2);border:1px solid var(--line);border-radius:999px;padding:4px 12px}
.score{flex:0 0 auto;display:flex;align-items:center;gap:20px;background:var(--surface2);border:1px solid var(--line);border-radius:16px;padding:20px 26px}
.ring{position:relative;width:120px;height:120px}
.ring svg{transform:rotate(-90deg)}
.ring .num{position:absolute;top:0;left:0;width:120px;height:120px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:30px;font-weight:700;letter-spacing:-.02em;line-height:1}
.ring .num small{font-size:11px;font-weight:600;color:var(--muted);letter-spacing:.06em;text-transform:uppercase;margin-top:5px}
.score-text b{display:block;font-size:16px}
.score-text span{display:block;font-size:13px;color:var(--muted);max-width:190px}
.wrap{max-width:1240px;margin:0 auto;padding:28px 28px 80px}
.stats{display:flex;gap:16px;flex-wrap:wrap;margin:0 0 28px}
.stat{flex:1 1 200px;display:flex;align-items:center;gap:14px;text-align:left;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:16px 18px;box-shadow:var(--shadow);color:var(--text)}
.stat:hover{border-color:var(--accent)}
.stat.active{border-color:var(--accent);box-shadow:0 0 0 3px var(--accentbg)}
.stat .dot{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:18px;flex:0 0 auto}
.stat.fix .dot{background:var(--fixbg);color:var(--fix)}.stat.look .dot{background:var(--lookbg);color:var(--look)}.stat.client .dot{background:var(--clientbg);color:var(--client)}.stat.ok .dot{background:var(--okbg);color:var(--ok)}
.stat b{display:block;font-size:15px}
.stat span{display:block;font-size:13px;color:var(--muted);line-height:1.35}
.layout{display:flex;gap:32px;align-items:flex-start}
.side{flex:0 0 250px;position:sticky;top:84px}
.main{flex:1 1 auto;min-width:0}
.panel{background:var(--surface);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);padding:16px 18px;margin:0 0 16px}
.panel h6{margin:0 0 10px;font-size:12px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--muted)}
.prog-row{display:flex;justify-content:space-between;font-size:13px;color:var(--muted);margin:0 0 6px}
.prog-row b{color:var(--text)}
.bar{height:8px;background:var(--track);border-radius:999px;overflow:hidden}
.bar i{display:block;height:100%;width:0;background:var(--accent);border-radius:999px;transition:width .25s}
.done>.tl-progress .bar i,.bar.done i{background:var(--ok)}
.linkbtn{background:none;border:0;padding:0;margin-top:10px;font-size:13px;color:var(--muted);text-decoration:underline}
.sidenav a{display:flex;align-items:center;gap:10px;padding:8px 10px;margin:0 -10px;border-radius:8px;color:var(--text);text-decoration:none;font-size:14px;font-weight:500}
.sidenav a:hover{background:var(--surface2)}
.sidenav a svg{color:var(--muted);flex:0 0 auto}
.sidenav a span{flex:1 1 auto}
.sidenav a b{font-size:12px;font-weight:600;color:var(--muted);background:var(--surface2);border:1px solid var(--line);border-radius:999px;padding:0 8px}
.sidenav hr{border:0;border-top:1px solid var(--line);margin:8px 0}
.toolbar{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:0 0 20px}
.pills{display:flex;gap:4px;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:4px}
.pills button{border:0;background:none;color:var(--muted);font-size:14px;font-weight:600;border-radius:7px;padding:6px 12px}
.pills button.on{background:var(--accentbg);color:var(--accent)}
.search{flex:1 1 220px;display:flex;align-items:center;gap:8px;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:0 12px;height:42px;color:var(--muted)}
.search input{flex:1 1 auto;border:0;outline:0;background:none;color:var(--text);font:inherit}
.start{background:var(--surface);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);padding:20px 22px;margin:0 0 28px}
.start h2{margin:0 0 4px;font-size:18px}
.sub{margin:0 0 14px;color:var(--muted)}
.start ol{margin:0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:10px}
.start li{flex:1 1 280px}
.start li a{display:flex;align-items:center;gap:12px;background:var(--surface2);border:1px solid var(--line);border-radius:10px;padding:10px 14px;color:var(--text);text-decoration:none;font-weight:600;font-size:14px}
.start li a:hover{border-color:var(--accent)}
.start li i{font-style:normal;flex:0 0 26px;height:26px;border-radius:999px;background:var(--fixbg);color:var(--fix);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700}
.start li span{flex:1 1 auto}
.start li small{color:var(--muted);font-weight:500;white-space:nowrap}
.area{margin:0 0 32px}
.area-head{display:flex;align-items:center;gap:12px;margin:0 0 4px}
.area-head .ico{width:34px;height:34px;border-radius:10px;background:var(--accentbg);color:var(--accent);display:flex;align-items:center;justify-content:center;flex:0 0 auto}
.area-head h2{margin:0;font-size:20px;letter-spacing:-.01em;flex:1 1 auto}
.area-head small{color:var(--muted);font-size:13px}
.area>.sub{margin-left:46px}
.problem{background:var(--surface);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);margin:0 0 12px;overflow:hidden}
.problem>summary{list-style:none;display:flex;align-items:flex-start;gap:14px;padding:16px 18px;cursor:pointer}
.problem>summary::-webkit-details-marker{display:none}
.problem>summary:hover{background:var(--surface2)}
.stripe{flex:0 0 4px;align-self:stretch;border-radius:4px;background:var(--line)}
.problem.fix .stripe{background:var(--fix)}.problem.look .stripe{background:var(--look)}.problem.client .stripe{background:var(--client)}
.ptitle{flex:1 1 auto;min-width:0}
.ptitle h3{margin:0 0 2px;font-size:16px;line-height:1.35}
.ptitle p{margin:0;color:var(--muted);font-size:14px}
.pmeta{flex:0 0 auto;display:flex;align-items:center;gap:10px;color:var(--muted);font-size:13px;white-space:nowrap}
.pill{font-size:12px;font-weight:700;border-radius:999px;padding:3px 10px;white-space:nowrap}
.pill.fix{background:var(--fixbg);color:var(--fix)}.pill.look{background:var(--lookbg);color:var(--look)}.pill.client{background:var(--clientbg);color:var(--client)}
.tick{font-weight:600;color:var(--text)}
.problem.alldone .tick{color:var(--ok)}
.chev{transition:transform .15s;color:var(--muted)}
.problem[open] .chev{transform:rotate(90deg)}
.pbody{padding:0 18px 18px 36px}
.todo{background:var(--accentbg);border-radius:10px;padding:10px 14px;margin:0 0 14px;font-size:14.500px}
.todo b{color:var(--accent)}
.tl{margin:0}
.tl-head{display:flex;align-items:center;gap:10px;margin:0 0 6px}
.tl-icon{color:var(--muted);display:flex}
.tl-head h5{margin:0;font-size:14px;font-weight:700;flex:1 1 auto}
.tl-btn{background:var(--surface2);color:var(--text);border:1px solid var(--line);border-radius:7px;padding:5px 11px;font-size:13px;font-weight:600}
.tl-btn:hover{border-color:var(--accent)}
.tl-progress{display:flex;align-items:center;gap:10px;margin:0 0 6px}
.tl-pct{flex:0 0 34px;font-size:11px;font-weight:600;color:var(--muted)}
.tl-progress .bar{flex:1 1 auto}
.tl-item{display:flex;align-items:flex-start;gap:12px;padding:7px 10px;margin:0 -10px;border-radius:8px;font-size:14.500px;cursor:pointer}
.tl-item:hover{background:var(--surface2)}
.tl-item input{flex:0 0 16px;width:16px;height:16px;margin:3px 0 0;accent-color:var(--accent);cursor:pointer}
.tl-text{min-width:0;overflow-wrap:anywhere}
.tl-item.checked .tl-text{text-decoration:line-through;color:var(--muted)}
.tl-item.tl-extra{display:none}
.tl.show-all .tl-item.tl-extra{display:flex}
.tl.hide-checked .tl-item.checked{display:none}
.tl.show-all .tl-more{display:none}
.tl-more{margin:6px 0 0}
.loc{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12.500px;background:var(--codebg);border-radius:5px;padding:2px 7px;word-break:break-all}
.lines{color:var(--muted)}
.sel{display:block;color:var(--muted);font-size:12px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;margin-top:2px}
.tech{margin-top:14px;border-top:1px dashed var(--line);padding-top:10px}
.tech>summary{cursor:pointer;color:var(--muted);font-size:13px;font-weight:600}
.ruleref{font-size:13px;color:var(--muted)}
.tablewrap{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:13px;margin-top:6px}
th,td{text-align:left;padding:7px 10px;border-top:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600;background:var(--surface2)}
td.where{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;word-break:break-all;max-width:240px}
.section-title{display:flex;align-items:baseline;gap:10px;margin:40px 0 4px}
.section-title h2{margin:0;font-size:20px;letter-spacing:-.01em}
.section-title small{color:var(--muted)}
.manual .panel{padding:18px 20px}
.fold{background:var(--surface);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);margin:0 0 12px}
.fold>summary{list-style:none;display:flex;align-items:center;gap:10px;padding:16px 18px;cursor:pointer;font-weight:700;font-size:16px}
.fold>summary::-webkit-details-marker{display:none}
.fold>summary span{flex:1 1 auto}
.fold>summary small{font-weight:500;color:var(--muted);font-size:13px}
.fold[open]>summary .chev{transform:rotate(90deg)}
.fold-body{padding:0 18px 18px}
.passlist{list-style:none;margin:0;padding:0}
.passlist li{display:flex;gap:10px;padding:8px 0;border-top:1px solid var(--line);font-size:14.500px}
.passlist li::before{content:"✓";color:var(--ok);font-weight:700}
.passlist li small{color:var(--muted);white-space:nowrap;margin-left:auto}
pre{white-space:pre-wrap;background:var(--surface2);border:1px solid var(--line);border-radius:10px;padding:16px;font-size:12.500px;line-height:1.5;max-height:420px;overflow:auto;margin:12px 0 0}
.actions{display:flex;gap:10px;flex-wrap:wrap}
.empty{display:none;text-align:center;color:var(--muted);padding:32px;background:var(--surface);border:1px dashed var(--line);border-radius:14px}
.foot{text-align:center;color:var(--muted);font-size:13px;margin-top:48px}
.hidden{display:none}
@media (max-width:980px){.side{display:none}.hero .in{padding:28px 20px}.wrap{padding:20px 20px 60px}.topbar .in{padding:0 20px}.crumb,.btn .lbl{display:none}.hero h1{font-size:26px}.pbody{padding-left:18px}.pmeta .places{display:none}.area>.sub{margin-left:0}}
@media print{.topbar,.side,.toolbar,.tl-btn,.linkbtn{display:none}.problem,.panel,.fold,.start,.stat{box-shadow:none}body{background:#fff}}
`;

const JS = `
(function(){
var root=document.documentElement;
function store(k,v){try{if(v===undefined)return localStorage.getItem(k);if(v)localStorage.setItem(k,v===true?'1':v);else localStorage.removeItem(k)}catch(e){return null}}
var th=store('clr-theme')||(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');root.setAttribute('data-theme',th);
document.getElementById('theme').addEventListener('click',function(){th=th==='dark'?'light':'dark';root.setAttribute('data-theme',th);store('clr-theme',th)});
function keyOf(b){var tl=b.closest('.tl');return (tl.getAttribute('data-persist')==='project'?'clr-manual|'+PKEY+'|':'clr-run-'+STAMP+'|')+b.getAttribute('data-key')}
function pct(a,b){return b?Math.round(a*100/b):0}
function update(tl){var all=tl.querySelectorAll('.tl-item input'),n=0;all.forEach(function(b){b.closest('.tl-item').classList.toggle('checked',b.checked);if(b.checked)n++});var p=pct(n,all.length);tl.querySelector('.tl-pct').textContent=p+'%';tl.querySelector('.bar i').style.width=p+'%';tl.classList.toggle('done',p===100);var card=tl.closest('.problem');if(card){card.querySelector('.tick').textContent=n+'/'+all.length;card.classList.toggle('alldone',p===100)}}
function overall(){var all=document.querySelectorAll('.tl-item input'),n=0;all.forEach(function(b){if(b.checked)n++});var p=pct(n,all.length);document.getElementById('ov-count').textContent=n+' of '+all.length;document.getElementById('ov-pct').textContent=p+'%';var bar=document.getElementById('ov-bar');bar.firstChild.style.width=p+'%';bar.classList.toggle('done',p===100)}
document.querySelectorAll('.tl').forEach(function(tl){
tl.querySelectorAll('.tl-item input').forEach(function(b){b.checked=!!store(keyOf(b));b.addEventListener('change',function(){store(keyOf(b),b.checked);update(tl);overall()})});
var h=tl.querySelector('.tl-hide');h.addEventListener('click',function(){var on=tl.classList.toggle('hide-checked');h.textContent=on?'Show checked items ('+tl.querySelectorAll('.tl-item input:checked').length+')':'Hide checked items'});
var m=tl.querySelector('.tl-more');if(m)m.addEventListener('click',function(){tl.classList.add('show-all')});
update(tl)});
overall();
document.getElementById('reset').addEventListener('click',function(){if(!confirm('Untick every item in this report?'))return;document.querySelectorAll('.tl-item input').forEach(function(b){b.checked=false;store(keyOf(b),false)});document.querySelectorAll('.tl').forEach(update);overall()});
var filter='all',q='';
function apply(){var shown=0;document.querySelectorAll('.problem').forEach(function(c){var ok=(filter==='all'||c.getAttribute('data-status')===filter)&&(!q||c.textContent.toLowerCase().indexOf(q)>-1);c.classList.toggle('hidden',!ok);if(ok)shown++});
document.querySelectorAll('.area').forEach(function(a){a.classList.toggle('hidden',!a.querySelector('.problem:not(.hidden)'))});
document.getElementById('empty').style.display=shown?'none':'block';
document.querySelectorAll('[data-filter]').forEach(function(b){var on=b.getAttribute('data-filter')===filter;b.classList.toggle('on',on);b.classList.toggle('active',on&&filter!=='all')})}
document.querySelectorAll('[data-filter]').forEach(function(b){b.addEventListener('click',function(){var f=b.getAttribute('data-filter');filter=(filter===f&&b.classList.contains('stat'))?'all':f;apply();if(b.classList.contains('stat'))document.getElementById('problems').scrollIntoView()})});
document.getElementById('q').addEventListener('input',function(e){q=e.target.value.trim().toLowerCase();apply()});
var ex=document.getElementById('expand');ex.addEventListener('click',function(){var open=ex.getAttribute('data-open')!=='1';document.querySelectorAll('.problem').forEach(function(c){c.open=open});ex.setAttribute('data-open',open?'1':'0');ex.textContent=open?'Collapse all':'Expand all'});
function openHash(){var el=location.hash&&document.getElementById(location.hash.slice(1));if(el&&el.tagName==='DETAILS')el.open=true}
window.addEventListener('hashchange',openHash);openHash();
document.querySelectorAll('.copy').forEach(function(b){b.addEventListener('click',function(){var t=document.getElementById('prompt').textContent;navigator.clipboard.writeText(t).then(function(){var l=b.querySelector('.lbl')||b;var old=l.textContent;l.textContent='Copied';setTimeout(function(){l.textContent=old},1800)})})});
})();
`;

function checklistHtml(key, title, items, persist) {
	const SHOW = 8;
	const body = items.map((it, k) => '<label class="tl-item' + (k >= SHOW ? ' tl-extra' : '') + '"><input type="checkbox" data-key="' + esc(key + '|' + it.id) + '"><span class="tl-text">' + it.html + '</span></label>').join('');
	return (
		'<div class="tl" data-persist="' + persist + '">' +
		'<div class="tl-head"><span class="tl-icon">' + ICON.check + '</span><h5>' + esc(title) + '</h5><button type="button" class="tl-btn tl-hide">Hide checked items</button></div>' +
		'<div class="tl-progress"><span class="tl-pct">0%</span><div class="bar"><i></i></div></div>' +
		body +
		(items.length > SHOW ? '<button type="button" class="tl-btn tl-more">Show ' + (items.length - SHOW) + ' more items</button>' : '') +
		'</div>'
	);
}

function problemHtml(p, open) {
	const st = STATUS[p.status];
	const items = p.rows.map((r, k) => ({
		id: k + '|' + r.loc,
		html: '<span class="loc">' + esc(r.loc) + '</span>' + (r.lines ? ' <span class="lines">' + esc(r.lines) + '</span>' : '') + (r.found ? ' <span class="found">' + linkify(codeHtml(r.found)) + '</span>' : '') + (r.extra ? '<span class="sel">' + esc(r.extra) + '</span>' : ''),
	}));
	return (
		'<details class="problem ' + st.cls + '" id="' + esc(p.id) + '" data-status="' + p.status + '"' + (open ? ' open' : '') + '>' +
		'<summary><span class="stripe"></span><div class="ptitle"><h3>' + esc(p.title) + '</h3>' + (p.why ? '<p>' + esc(p.why) + '</p>' : '') + '</div>' +
		'<div class="pmeta"><span class="pill ' + st.cls + '">' + st.label + '</span><span class="places">' + esc(p.places) + '</span><span class="tick">0/' + items.length + '</span>' + ICON.chev + '</div></summary>' +
		'<div class="pbody">' +
		(p.todo ? '<div class="todo"><b>What to do:</b> ' + codeHtml(p.todo) + '</div>' : '') +
		checklistHtml(p.id, 'Where to fix', items, 'run') +
		'<details class="tech"><summary>Technical details for the developer</summary><p class="ruleref">Rule ' + esc(p.id) + ': ' + codeHtml(p.rule ? p.rule.rule : '') + '</p><div class="tablewrap"><table><thead><tr><th>Where</th><th>Found</th><th>Fix</th></tr></thead><tbody>' +
		p.list.slice(0, 200).map((i) => '<tr><td class="where">' + esc(i.where) + '</td><td>' + codeHtml(i.detail) + '</td><td>' + linkify(codeHtml(i.fix)) + '</td></tr>').join('') +
		'</tbody></table></div>' + (p.list.length > 200 ? '<p class="ruleref">Showing the first 200 of ' + p.list.length + '. The full list is in results.json.</p>' : '') + '</details>' +
		'</div></details>'
	);
}

function renderHtml(c) {
	const { problems, areas, passed, manualBySec, top } = c;
	const count = (s) => problems.filter((p) => p.status === s).length;
	const nFix = count('fix'), nLook = count('look'), nClient = count('client');
	const totalChecks = passed.length + problems.length;
	const score = totalChecks ? Math.round((passed.length * 100) / totalChecks) : 100;
	const CIRC = 326.73;
	const ringColor = score >= 80 ? 'var(--ok)' : score >= 50 ? 'var(--look)' : 'var(--fix)';
	const manualCount = [...manualBySec.values()].reduce((n, l) => n + l.length, 0);
	const topIds = new Set(top.map((p) => p.id));

	const areaBlocks = areas
		.map((a) => {
			const ps = problems.filter((p) => p.area === a.key);
			if (!ps.length) return '';
			const f = ps.filter((p) => p.status === 'fix').length;
			return '<section class="area" id="area-' + a.key + '"><div class="area-head"><span class="ico">' + ICON[a.key] + '</span><h2>' + esc(a.title) + '</h2><small>' + pl(ps.length, 'problem', 'problems') + (f ? ' · ' + f + ' must fix' : '') + '</small></div><p class="sub">' + esc(a.intro) + '</p>' + ps.map((p) => problemHtml(p, topIds.has(p.id) && p === top[0])).join('') + '</section>';
		})
		.join('');

	const nav = areas
		.map((a) => {
			const n = problems.filter((p) => p.area === a.key).length;
			return n ? '<a href="#area-' + a.key + '">' + ICON[a.key] + '<span>' + esc(a.title) + '</span><b>' + n + '</b></a>' : '';
		})
		.join('');

	const manualHtml = [...manualBySec].map(([sec, rs]) => '<div class="panel">' + checklistHtml('manual', sec, rs.map((r) => ({ id: r.id, html: codeHtml(r.rule) + ' <span class="ruleref">' + esc(r.id) + '</span>' })), 'project') + '</div>').join('');

	return `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(c.site)} · Website check · ${esc(c.when)}</title>
<style>${CSS}</style></head><body>
<div class="topbar"><div class="in">
<a class="brand" href="#top"><span class="logo">${ICON.logo}</span>Checklist Runner</a>
<span class="crumb">${esc(c.site)} · ${esc(c.when)}</span>
<button type="button" class="btn icon" id="theme" title="Light / dark" aria-label="Switch light or dark theme">${ICON.moon}</button>
<a class="btn" href="report.md" download><span class="lbl">Download report</span><span aria-hidden="true">↓</span></a>
<button type="button" class="btn primary copy">${ICON.copy}<span class="lbl">Copy fix prompt</span></button>
</div></div>
<div class="hero" id="top"><div class="in">
<div class="hero-main">
<p class="eyebrow">Website check</p>
<h1>${esc(c.site)}</h1>
<p class="verdict">${esc(c.verdict)}</p>
<div class="chips"><span class="chip">${esc(c.scopeLabel)}</span><span class="chip">${esc(c.url)}</span><span class="chip">${esc(c.when)}</span>${c.redesign ? '<span class="chip">Compared with ' + esc(c.live) + '</span><span class="chip">' + (c.cob ? 'COB: ' + esc(c.cob) : 'No COB file found') + '</span>' : ''}</div>
</div>
<div class="score">
<div class="ring"><svg width="120" height="120" viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" fill="none" stroke="var(--track)" stroke-width="10"/><circle cx="60" cy="60" r="52" fill="none" stroke="${ringColor}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${CIRC}" stroke-dashoffset="${(CIRC * (100 - score)) / 100}"/></svg><div class="num">${score}<small>of 100</small></div></div>
<div class="score-text"><b>Health score</b><span>${passed.length} of ${totalChecks} automatic checks are clean.</span></div>
</div>
</div></div>
<div class="wrap">
<div class="stats">
<button type="button" class="stat fix" data-filter="fix"><span class="dot">${nFix}</span><span><b>Must fix</b><span>Breaks a project rule. Fix before launch.</span></span></button>
<button type="button" class="stat look" data-filter="look"><span class="dot">${nLook}</span><span><b>Worth a look</b><span>May be fine. Check it and decide.</span></span></button>
<button type="button" class="stat client" data-filter="client"><span class="dot">${nClient}</span><span><b>Ask the client</b><span>Needs content or details from the client.</span></span></button>
<a class="stat ok" href="#passed" style="text-decoration:none"><span class="dot">${passed.length}</span><span><b>Passed</b><span>Checks with nothing to fix.</span></span></a>
</div>
<div class="layout">
<aside class="side">
<div class="panel"><h6>Your progress</h6><div class="prog-row"><span><b id="ov-count">0 of 0</b> items ticked</span><span id="ov-pct">0%</span></div><div class="bar" id="ov-bar"><i></i></div><button type="button" class="linkbtn" id="reset">Untick all</button></div>
<div class="panel sidenav"><h6>Problems by area</h6>${nav}<hr><a href="#manual">${ICON.hand}<span>Check by hand</span><b>${manualCount}</b></a><a href="#passed">${ICON.check}<span>What passed</span><b>${passed.length}</b></a><a href="#fixprompt">${ICON.copy}<span>Fix prompt</span></a></div>
</aside>
<div class="main">
${top.length ? '<div class="start"><h2>Start here</h2><p class="sub">The most important problems: the ones visitors or Google will notice.</p><ol>' + top.map((p, k) => '<li><a href="#' + esc(p.id) + '"><i>' + (k + 1) + '</i><span>' + esc(p.title) + '</span><small>' + esc(p.places) + '</small></a></li>').join('') + '</ol></div>' : ''}
<div id="problems"></div>
${problems.length ? '<div class="toolbar"><div class="pills"><button type="button" data-filter="all" class="on">All ' + problems.length + '</button><button type="button" data-filter="fix">Must fix ' + nFix + '</button><button type="button" data-filter="look">Worth a look ' + nLook + '</button><button type="button" data-filter="client">Ask the client ' + nClient + '</button></div><label class="search">' + ICON.search + '<input type="search" id="q" placeholder="Search problems, files or pages" aria-label="Search problems"></label><button type="button" class="btn" id="expand">Expand all</button></div>' + areaBlocks + '<div class="empty" id="empty">Nothing matches this filter.</div>' : '<div class="toolbar hidden"><input id="q"><button id="expand"></button></div><div class="empty" id="empty" style="display:block">No problems found by the automatic checks.</div>'}
<div class="section-title" id="manual"><h2>Still to check by hand</h2><small>${manualCount} checks the runner cannot test. Ticks here are kept for the whole project.</small></div>
<div class="manual" style="margin-top:14px">${manualHtml}</div>
<div class="section-title"><h2>More</h2></div>
<div style="margin-top:14px">
<details class="fold" id="passed"><summary>${ICON.chev}<span>What passed</span><small>${passed.length} checks</small></summary><div class="fold-body"><ul class="passlist">${passed.map((r) => '<li><span>' + codeHtml(r.rule) + '</span><small>' + esc(r.id) + '</small></li>').join('')}</ul></div></details>
<details class="fold" id="fixprompt"><summary>${ICON.chev}<span>Fix prompt for Claude Code</span><small>Paste it into Claude Code in the project</small></summary><div class="fold-body"><div class="actions"><button type="button" class="btn primary copy">${ICON.copy}<span class="lbl">Copy fix prompt</span></button><a class="btn" href="fix-prompt.md" download>Download fix prompt</a></div><pre id="prompt">${esc(c.prompt)}</pre></div></details>
<details class="fold"><summary>${ICON.chev}<span>Pages checked</span><small>${c.pages.length}</small></summary><div class="fold-body"><ul class="passlist">${c.pages.map((p) => '<li><a href="' + esc(p) + '" target="_blank" rel="noopener">' + esc(p) + '</a></li>').join('')}</ul></div></details>
</div>
<p class="foot">Generated by Checklist Runner · ${esc(c.when)}</p>
</div></div></div>
<script>var STAMP=${JSON.stringify(c.stamp)},PKEY=${JSON.stringify(c.projectKey)};${JS}</script>
</body></html>`;
}

module.exports = { renderHtml };
