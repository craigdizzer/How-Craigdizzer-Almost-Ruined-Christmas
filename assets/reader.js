/* How Craigdizzer Almost Ruined Christmas: reader (adapted from the Chronicles reader) (paged + scroll, stable positions, settings, bookmarks, artwork viewer).
   Requires assets/manifest.js and assets/phase-config.js. Pages remain readable without JavaScript. */
(function(){
'use strict';
var D=document,W=window,H=D.documentElement,B=D.body;
var main=D.querySelector('main');if(!main)return;
var M=W.XM_MANIFEST||[];
var id=(location.pathname.split('/').pop()||'').replace(/\.html?$/,'');
var ci=-1;M.forEach(function(m,i){if(m.id===id)ci=i});
var me=M[ci]||{id:id,t:D.title,len:1};

/* ---------- storage (graceful when unavailable) ---------- */
var mem={};
function sget(k){try{var r=localStorage.getItem(k);return r?JSON.parse(r):null}catch(e){return mem[k]||null}}
function sset(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){mem[k]=v}}
var DEF={mode:'paged',fs:0,lh:0,theme:'original',w:'m',focus:false,swipe:true,calm:false};
var P=sget('xm-prefs');
if(!P){P={};try{if(localStorage.getItem('xm-mode')==='scroll')P.mode='scroll'}catch(e){}}
for(var k in DEF)if(P[k]===undefined)P[k]=DEF[k];
function savePrefs(){sset('xm-prefs',P)}
var done=sget('xm-done')||{};

/* ---------- helpers ---------- */
function mk(tag,cls,html){var e=D.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function pct(x){return Math.round(Math.max(0,Math.min(1,x))*100)}
function hasSel(){var s=W.getSelection&&W.getSelection();return !!(s&&!s.isCollapsed&&String(s)!=='')}
var toastEl=mk('div','rtoast');toastEl.setAttribute('role','status');var tt0;
function toast(t){toastEl.textContent=t;toastEl.classList.add('on');clearTimeout(tt0);tt0=setTimeout(function(){toastEl.classList.remove('on')},1800)}

/* ---------- stable block ids ---------- */
var kids=[].slice.call(main.children);
var lens=[],cum=[],tot=0;
kids.forEach(function(e,i){e.setAttribute('data-b',i);var l=(e.textContent||'').length+1;lens[i]=l;cum[i]=tot;tot+=l});
kids.forEach(function(e){if(e.tagName==='P'&&!e.className&&/:\s*$/.test(e.textContent)&&e.textContent.length<220)e.classList.add('lead')});
D.querySelectorAll('.group').forEach(function(g){var n=g.nextElementSibling;if(n&&n.tagName==='FIGURE')g.classList.add('prefig')});
var st=D.createElement('style');st.textContent='body.paged .group.prefig{display:none}';D.head.appendChild(st);

var pager=mk('div','pager'),inner=mk('div','pg-inner');
while(main.firstChild)inner.appendChild(main.firstChild);pager.appendChild(inner);main.appendChild(pager);
B.classList.add('rd');

/* ---------- typography / theme ---------- */
var WIDTH={s:'32rem',m:null,l:'46rem'};
function isPaged(){return B.classList.contains('paged')}
/* fallback: when the window is too small for page-by-page (e.g. 400% zoom), read in scrolling layout without changing the saved preference */
var forced=false;
function tooSmall(){return W.innerHeight<330||W.innerWidth<250}
function applyType(){
  var pg=P.mode==='paged';
  H.style.setProperty('--rfs',(P.fs||(pg?18:20))+'px');
  H.style.setProperty('--rlh',P.lh||(pg?1.55:1.68));
  var w=WIDTH[P.w]||(pg?'38rem':'36rem');H.style.setProperty('--rw',w);
  H.setAttribute('data-theme',P.theme);
  H.classList.toggle('focus',!!P.focus);H.classList.toggle('calm',!!P.calm);
  var meta=D.querySelector('meta[name=theme-color]');
  if(meta)meta.setAttribute('content',P.theme==='dark'?'#000000':P.theme==='sepia'?'#e9d9b4':'#101a3c');
  adapt();
}
H.style.setProperty('--pacc','#e02432');
/* keep historical colours legible on the chosen reader theme: hue is preserved, only lightness moves toward the theme text colour */
var texty=[].slice.call(main.querySelectorAll('*')).filter(function(e){for(var c=e.firstChild;c;c=c.nextSibling)if(c.nodeType===3&&/\S/.test(c.nodeValue))return true;return false}),adjusted=[];
function rgb(c){var m=c.match(/[\d.]+/g);return[+m[0],+m[1],+m[2]]}
function lin(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)}
function lum(c){return .2126*lin(c[0])+.7152*lin(c[1])+.0722*lin(c[2])}
function cr(a,b){var x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function adapt(){
  adjusted.forEach(function(e){e.style.removeProperty('color')});adjusted=[];
  var t=P.theme;if(t==='original')return;
  var bg=t==='dark'?[0,0,0]:[233,217,180],fg=t==='dark'?[240,232,232]:[59,42,24];
  var res=texty.map(function(e){return rgb(getComputedStyle(e).color)});
  texty.forEach(function(e,i){
    var c0=res[i],c=c0,k=0;
    while(cr(c,bg)<4.5&&k<10){k++;c=[0,1,2].map(function(j){return Math.round(c0[j]+(fg[j]-c0[j])*k/10)})}
    if(k){e.style.setProperty('color','rgb('+c.join(',')+')','important');adjusted.push(e)}
  });
}

/* ---------- position model ---------- */
var anc={b:0,f:0},cw=0,step=0,n=1,cur=0,gap=40,ready=false,ph_=0;
function elOf(b){return inner.querySelector('[data-b="'+b+'"]')}
function chProg(a){var l=lens[a.b]||1;return Math.max(0,Math.min(1,(cum[a.b]+a.f*l)/tot))}
function hashFor(a){return'#b'+a.b+(a.f>.02?'.'+Math.round(a.f*100):'')}
function parseHash(h){var m=/^#b(\d+)(?:\.(\d+))?$/.exec(h||'');return m?{b:Math.min(kids.length-1,+m[1]),f:(+m[2]||0)/100}:null}
function anchorOfPage(i){
  var ir=inner.getBoundingClientRect(),L=ir.left+i*step-2,R=ir.left+i*step+cw+2;
  var els=inner.querySelectorAll('[data-b]');
  for(var j=0;j<els.length;j++){
    var rs=els[j].getClientRects();
    for(var q=0;q<rs.length;q++){var r=rs[q];
      if(r.height<1)continue;
      if(r.right>L+4&&r.left<R-4){var t=0,bf=0;for(var z=0;z<rs.length;z++){t+=rs[z].height;if(z<q)bf+=rs[z].height}
        return{b:+els[j].getAttribute('data-b'),f:t?bf/t:0}}
    }
  }
  return{b:0,f:0};
}
function pageOfAnchor(a){
  var e=elOf(a.b);if(!e)return 0;
  var rs=e.getClientRects();if(!rs.length)return 0;
  var ir=inner.getBoundingClientRect(),t=0,acc=0,pick=rs[0],q;
  for(q=0;q<rs.length;q++)t+=rs[q].height;
  var target=a.f*t;
  for(q=0;q<rs.length;q++){pick=rs[q];if(acc+rs[q].height>target+1)break;acc+=rs[q].height}
  return Math.max(0,Math.floor((pick.left-ir.left+2)/step));
}
function scrollAnchor(){
  var top=10,els=inner.querySelectorAll('[data-b]');
  for(var j=0;j<els.length;j++){var r=els[j].getBoundingClientRect();
    if(r.bottom>top)return{b:+els[j].getAttribute('data-b'),f:Math.max(0,Math.min(1,(top-r.top)/Math.max(1,r.height)))}}
  return{b:0,f:0};
}
function scrollToAnchor(a){
  var e=elOf(a.b);if(!e)return;
  var r=e.getBoundingClientRect();W.scrollTo(0,Math.max(0,W.pageYOffset+r.top+a.f*r.height-10));
}
var sv;
function savePos(now){
  clearTimeout(sv);
  var f=function(){
    var p=chProg(anc);if(isPaged()&&cur>=n-1)p=1;
    sset('xm-pos',{ch:id,b:anc.b,f:+anc.f.toFixed(3),p:+p.toFixed(3),mode:P.mode,t:Date.now(),title:me.t});
    if(p>(done[id]||0)){done[id]=+p.toFixed(3);sset('xm-done',done)}
    try{history.replaceState(null,'',hashFor(anc))}catch(e){}
  };
  if(now)f();else sv=setTimeout(f,250);
}
W.addEventListener('pagehide',function(){savePos(true)});
D.addEventListener('visibilitychange',function(){if(D.hidden)savePos(true)});

/* ---------- paged layout ---------- */
function isCent(e){var c=e.className||'';return /\b(poem|kicker|disp|phase|group)\b/.test(c)||/^H[123]$/.test(e.tagName)}
function unwrapBlk(){[].slice.call(inner.querySelectorAll(':scope > .blk')).forEach(function(w){while(w.firstChild)inner.insertBefore(w.firstChild,w);inner.removeChild(w)})}
function regroup(ph){
  unwrapBlk();
  var ks=[].slice.call(inner.children),run=[],hh=0,lim=ph*0.9;
  function eh(e){var cs=getComputedStyle(e);return e.getBoundingClientRect().height+parseFloat(cs.marginTop)+parseFloat(cs.marginBottom)}
  function flush(){if(run.length>1){var w=mk('div','blk');w.setAttribute('data-h',Math.round(hh));var last=run[run.length-1];if(/\b(disp|phase)\b/.test(last.className||'')||/^H[123]$/.test(last.tagName))w.className+=' keep';inner.insertBefore(w,run[0]);run.forEach(function(e){w.appendChild(e)})}run=[];hh=0}
  function isHead(e){var c=e.className||'';return /^H[123]$/.test(e.tagName)||(/\bkicker\b/.test(c)&&!/\blbl\b/.test(c))||/\b(disp|phase)\b/.test(c)}
  ks.forEach(function(e){if(isCent(e)){var h=eh(e);
    if(run.length&&hh+h>lim){var carry=[];
      var cut=-1;for(var k=run.length-2;k>=0;k--){if(/[.!?:\u201d\u2019")]\s*$/.test(run[k].textContent)){cut=k;break}}
      if(cut>=0&&cut<run.length-1&&run.length-1-cut<=8)carry=run.splice(cut+1);
      while(run.length>1&&isHead(run[run.length-1])){carry.unshift(run.pop())}hh=0;run.forEach(function(x){hh+=eh(x)});flush();carry.forEach(function(x){run.push(x);hh+=eh(x)})}
    run.push(e);hh+=h}else flush()});flush();
}
function fixBreaks(ph){return;
  var ir,guard=0;
  function pg(r){return Math.floor((r.left-ir.left+2)/step)}
  while(guard++<80){
    ir=inner.getBoundingClientRect();var blks=[].slice.call(inner.querySelectorAll(':scope > .blk')),hit=null;
    for(var q=0;q<blks.length&&!hit;q++){
      var b=blks[q];if(b.classList.contains('brk'))continue;
      var rs=b.getClientRects();if(!rs.length)continue;
      var a=pg(rs[0]),z=pg(rs[rs.length-1]);
      if(a!==z&&(+b.getAttribute('data-h')||0)<=ph)hit=b;
      else if(/\bkeep\b/.test(b.className)){var nx=b.nextElementSibling;if(nx){var nr=nx.getClientRects();if(nr.length&&pg(nr[0])>z&&(+b.getAttribute('data-h')||0)<=ph*0.8)hit=b}}
    }
    if(!hit)break;
    var pv=hit.previousElementSibling;/* keep a lead-in line ("He typed:") with the message that follows it */
    if(pv&&pv.tagName==='P'&&!pv.classList.contains('brk')&&!isCent(pv)&&/:\s*$/.test(pv.textContent)&&pv.textContent.length<220)pv.className+=' brk';else hit.className+=' brk';
  }
  /* headings must never be the last thing on a page: move them (with their group) to the next page */
  guard=0;
  while(guard++<200){
    ir=inner.getBoundingClientRect();var hs=inner.querySelectorAll('h1,h2,h3,p.kicker:not(.lbl),p.disp,p.phase,p.lead'),hit2=null;
    for(var q2=0;q2<hs.length&&!hit2;q2++){
      var h=hs[q2],u=h;while(u.parentNode!==inner)u=u.parentNode;
      {var fr=h.getClientRects()[0];if(!fr||(fr.height>ph*0.3&&fr.height>ph*0.8))continue}/* long text styled as a heading is body text, not a title */
      if(u.classList.contains('brk'))continue;
      var nx=h.nextElementSibling;if(!nx){var pp=h.parentNode;if(pp!==inner)nx=pp.nextElementSibling}
      if(!nx||nx.tagName==='FIGURE')continue;
      var hr=h.getClientRects()[0],nr=nx.getClientRects()[0];if(!hr||!nr)continue;
      if(pg(nr)>pg(hr)&&(hr.top-ir.top)>ph*0.25){/* titles in the top quarter belong to a title page and stay together */
        /* walk back over the contiguous centred run so a message is moved as a whole, never ping-ponged line by line */
        var st=u,cnt=0;while(cnt<8&&st.previousElementSibling&&(isCent(st.previousElementSibling)||st.previousElementSibling.classList.contains('blk'))&&!st.previousElementSibling.classList.contains('brk')){st=st.previousElementSibling;cnt++}
        var ft=st.getClientRects()[0];
        if(ft&&(ft.top-ir.top)>8&&pg(ft)===pg(hr))hit2=st;else if(!(ft&&pg(ft)!==pg(hr)))hit2=u;
      }
    }
    if(!hit2)break;hit2.className+=' brk';
  }
  /* table rows (stacked on narrow screens) never split between pages */
  guard=0;
  while(guard++<120){
    ir=inner.getBoundingClientRect();var rows=inner.querySelectorAll('.tw tr'),hit4=null;
    for(var q4=0;q4<rows.length&&!hit4;q4++){var tr=rows[q4];if(tr.classList.contains('brk')||tr.parentNode.tagName==='THEAD')continue;
      var cs4=getComputedStyle(tr);if(cs4.display==='table-row')continue;
      var pgs=[].map.call(tr.children,function(td){return pg(td.getBoundingClientRect())});
      if(Math.min.apply(null,pgs)!==Math.max.apply(null,pgs))hit4=tr}
    if(!hit4)break;hit4.className+=' brk';
  }
  /* titles may sit anywhere mid-page, but never at the foot of one: with fewer than ~3 lines of room below (or the next line on the next page) the title, with its run of title lines, moves to the next page */
  guard=0;
  var lh3=(parseFloat(getComputedStyle(inner).lineHeight)||28)*3;
  while(guard++<300){
    ir=inner.getBoundingClientRect();var hs3=inner.querySelectorAll('h1,h2,h3,p.kicker.sec,p.disp,p.phase'),hit3=null;
    for(var q3=0;q3<hs3.length&&!hit3;q3++){
      var h3=hs3[q3],u3=h3;while(u3.parentNode!==inner)u3=u3.parentNode;
      {var fr=h3.getClientRects()[0];if(!fr||(fr.height>ph*0.3&&fr.height>ph*0.8))continue}
      if(u3.classList.contains('brk')||u3.classList.contains('nb'))continue;
      var r3=h3.getClientRects()[0];if(!r3)continue;
      var nx3=h3.nextElementSibling;if(!nx3&&h3.parentNode!==inner)nx3=h3.parentNode.nextElementSibling;
      if(nx3&&nx3.tagName==='FIGURE')continue;
      var nr3=nx3&&nx3.getClientRects()[0];
      var room=ph-(r3.bottom-ir.top),later=nr3&&pg(nr3)>pg(r3);
      if(((room<lh3&&(r3.top-ir.top)>8)||(later&&(r3.top-ir.top)>ph*0.25))){
        var st3=u3,c3=0;while(c3<8&&st3.previousElementSibling&&(isCent(st3.previousElementSibling)||st3.previousElementSibling.classList.contains('blk'))&&!st3.previousElementSibling.classList.contains('brk')){st3=st3.previousElementSibling;c3++}
        var pv3=st3.previousElementSibling;
        if(pv3&&pv3.classList.contains('brk')&&isCent(pv3)){u3.className+=' nb';continue}/* the title run already starts a page: moving this line alone would strand the one above */
        var f3=st3.getClientRects()[0];
        hit3=(f3&&pg(f3)===pg(r3)&&(f3.top-ir.top)>8)?st3:u3;
      }
    }
    if(!hit3)break;hit3.className+=' brk';
  }
}
function layout(a){
  if(!isPaged())return;
  a=a||anc;
  var cs=getComputedStyle(pager),pw=pager.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight),ph=pager.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom);
  if(pw<50||ph<50)return;
  cw=Math.floor(pw);step=cw+gap;ph_=Math.floor(ph);
  [].forEach.call(inner.querySelectorAll('.brk,.nb'),function(b){b.classList.remove('brk');b.classList.remove('nb')});
  inner.style.cssText='width:'+cw+'px;height:auto;transition:none';
  regroup(ph_);
  inner.style.cssText='width:'+cw+'px;height:'+ph_+'px;column-width:'+cw+'px;column-gap:'+gap+'px;transition:none';
  inner.style.transform='none';
  H.style.setProperty('--ph',ph_+'px');
  fixBreaks(ph_);
  n=Math.max(1,Math.round((inner.scrollWidth+gap)/step));
  anc=a;
  go(pageOfAnchor(a),true,true);
  ready=true;
}
/* go() only ever changes the visible page of THIS chapter; it clamps and never navigates away. */
function go(i,instant,keepAnc){
  i=Math.max(0,Math.min(n-1,i|0));cur=i;
  inner.style.transition=instant||P.calm?'none':'';
  inner.style.transform='translateX('+(-i*step)+'px)';
  pager.scrollLeft=0;pager.scrollTop=0;
  if(!keepAnc)anc=anchorOfPage(i);
  updateBar();savePos();
}
function chapterHref(d){return null}
function gotoChapter(d){
  savePos(true);
  if(d<0)location.href='../index.html';
  else toast('The end');
}
/* intentional navigation (buttons, taps, swipes, keys) */
function turn(d){
  if(isPaged()){
    if(d>0){if(cur<n-1)go(cur+1);else gotoChapter(1)}
    else{if(cur>0)go(cur-1);else gotoChapter(-1)}
  }else{
    var e=d>0?1:-1;gotoChapter(e);
  }
}
function jumpTo(a){
  anc=a;
  if(isPaged())go(pageOfAnchor(a),false,true);else{scrollToAnchor(a);savePos()}
  updateBar();
}

/* ---------- mode switch without reload ---------- */
function setMode(m){
  if(P.mode===m&&ready)return;
  var a=isPaged()?anc:scrollAnchor();
  P.mode=m;savePrefs();applyType();
  if(m==='paged'){
    B.classList.add('paged');W.scrollTo(0,0);layout(a);
  }else{
    B.classList.remove('paged');unwrapBlk();inner.style.cssText='';anc=a;
    scrollToAnchor(a);
    setTimeout(function(){scrollToAnchor(a)},60);
  }
  updateBar();syncUI();
}

/* ---------- bottom bar ---------- */
var bar=mk('div','rbar');bar.setAttribute('role','toolbar');bar.setAttribute('aria-label','Reader controls');
var bPrev=mk('button',null,'&#8249;'),bNext=mk('button',null,'&#8250;'),bTOC=mk('button','opt','&#9776;'),bMark=mk('button','opt','&#9733;'),bSet=mk('button',null,'Aa');
var mid=mk('div','mid','<div class="ct"></div><div class="meter"><i></i></div>');
bTOC.setAttribute('aria-label','Contents');bMark.setAttribute('aria-label','Bookmarks');bSet.setAttribute('aria-label','Reader settings');
bPrev.addEventListener('click',function(){turn(-1)});bNext.addEventListener('click',function(){turn(1)});
var g=mk('div','grp');g.appendChild(bTOC);g.appendChild(bMark);g.appendChild(bSet);
bar.appendChild(bPrev);bar.appendChild(mid);bar.appendChild(bNext);bar.appendChild(g);
B.appendChild(bar);
var ctEl=mid.querySelector('.ct'),meterEl=mid.querySelector('.meter i');
function updateBar(){
  var pg=isPaged(),a=pg?anc:scrollAnchor(),p=chProg(a);if(pg&&cur>=n-1)p=1;
  if(pg){ctEl.textContent=(cur+1)+' / '+n;bPrev.setAttribute('aria-label',cur>0?'Previous page':'Previous chapter');bNext.setAttribute('aria-label',cur<n-1?'Next page':'Next chapter')}
  else{ctEl.textContent=pct(p)+'% of chapter';bPrev.setAttribute('aria-label','Previous chapter');bNext.setAttribute('aria-label','Next chapter')}
  meterEl.style.width=pct(p)+'%';
  mid.title=me.t+': '+pct(p)+'% of this chapter';
}

/* ---------- panels ---------- */
var back=mk('div','pnl-back');B.appendChild(back);B.appendChild(toastEl);
var openP=null,lastF=null;
function mkPanel(label,cls){var p=mk('div','pnl'+(cls?' '+cls:''));p.setAttribute('role','dialog');p.setAttribute('aria-modal','true');p.setAttribute('aria-label',label);p.setAttribute('aria-hidden','true');p.tabIndex=-1;var x=mk('button','x','&times;');x.setAttribute('aria-label','Close');x.addEventListener('click',function(){closePanel()});p.appendChild(x);B.appendChild(p);return p}
function openPanel(p,trg){closePanel(true);openP=p;lastF=trg||D.activeElement;back.classList.add('on');p.classList.add('on');p.setAttribute('aria-hidden','false');H.classList.add('lock');(p.querySelector('.x')).focus()}
function closePanel(q){if(!openP)return;openP.classList.remove('on');openP.setAttribute('aria-hidden','true');back.classList.remove('on');H.classList.remove('lock');var f=lastF;openP=null;if(!q&&f&&f.focus)f.focus()}
back.addEventListener('click',function(){closePanel()});

/* settings */
var pS=mkPanel('Reader settings');
pS.insertAdjacentHTML('beforeend','<h2>Reader settings</h2>'+
'<h3>Reading mode</h3><div class="seg" data-k="mode"><button class="b" data-v="paged">Page by page</button><button class="b" data-v="scroll">Scrolling</button></div>'+
'<h3>Text size</h3><div class="row"><button class="b" data-a="fs-" aria-label="Smaller text">A&minus;</button><input type="range" min="15" max="28" step="1" data-r="fs" aria-label="Text size"><button class="b" data-a="fs+" aria-label="Larger text">A+</button></div>'+
'<h3>Line spacing</h3><div class="row"><input type="range" min="1.3" max="2.1" step="0.05" data-r="lh" aria-label="Line spacing"></div>'+
'<h3>Theme</h3><div class="seg" data-k="theme"><button class="b" data-v="original">Original</button><button class="b" data-v="dark">Black</button><button class="b" data-v="sepia">Sepia</button></div>'+
'<h3>Column width</h3><div class="seg" data-k="w"><button class="b" data-v="s">Narrow</button><button class="b" data-v="m">Standard</button><button class="b" data-v="l">Wide</button></div>'+
'<h3>Options</h3><div class="seg"><button class="b" data-t="focus" aria-pressed="false">Distraction-free</button><button class="b" data-t="swipe" aria-pressed="true">Swipe to turn</button><button class="b" data-t="calm" aria-pressed="false">Reduce animation</button></div>'+
'<div class="row"><button class="b" data-a="reset">Reset to defaults</button></div>'+
'<p class="sm" id="setnote">Settings and your place are saved on this device only.</p>');
function syncUI(){
  [].forEach.call(pS.querySelectorAll('.seg[data-k]'),function(s){var k=s.getAttribute('data-k');[].forEach.call(s.children,function(b){b.setAttribute('aria-pressed',String(P[k]===b.getAttribute('data-v')))})});
  [].forEach.call(pS.querySelectorAll('[data-t]'),function(b){b.setAttribute('aria-pressed',String(!!P[b.getAttribute('data-t')]))});
  pS.querySelector('[data-r=fs]').value=P.fs||(P.mode==='paged'?18:20);
  pS.querySelector('[data-r=lh]').value=P.lh||(P.mode==='paged'?1.55:1.68);
}
pS.addEventListener('click',function(e){
  var b=e.target.closest('button');if(!b)return;
  var s=b.parentNode;
  if(s.getAttribute&&s.getAttribute('data-k')){
    var k=s.getAttribute('data-k'),v=b.getAttribute('data-v');
    if(k==='mode'){setMode(v);return}
    P[k]=v;savePrefs();applyType();layout(anc);syncUI();return;
  }
  var t=b.getAttribute('data-t');
  if(t){P[t]=!P[t];savePrefs();applyType();if(t==='focus')layout(anc);syncUI();return}
  var a=b.getAttribute('data-a');
  if(a==='fs-'||a==='fs+'){var f=(P.fs||(P.mode==='paged'?18:20))+(a==='fs+'?1:-1);P.fs=Math.max(15,Math.min(28,f));savePrefs();applyType();layout(anc);syncUI()}
  if(a==='reset'){P={};for(var k2 in DEF)P[k2]=DEF[k2];savePrefs();var m0=P.mode;applyType();if(isPaged()!==(m0==='paged')){P.mode=isPaged()?'scroll':'paged';setMode(m0)}else layout(anc);syncUI();toast('Settings reset')}
});
pS.addEventListener('input',function(e){
  var r=e.target.getAttribute&&e.target.getAttribute('data-r');if(!r)return;
  P[r]=+e.target.value;savePrefs();applyType();clearTimeout(pS._t);pS._t=setTimeout(function(){layout(anc)},120);
});

/* contents drawer */
var pT=mkPanel('Contents','side');
function buildTOC(){
  var h='<h2>Contents</h2><p class="sm"><a href="../index.html" style="color:inherit">Home &amp; download</a></p><ol>';
  h+='<li><a href="story.html" aria-current="page">'+esc(me.t)+((done[id]||0)>=.97?' &#10003;':'')+'</a></li></ol><p class="sm">Read so far: <b>'+pct(done[id]||0)+'%</b></p>';
  pT.querySelector('.cnt')&&pT.removeChild(pT.querySelector('.cnt'));
  var w=mk('div','cnt',h);pT.appendChild(w);
}

/* bookmarks */
var pB=mkPanel('Bookmarks');
function getBM(){return sget('xm-bm')||[]}
function buildBM(){
  var l=getBM(),h='<h2>Bookmarks</h2><label class="sm" for="bmname">Name this passage</label><div class="row"><input id="bmname" type="text" maxlength="80"><button class="b" data-a="add">Save</button></div>';
  h+=l.length?'<ol>':'<p class="sm">No bookmarks yet.</p>';
  l.forEach(function(b,i){h+='<li class="bm"><button class="go" data-i="'+i+'">'+esc(b.name)+'<br><span class="sm">'+esc(b.title||'')+'</span></button><button class="del" data-d="'+i+'" aria-label="Remove bookmark '+esc(b.name)+'">&times;</button></li>'});
  if(l.length)h+='</ol>';
  h+='<h3>Backup</h3><div class="seg"><button class="b" data-a="exp">Export JSON</button><label class="b">Import JSON<input type="file" accept="application/json,.json" style="display:none" data-a="imp"></label></div>';
  var old=pB.querySelector('.cnt');if(old)pB.removeChild(old);
  var w=mk('div','cnt',h);pB.appendChild(w);
  var a=isPaged()?anc:scrollAnchor();
  w.querySelector('#bmname').value=me.t+' · '+pct(chProg(a))+'%';
}
pB.addEventListener('click',function(e){
  var b=e.target.closest('button');if(!b)return;
  var l=getBM(),a=b.getAttribute('data-a');
  if(a==='add'){var a2=isPaged()?anc:scrollAnchor();var nm=pB.querySelector('#bmname').value.trim()||me.t;l.push({ch:id,b:a2.b,f:+a2.f.toFixed(3),name:nm,title:me.t,t:Date.now()});sset('xm-bm',l);buildBM();toast('Bookmark saved');return}
  if(b.getAttribute('data-d')!=null){var nm2=l[+b.getAttribute('data-d')];l.splice(+b.getAttribute('data-d'),1);sset('xm-bm',l);buildBM();toast('Bookmark removed');return}
  if(b.getAttribute('data-i')!=null){var bm=l[+b.getAttribute('data-i')];closePanel(true);
    if(bm.ch===id)jumpTo({b:bm.b,f:bm.f});else location.href=bm.ch+'.html'+hashFor({b:bm.b,f:bm.f});return}
  if(a==='exp'){var blob=new Blob([JSON.stringify({app:'christmas',v:1,pos:sget('xm-pos'),done:done,bookmarks:l,prefs:P},null,1)],{type:'application/json'});var u=URL.createObjectURL(blob),x=mk('a');x.href=u;x.download='christmas-progress.json';D.body.appendChild(x);x.click();x.remove();setTimeout(function(){URL.revokeObjectURL(u)},500)}
});
pB.addEventListener('change',function(e){
  if(e.target.getAttribute('data-a')!=='imp')return;var f=e.target.files[0];if(!f)return;
  var r=new FileReader();r.onload=function(){try{var j=JSON.parse(r.result);if(j.app!=='christmas')throw 0;
    var cur2=getBM();(j.bookmarks||[]).forEach(function(b){if(!cur2.some(function(c){return c.ch===b.ch&&c.b===b.b&&c.name===b.name}))cur2.push(b)});sset('xm-bm',cur2);
    if(j.pos)sset('xm-pos',j.pos);if(j.done){for(var k in j.done)done[k]=Math.max(done[k]||0,j.done[k]);sset('xm-done',done)}
    buildBM();toast('Imported')}catch(x){toast('That file is not a progress export')}};r.readAsText(f);
});
bTOC.addEventListener('click',function(){buildTOC();openPanel(pT,bTOC)});
bMark.addEventListener('click',function(){buildBM();openPanel(pB,bMark)});
bSet.addEventListener('click',function(){syncUI();openPanel(pS,bSet)});

/* ---------- artwork viewer ---------- */
var av=mk('div','av');av.setAttribute('role','dialog');av.setAttribute('aria-modal','true');av.setAttribute('aria-label','Artwork viewer');av.setAttribute('aria-hidden','true');
av.innerHTML='<div class="tb"><span class="cap"></span><button data-a="close" aria-label="Close artwork viewer">&times; Close</button></div><div class="stage"><img alt=""></div><div class="bt"><button data-a="out" aria-label="Zoom out">&minus;</button><button data-a="reset" aria-label="Fit to screen">Fit</button><button data-a="in" aria-label="Zoom in">+</button></div>';
B.appendChild(av);
var avImg=av.querySelector('img'),avCap=av.querySelector('.cap'),avTrg=null,sc=1,px=0,py=0,ptrs={},pd=0;
function avApply(){avImg.style.transform='translate('+px+'px,'+py+'px) scale('+sc+')';avImg.style.cursor=sc>1?'grab':'zoom-in'}
function avZoom(f){sc=Math.max(1,Math.min(6,sc*f));if(sc===1){px=0;py=0}avApply()}
function openViewer(img){
  avTrg=img;avImg.src=img.currentSrc||img.src;avImg.alt=img.alt||'';avCap.textContent=img.alt||'';
  sc=1;px=0;py=0;avApply();av.classList.add('on');av.setAttribute('aria-hidden','false');H.classList.add('lock');
  av.querySelector('[data-a=close]').focus();
}
function closeViewer(){av.classList.remove('on');av.setAttribute('aria-hidden','true');H.classList.remove('lock');avImg.removeAttribute('src');if(avTrg){try{avTrg.focus({preventScroll:true})}catch(e){}}avTrg=null}
av.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;var a=b.getAttribute('data-a');
  if(a==='close')closeViewer();else if(a==='in')avZoom(1.5);else if(a==='out')avZoom(1/1.5);else if(a==='reset'){sc=1;px=0;py=0;avApply()}});
av.querySelector('.stage').addEventListener('click',function(e){if(e.target===this)closeViewer()});
av.addEventListener('wheel',function(e){e.preventDefault();avZoom(e.deltaY<0?1.15:1/1.15)},{passive:false});
avImg.addEventListener('dblclick',function(){if(sc>1){sc=1;px=0;py=0}else sc=2.5;avApply()});
avImg.addEventListener('pointerdown',function(e){avImg.setPointerCapture&&avImg.setPointerCapture(e.pointerId);ptrs[e.pointerId]={x:e.clientX,y:e.clientY};var k=Object.keys(ptrs);if(k.length===2){var a=ptrs[k[0]],b=ptrs[k[1]];pd=Math.hypot(a.x-b.x,a.y-b.y)}});
avImg.addEventListener('pointermove',function(e){var p=ptrs[e.pointerId];if(!p)return;var k=Object.keys(ptrs);
  if(k.length===2){ptrs[e.pointerId]={x:e.clientX,y:e.clientY};var a=ptrs[k[0]],b=ptrs[k[1]],d=Math.hypot(a.x-b.x,a.y-b.y);if(pd>0)avZoom(d/pd);pd=d}
  else if(sc>1){px+=e.clientX-p.x;py+=e.clientY-p.y;ptrs[e.pointerId]={x:e.clientX,y:e.clientY};avApply()}});
function pend(e){delete ptrs[e.pointerId];pd=0}
avImg.addEventListener('pointerup',pend);avImg.addEventListener('pointercancel',pend);
[].forEach.call(inner.querySelectorAll('figure img'),function(im){im.setAttribute('tabindex','0');im.setAttribute('role','button');im.setAttribute('aria-label','Enlarge illustration: '+(im.alt||'artwork'));
  im.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();openViewer(im)}})});

/* ---------- page-turn input (restricted to the reading surface) ---------- */
var tx=null,ty=0,tTarget=null,swiped=false,mdx=0,mdy=0,dragged=false;
pager.addEventListener('touchstart',function(e){if(e.touches.length!==1){tx=null;return}var t=e.touches[0];tx=t.clientX;ty=t.clientY;tTarget=e.target;swiped=false},{passive:true});
pager.addEventListener('touchend',function(e){
  if(tx==null||!isPaged()||!P.swipe)return;
  var t=e.changedTouches[0],dx=t.clientX-tx,dy=t.clientY-ty;tx=null;
  if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.6&&!(tTarget&&tTarget.closest&&tTarget.closest('.tw,figure,a,button,input'))&&!hasSel()){swiped=true;setTimeout(function(){swiped=false},400);turn(dx<0?1:-1)}
},{passive:true});
var selDown=false;
pager.addEventListener('mousedown',function(e){mdx=e.clientX;mdy=e.clientY;dragged=false;selDown=hasSel()});
pager.addEventListener('touchstart',function(){selDown=hasSel()},{passive:true});
pager.addEventListener('mousemove',function(e){if(e.buttons&&(Math.abs(e.clientX-mdx)>5||Math.abs(e.clientY-mdy)>5))dragged=true});
main.addEventListener('click',function(e){
  var t=e.target;
  var im=t.closest&&t.closest('figure img');
  if(im){openViewer(im);return}
  if(swiped){swiped=false;return}
  if(!isPaged()||dragged||hasSel()||selDown){selDown=false;return}
  if(t.closest('a,button,input,select,textarea,label,.tw,summary'))return;
  var r=pager.getBoundingClientRect(),x=(e.clientX-r.left)/r.width;
  if(x<.33)turn(-1);else if(x>.67)turn(1);
});
inner.addEventListener('focusin',function(e){
  if(!isPaged()||!ready)return;var ir=inner.getBoundingClientRect(),r=e.target.getBoundingClientRect();
  var p=Math.floor((r.left-ir.left+2)/step);if(p!==cur&&p>=0&&p<n)go(p,true);
});
pager.addEventListener('scroll',function(){pager.scrollLeft=0;pager.scrollTop=0});

D.addEventListener('keydown',function(e){
  var tg=e.target,tn=tg&&tg.tagName;
  if(av.classList.contains('on')){
    if(e.key==='Escape'){closeViewer();e.preventDefault()}
    else if(e.key==='+'||e.key==='='){avZoom(1.5)}else if(e.key==='-'){avZoom(1/1.5)}
    else if(e.key==='Tab'){var f=[].slice.call(av.querySelectorAll('button'));var i=f.indexOf(D.activeElement);e.preventDefault();f[(i+(e.shiftKey?-1:1)+f.length)%f.length].focus()}
    return;
  }
  if(openP){
    if(e.key==='Escape'){closePanel();e.preventDefault()}
    else if(e.key==='Tab'){var fs=[].slice.call(openP.querySelectorAll('button,a[href],input:not([type=file]),label.b')).filter(function(x){return x.offsetParent!==null});if(!fs.length)return;var j=fs.indexOf(D.activeElement),nx=j+(e.shiftKey?-1:1);if(j<0||nx<0||nx>=fs.length){e.preventDefault();fs[nx<0?fs.length-1:0].focus()}}
    return;
  }
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(tn==='INPUT'||tn==='SELECT'||tn==='TEXTAREA'||(tg&&tg.isContentEditable))return;
  if(!isPaged())return;
  if(e.key==='ArrowRight'||e.key==='PageDown'||(e.key===' '&&tn!=='BUTTON'&&tn!=='A')){e.preventDefault();turn(1)}
  else if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();turn(-1)}
});

/* ---------- start-up, resize, rotation, fonts ---------- */
var scTimer;
W.addEventListener('scroll',function(){if(isPaged())return;clearTimeout(scTimer);scTimer=setTimeout(function(){anc=scrollAnchor();updateBar();savePos()},160)},{passive:true});
var rt,lw=W.innerWidth,lh=W.innerHeight;
function relayout(){clearTimeout(rt);rt=setTimeout(function(){
  if(P.mode==='paged'&&tooSmall()&&isPaged()){var a=anc;forced=true;B.classList.remove('paged');unwrapBlk();inner.style.cssText='';applyType();anc=a;scrollToAnchor(a);toast('Window too small for pages: showing scrolling layout')}
  else if(forced&&P.mode==='paged'&&!tooSmall()){forced=false;B.classList.add('paged');W.scrollTo(0,0);layout(anc)}
  else if(isPaged())layout(anc);else{updateBar()}
  lw=W.innerWidth;lh=W.innerHeight;
},160)}
W.addEventListener('resize',relayout);W.addEventListener('orientationchange',relayout);
if(W.visualViewport)W.visualViewport.addEventListener('resize',relayout);
if(D.fonts&&D.fonts.addEventListener)D.fonts.addEventListener('loadingdone',relayout);
[].forEach.call(D.images,function(im){if(!im.complete)im.addEventListener('load',relayout)});

function start(){
  applyType();
  if(P.mode==='paged'&&!tooSmall())B.classList.add('paged');else if(P.mode==='paged')forced=true;
  var h=location.hash,a=parseHash(h),last=(h==='#last'),legacy=/^#p(\d+)$/.exec(h);
  if(isPaged()){
    layout({b:0,f:0});
    if(last)go(n-1,true);
    else if(a)jumpTo(a);
    else if(legacy)go(+legacy[1]-1,true);
  }else{
    anc={b:0,f:0};
    if(last)W.scrollTo(0,D.documentElement.scrollHeight);
    else if(a){anc=a;scrollToAnchor(a)}
    else if(legacy){}
  }
  ready=true;updateBar();syncUI();
  var a2=a;
  setTimeout(function(){ /* re-anchor once late fonts/images have settled */
    if(isPaged()){var keep=last?null:(a2||anc);if(last){layout(anc);go(n-1,true)}else layout(keep)}
    else if(a2)scrollToAnchor(a2);
    updateBar();
  },450);
}
(D.fonts&&D.fonts.ready?D.fonts.ready:Promise.resolve()).then(start);
W.CCReader={turn:turn,go:function(i){go(i)},state:function(){return{page:cur,pages:n,anchor:anc,mode:P.mode,id:id}},setMode:setMode,jumpTo:jumpTo};
})();
