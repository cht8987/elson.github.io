/* Case-study behaviour. Shared by case-study-*.html and *-zh.html.
   Needs: <html class="js"> (+ "static" for ?shot=1 / reduced motion) set by the inline snippet in <head>. */
(function(){
var root=document.documentElement,S=root.classList.contains('static');
var $=function(s,c){return(c||document).querySelector(s)},$$=function(s,c){return[].slice.call((c||document).querySelectorAll(s))};

/* reveals */
if(!S&&'IntersectionObserver' in window){
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.12,rootMargin:'0px 0px -6% 0px'});
  $$('.rv,.mask:not(.hm)').forEach(function(el){io.observe(el)});
  setTimeout(function(){$$('.hm').forEach(function(el){el.classList.add('in')})},150);
}else{$$('.rv,.mask').forEach(function(el){el.classList.add('in')})}

/* count-up: <span data-count="200" data-prefix="RM" data-suffix="K">RM200K</span>
   (text inside = final value, kept when static / no JS) */
function fmt(n){return n>=1000?n.toLocaleString('en-US'):String(n)}
if(!S&&'IntersectionObserver' in window){
  var cio=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;
    $$('[data-count]',e.target).forEach(function(el){var to=+el.dataset.count,p0=el.dataset.prefix||'',s0=el.dataset.suffix||'',t0=null,dur=to>1000?2200:1500;
      (function f(ts){if(!t0)t0=ts;var p=Math.min(1,(ts-t0)/dur),v=1-Math.pow(1-p,4);el.textContent=p0+fmt(Math.round(to*v))+s0;if(p<1)requestAnimationFrame(f)})(performance.now())});
    cio.unobserve(e.target)})},{threshold:.4});
  $$('.c-metrics,.c-results').forEach(function(el){$$('[data-count]',el).forEach(function(n){n.textContent=(n.dataset.prefix||'')+'0'+(n.dataset.suffix||'')});cio.observe(el)});
}

/* progress bar */
var bar=$('#bar'),tick=false;
function update(){tick=false;var H=root.scrollHeight-window.innerHeight;bar.style.transform='scaleX('+(H>0?window.scrollY/H:0)+')'}
addEventListener('scroll',function(){if(!tick){tick=true;requestAnimationFrame(update)}},{passive:true});addEventListener('resize',update);update();

/* lightbox: every <figure class="c-fig"> opens large; caption = its <figcaption> */
var figs=$$('.c-fig');
if(figs.length){
  var lb=document.createElement('div');lb.className='lb';lb.hidden=true;lb.setAttribute('role','dialog');lb.setAttribute('aria-modal','true');
  lb.innerHTML='<button type="button" class="lb-x" aria-label="Close"><svg class="i"><use href="#x"/></svg></button><button type="button" class="lb-p" aria-label="Previous"><svg class="i" style="transform:scaleX(-1)"><use href="#arrow"/></svg></button><button type="button" class="lb-n" aria-label="Next"><svg class="i"><use href="#arrow"/></svg></button><img alt=""><div class="lb-c"></div>';
  document.body.appendChild(lb);
  var img=$('img',lb),cap=$('.lb-c',lb),cur=0,last=null;
  var vis=function(){return figs.filter(function(f){return !f.hidden})};
  var show=function(i){var v=vis();if(!v.length)return;cur=(i+v.length)%v.length;var f=v[cur],im=$('img',f),fc=$('figcaption',f);img.src=im.dataset.full||im.currentSrc||im.src;img.alt=im.alt;cap.textContent=fc?fc.textContent:im.alt};
  var open=function(f){last=document.activeElement;lb.hidden=false;lb.classList.add('on');document.body.style.overflow='hidden';show(vis().indexOf(f));$('.lb-x',lb).focus()};
  var close=function(){lb.classList.remove('on');lb.hidden=true;document.body.style.overflow='';if(last)last.focus()};
  figs.forEach(function(f){f.tabIndex=0;f.setAttribute('role','button');f.addEventListener('click',function(){open(f)});f.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();open(f)}})});
  $('.lb-x',lb).addEventListener('click',close);
  $('.lb-p',lb).addEventListener('click',function(){show(cur-1)});
  $('.lb-n',lb).addEventListener('click',function(){show(cur+1)});
  lb.addEventListener('click',function(e){if(e.target===lb)close()});
  document.addEventListener('keydown',function(e){if(lb.hidden)return;if(e.key==='Escape')close();else if(e.key==='ArrowLeft')show(cur-1);else if(e.key==='ArrowRight')show(cur+1)});
}

/* remember language choice site-wide */
document.addEventListener('click',function(e){
  var a=e.target.closest&&e.target.closest('a.lang');if(!a)return;
  try{var zh=/-zh\.html|portfolio-zh/.test(a.getAttribute('href')||'');localStorage.setItem('elson-lang',zh?'zh':'en');sessionStorage.setItem('lang-no-redirect','1')}catch(_){}
});
})();
