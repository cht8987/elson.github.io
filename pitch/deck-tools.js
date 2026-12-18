/* deck-tools.js — 画笔讲解（Apple Pencil／滑鼠／触控）＋下载 PDF／PPT
 * Copyright (c) 2026 Elson. All rights reserved.
 * 依赖：页面在 window.Deck 提供 {go(i), cur(), N}，并在换页时派发 document 事件 'deck:change'。
 * 设定：script 标签加 data-downloads='{"zh":{"pdf":"…","pptx":"…"},"en":{…}}'；建议直接内嵌进页面（独立档在部分手机上会被挡掉不执行）。
 */
(function(){
var D=document.documentElement,me=document.currentScript;
if(D.classList.contains('export'))return;
var DL={};try{DL=JSON.parse(me.getAttribute('data-downloads')||'{}')}catch(e){}
function L(){return D.getAttribute('data-l')==='en'?'en':'zh'}
function T(zh,en){return '<span class="zh">'+zh+'</span><span class="en">'+en+'</span>'}

/* ---------- styles ---------- */
var css=document.createElement('style');css.textContent=[
'#ink{position:fixed;inset:0;z-index:25;width:100%;height:100%;pointer-events:none;touch-action:auto}',
'html.drawing #ink{pointer-events:auto;touch-action:none;cursor:crosshair}',
'html.drawing.t-laser #ink{cursor:none}html.drawing.t-eraser #ink{cursor:cell}',
'html.drawing .hint{display:none}',
'.inkbar{position:fixed;left:50%;bottom:calc(74px + env(safe-area-inset-bottom));transform:translate(-50%,16px);z-index:40;display:flex;align-items:center;gap:4px;padding:6px 8px;border-radius:16px;background:rgba(24,25,27,.92);border:1px solid rgba(255,255,255,.14);box-shadow:0 12px 40px rgba(0,0,0,.35);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#f4f4f2;opacity:0;pointer-events:none;transition:.28s cubic-bezier(.2,.7,.2,1);-webkit-user-select:none;user-select:none}',
'html.drawing .inkbar{opacity:1;transform:translate(-50%,0);pointer-events:auto}',
'.inkbar button{width:40px;height:40px;border-radius:11px;display:grid;place-items:center;color:inherit;touch-action:manipulation}',
'.inkbar button:hover{background:rgba(255,255,255,.08)}.inkbar button.on{background:rgba(255,255,255,.18)}',
'.inkbar svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}',
'.inkbar .sep{width:1px;height:24px;background:rgba(255,255,255,.16);margin:0 4px}',
'.inkbar .sw{width:30px;height:30px;border-radius:50%;padding:0;border:2px solid transparent}',
'.inkbar .sw i{display:block;width:20px;height:20px;margin:auto;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.25)}',
'.inkbar .sw.on{border-color:#fff;background:none}',
'.inkbar .pg{font-size:12px;min-width:46px;text-align:center;font-variant-numeric:tabular-nums;opacity:.75}',
'.dlwrap{position:relative}',
'.dlmenu{position:fixed;z-index:45;min-width:230px;padding:6px;border-radius:14px;background:rgba(24,25,27,.96);border:1px solid rgba(255,255,255,.14);box-shadow:0 12px 40px rgba(0,0,0,.4);display:none;mix-blend-mode:normal}',
'.dlmenu.show{display:block}',
'.dlmenu a{display:flex;justify-content:space-between;gap:16px;padding:11px 12px;border-radius:9px;font-size:14px;color:#f4f4f2;text-decoration:none}',
'.dlmenu a:hover{background:rgba(255,255,255,.08)}.dlmenu small{opacity:.55;font-size:12px}',
'.dlmenu p{margin:4px 12px 6px;font-size:11.5px;line-height:1.5;color:rgba(244,244,242,.55)}',
'@media (max-width:820px){.inkbar{gap:2px;padding:5px;bottom:calc(70px + env(safe-area-inset-bottom))}.inkbar button{width:34px;height:34px}.inkbar .sw{width:26px;height:26px}.inkbar .sw i{width:16px;height:16px}.inkbar .pg,.inkbar .x-m{display:none}}',
'@media print{#ink,.inkbar,.dlmenu{display:none!important}}'
].join('\n');document.head.appendChild(css);

/* ---------- icons ---------- */
var I={
 pen:'<path d="M4 20l1.2-4.3L16 4.9a2 2 0 0 1 2.8 0l.3.3a2 2 0 0 1 0 2.8L8.3 18.8z"/><path d="M14 7l3 3"/>',
 hl:'<path d="M9 15l-3 3h5"/><path d="M9.5 14.5l7.8-9.8a1.8 1.8 0 0 1 2.6-.2v0a1.8 1.8 0 0 1 .2 2.6l-9.8 7.8z"/><path d="M4 21h16"/>',
 laser:'<circle cx="12" cy="12" r="3.2" fill="currentColor"/><circle cx="12" cy="12" r="7.5" opacity=".45"/>',
 eraser:'<path d="M8.5 19.5h11"/><path d="M5.2 15.3l9.9-9.9a2 2 0 0 1 2.8 0l1.7 1.7a2 2 0 0 1 0 2.8l-8.4 8.4H9.1z"/><path d="M9.5 11l4.5 4.5"/>',
 undo:'<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
 clear:'<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>',
 left:'<path d="M15 5l-7 7 7 7"/>',right:'<path d="M9 5l7 7-7 7"/>',
 close:'<path d="M6 6l12 12M18 6L6 18"/>',
 dl:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'
};
function svg(n){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+I[n]+'</svg>'}

/* ---------- canvas ---------- */
var cv=document.createElement('canvas');cv.id='ink';document.body.appendChild(cv);
var cx=cv.getContext('2d'),W=0,H=0,dpr=1;
function size(){dpr=Math.min(3,window.devicePixelRatio||1);W=innerWidth;H=innerHeight;cv.width=W*dpr;cv.height=H*dpr;cx.setTransform(dpr,0,0,dpr,0,0);redraw()}
addEventListener('resize',size);

var COLORS=['#FF3B30','#FFCC00','#34C759','#0A84FF','#FFFFFF','#1D1D1F'];
var st={tool:'pen',color:COLORS[0]},colorOf={pen:COLORS[0],hl:COLORS[1]},pages={},live=null,laser=[],penSeen=false;
function cur(){return window.Deck?window.Deck.cur():0}
function page(){var k=cur();return pages[k]||(pages[k]=[])}

function width(s,p){var base=s.tool==='hl'?22:3.2;return s.tool==='hl'?base:base*(0.55+ (p==null?0.5:p)*0.9)}
function drawStroke(s){var P=s.pts;if(!P.length)return;
  cx.save();cx.lineCap='round';cx.lineJoin='round';cx.strokeStyle=s.color;cx.fillStyle=s.color;
  if(s.tool==='hl'){cx.globalAlpha=.38}
  if(P.length===1){cx.beginPath();cx.arc(P[0][0]*W,P[0][1]*H,width(s,P[0][2])/2,0,6.3);cx.fill();cx.restore();return}
  if(s.tool==='hl'){cx.lineWidth=width(s);cx.beginPath();cx.moveTo(P[0][0]*W,P[0][1]*H);
    for(var i=1;i<P.length-1;i++){var mx=(P[i][0]+P[i+1][0])/2*W,my=(P[i][1]+P[i+1][1])/2*H;cx.quadraticCurveTo(P[i][0]*W,P[i][1]*H,mx,my)}
    cx.lineTo(P[P.length-1][0]*W,P[P.length-1][1]*H);cx.stroke();cx.restore();return}
  for(var j=1;j<P.length;j++){var a=P[j-1],b=P[j];cx.lineWidth=width(s,(a[2]+b[2])/2);cx.beginPath();cx.moveTo(a[0]*W,a[1]*H);cx.lineTo(b[0]*W,b[1]*H);cx.stroke()}
  cx.restore()}
function redraw(){cx.clearRect(0,0,W,H);page().forEach(drawStroke);if(live)drawStroke(live);drawLaser()}
function drawLaser(){var now=performance.now();laser=laser.filter(function(p){return now-p[2]<420});
  if(!laser.length)return;cx.save();cx.lineCap='round';cx.lineJoin='round';
  for(var i=1;i<laser.length;i++){var a=laser[i-1],b=laser[i],age=(now-b[2])/420;cx.strokeStyle='rgba(255,59,48,'+(0.8*(1-age))+')';cx.lineWidth=6*(1-age)+1;cx.beginPath();cx.moveTo(a[0]*W,a[1]*H);cx.lineTo(b[0]*W,b[1]*H);cx.stroke()}
  var h=laser[laser.length-1];var g=cx.createRadialGradient(h[0]*W,h[1]*H,0,h[0]*W,h[1]*H,16);g.addColorStop(0,'rgba(255,80,70,1)');g.addColorStop(.35,'rgba(255,59,48,.85)');g.addColorStop(1,'rgba(255,59,48,0)');
  cx.fillStyle=g;cx.beginPath();cx.arc(h[0]*W,h[1]*H,16,0,6.3);cx.fill();cx.restore()}
var laserRAF=0;function laserLoop(){redraw();laserRAF=laser.length?requestAnimationFrame(laserLoop):0}

function pt(e){return [e.clientX/W,e.clientY/H,e.pointerType==='pen'?(e.pressure||.5):.5]}
function eraseAt(p){var r=18/Math.max(W,H),arr=page(),n=arr.length;
  for(var i=arr.length-1;i>=0;i--){var P=arr[i].pts;for(var j=0;j<P.length;j++){var dx=(P[j][0]-p[0])*W/Math.max(W,H),dy=(P[j][1]-p[1])*H/Math.max(W,H);if(dx*dx+dy*dy<r*r){arr.splice(i,1);break}}}
  if(arr.length!==n)redraw()}

var activeId=null;
function down(e){
  if(e.pointerType==='pen')penSeen=true;
  if(penSeen&&e.pointerType==='touch')return;           /* 用 Pencil 时忽略手掌 */
  if(e.button>0)return;
  activeId=e.pointerId;try{cv.setPointerCapture(e.pointerId)}catch(_){}
  var p=pt(e);
  if(st.tool==='laser'){laser.push([p[0],p[1],performance.now()]);if(!laserRAF)laserLoop();return}
  if(st.tool==='eraser'){eraseAt(p);return}
  live={tool:st.tool,color:st.color,pts:[p]};redraw();e.preventDefault()}
function move(e){
  if(st.tool==='laser'&&(activeId===e.pointerId||e.pointerType==='mouse')){var q=pt(e);laser.push([q[0],q[1],performance.now()]);if(!laserRAF)laserLoop();return}
  if(activeId!==e.pointerId)return;
  var evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];if(!evs.length)evs=[e];
  if(st.tool==='eraser'){evs.forEach(function(v){eraseAt(pt(v))});return}
  if(!live)return;evs.forEach(function(v){live.pts.push(pt(v))});redraw()}
function up(e){if(activeId!==e.pointerId)return;activeId=null;
  if(live&&live.pts.length){page().push(live);live=null;redraw();sync()}}
cv.addEventListener('pointerdown',down);cv.addEventListener('pointermove',move);
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
['touchstart','touchmove','touchend'].forEach(function(t){cv.addEventListener(t,function(e){if(D.classList.contains('drawing'))e.stopPropagation()},{passive:true})});

/* Apple Pencil 在一般模式下直接落笔：自动进入画笔 */
document.addEventListener('pointerdown',function(e){
  if(e.pointerType!=='pen'||D.classList.contains('drawing'))return;
  if(e.target.closest('a,button,input,select,textarea,label,.inkbar,.dlmenu,.top,.bar,[data-noink]'))return;
  setDraw(true);if(st.tool==='eraser'||st.tool==='laser')pick('pen');paint();
  down(e)},true);

/* ---------- toolbar ---------- */
var bar=document.createElement('div');bar.className='inkbar';bar.setAttribute('role','toolbar');
bar.innerHTML='<button data-a="prev" class="x-m" title="←">'+svg('left')+'</button><span class="pg" id="inkPg"></span><button data-a="next" class="x-m" title="→">'+svg('right')+'</button><span class="sep x-m"></span>'+
 '<button data-t="pen" title="P">'+svg('pen')+'</button><button data-t="hl" title="H">'+svg('hl')+'</button><button data-t="laser" title="K">'+svg('laser')+'</button><button data-t="eraser" title="E">'+svg('eraser')+'</button><span class="sep"></span>'+
 COLORS.map(function(c){return '<button class="sw" data-c="'+c+'" aria-label="'+c+'"><i style="background:'+c+'"></i></button>'}).join('')+
 '<span class="sep"></span><button data-a="undo" title="Z">'+svg('undo')+'</button><button data-a="clear" title="C">'+svg('clear')+'</button><button data-a="close" title="Esc">'+svg('close')+'</button>';
document.body.appendChild(bar);
bar.addEventListener('pointerdown',function(e){e.stopPropagation()});
bar.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;
  if(b.dataset.t)pick(b.dataset.t);
  else if(b.dataset.c){if(st.tool==='eraser'||st.tool==='laser')pick('pen');st.color=colorOf[st.tool]=b.dataset.c}
  else act(b.dataset.a);paint()});
function act(a){if(a==='undo'){page().pop();redraw();sync()}else if(a==='clear'){pages[cur()]=[];redraw();sync()}
  else if(a==='close')setDraw(false);else if(a==='prev'&&window.Deck)window.Deck.go(cur()-1);else if(a==='next'&&window.Deck)window.Deck.go(cur()+1)}
function pick(t){st.tool=t;if(colorOf[t])st.color=colorOf[t]}
function paint(){[].forEach.call(bar.querySelectorAll('[data-t]'),function(b){b.classList.toggle('on',b.dataset.t===st.tool)});
  [].forEach.call(bar.querySelectorAll('[data-c]'),function(b){b.classList.toggle('on',b.dataset.c===st.color&&st.tool!=='eraser'&&st.tool!=='laser')});
  ['pen','hl','laser','eraser'].forEach(function(t){D.classList.toggle('t-'+t,t===st.tool)});
  var pg=document.getElementById('inkPg');if(pg&&window.Deck)pg.textContent=(cur()+1)+' / '+window.Deck.N}
function setDraw(on){D.classList.toggle('drawing',on);if(btnPen)btnPen.classList.toggle('on',on);paint();redraw()}
function sync(){}

/* ---------- top buttons ---------- */
var tools=document.querySelector('.top .tools'),btnPen=null;
if(tools){
  btnPen=document.createElement('button');btnPen.id='bPen';btnPen.title='P';btnPen.innerHTML=T('画笔','Pen');
  btnPen.onclick=function(){setDraw(!D.classList.contains('drawing'))};
  tools.insertBefore(btnPen,tools.firstChild);
  if(DL.zh||DL.en){
    var w=document.createElement('div');w.className='dlwrap';
    var b=document.createElement('button');b.id='bDl';b.innerHTML=T('下载','Download');
    var m=document.createElement('div');m.className='dlmenu';
    function item(l,k,zh,en,sub){return DL[l]&&DL[l][k]?'<a class="'+l+'" href="'+DL[l][k]+'" download data-umami-event="deck-download-'+k+'-'+l+'"><span>'+T(zh,en)+'</span><small>'+sub+'</small></a>':''}
    m.innerHTML=item('zh','pdf','PDF','PDF','.pdf')+item('zh','pptx','PowerPoint','PowerPoint','.pptx')+item('en','pdf','PDF','PDF','.pdf')+item('en','pptx','PowerPoint','PowerPoint','.pptx')+
      '<p>'+T('每页是整张图，版面跟网页一样；文字不能直接改。','Each slide is a full image, identical to the web version; text is not editable.')+'</p>';
    /* 菜单放在 body：顶栏用了 mix-blend-mode，放里面颜色会被反掉 */
    b.onclick=function(e){e.stopPropagation();var r=b.getBoundingClientRect();m.style.top=(r.bottom+8)+'px';m.style.right=Math.max(8,innerWidth-r.right)+'px';m.classList.toggle('show')};
    document.addEventListener('click',function(e){if(!w.contains(e.target)&&!m.contains(e.target))m.classList.remove('show')});
    addEventListener('resize',function(){m.classList.remove('show')});
    w.appendChild(b);tools.appendChild(w);document.body.appendChild(m);
  }
}

/* ---------- keys ---------- */
document.addEventListener('keydown',function(e){
  var t=e.target;if(t&&/INPUT|TEXTAREA|SELECT/.test(t.tagName))return;
  var k=e.key,drawing=D.classList.contains('drawing');
  if((e.metaKey||e.ctrlKey)&&(k==='z'||k==='Z')&&drawing){e.preventDefault();e.stopImmediatePropagation();act('undo');return}
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  var map={p:'pen',h:'hl',k:'laser',e:'eraser'},lk=k.toLowerCase();
  if(map[lk]){e.stopImmediatePropagation();pick(map[lk]);setDraw(true);return}
  if(!drawing)return;
  if(k==='Escape'){e.stopImmediatePropagation();setDraw(false)}
  else if(lk==='z'){e.stopImmediatePropagation();act('undo')}
  else if(lk==='c'){e.stopImmediatePropagation();act('clear')}
  else if(k==='Backspace'){e.stopImmediatePropagation();e.preventDefault()}       /* 画画时不要误翻上一页 */
},true);

document.addEventListener('deck:change',function(){live=null;laser=[];redraw();paint()});
size();paint();
})();
