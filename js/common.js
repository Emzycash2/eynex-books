/* Shared helpers: safe HTML, page rendering, header account link, footer, motion. */
(function(){
 const esc=(s='')=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const okSrc=s=>typeof s==='string'&&(/^data:image\/(png|jpe?g|gif|webp|bmp);base64,[A-Za-z0-9+/=\s]+$/i.test(s)||/^https:\/\/[^\s"'<>]+$/i.test(s));
 const safeSrc=s=>okSrc(s)?esc(s):'';
 const TAGS=new Set('P H1 H2 H3 H4 BR B STRONG I EM U S STRIKE UL OL LI BLOCKQUOTE IMG HR DIV SPAN FONT SUB SUP TABLE TBODY THEAD TR TD TH FIGURE FIGCAPTION PRE CODE'.split(' '));
 const DROP=new Set('SCRIPT STYLE IFRAME OBJECT EMBED SVG MATH TEMPLATE NOSCRIPT LINK META FORM INPUT BUTTON TEXTAREA SELECT TITLE HEAD VIDEO AUDIO'.split(' '));
 const CSS=['text-align','color','background-color','font-size','font-family','font-weight','font-style','text-decoration','text-decoration-line','width','max-width','margin-left','text-indent','line-height'];
 /* Book text is shown to other people, so only harmless markup survives. */
 function sanitize(html){
  const doc=new DOMParser().parseFromString('<body>'+(html||''),'text/html');
  (function walk(node){
   [...node.childNodes].forEach(el=>{
    if(el.nodeType===3)return;
    if(el.nodeType!==1||DROP.has(el.tagName.toUpperCase())){el.remove();return;}
    walk(el);
    if(!TAGS.has(el.tagName)){el.replaceWith(...el.childNodes);return;}
    const keep=[];
    CSS.forEach(p=>{const v=el.style.getPropertyValue(p);if(v&&!/url|expression|\\/i.test(v))keep.push(`${p}:${v}`);});
    [...el.attributes].forEach(a=>{
     const n=a.name.toLowerCase();
     const ok=(el.tagName==='IMG'&&((n==='src'&&okSrc(a.value))||n==='alt'))||(el.tagName==='FONT'&&['color','face','size'].includes(n))||((n==='colspan'||n==='rowspan')&&/^\d+$/.test(a.value));
     if(!ok)el.removeAttribute(a.name);
    });
    if(keep.length)el.setAttribute('style',keep.join(';'));
    if(el.tagName==='IMG'&&!el.getAttribute('src'))el.remove();
   });
  })(doc.body);
  return doc.body.innerHTML;
 }
 /* Old pages are plain image strings; new ones are {id,type:'image'|'html',...}. */
 const page=p=>typeof p==='string'?{type:'image',src:p}:(p||{type:'html',html:''});
 function pageInner(p,label=''){
  p=page(p);
  return p.type==='image'?`<img class="page-image" src="${safeSrc(p.src)}" alt="${esc(label)}" draggable="false">`
   :`<div class="page-content">${sanitize(p.html)}</div>`;
 }
 /* A 600×800 sheet scaled to whatever box holds it. */
 const sheet=(p,label)=>`<div class="sheet">${pageInner(p,label)}</div>`;

 let toastTimer;
 function toast(msg){let t=document.getElementById('toast');if(!t){t=document.createElement('div');t.id='toast';t.className='toast';document.body.append(t);}t.textContent=msg;t.setAttribute('role','status');t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),3200);}

 const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function reveal(sel){
  const els=document.querySelectorAll(sel);if(calm||!('IntersectionObserver'in window))return;
  const io=new IntersectionObserver(list=>list.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}}),{threshold:.08});
  els.forEach((el,i)=>{el.classList.add('reveal');el.style.setProperty('--d',(i%6)*70+'ms');io.observe(el);});
 }
 function tilt(el,max=12){
  if(calm||!el||!matchMedia('(hover:hover)').matches)return;
  el.addEventListener('pointermove',e=>{const r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;el.style.setProperty('--ry',x*max+'deg');el.style.setProperty('--rx',-y*max+'deg');el.style.setProperty('--gx',(x+.5)*100+'%');});
  el.addEventListener('pointerleave',()=>{el.style.removeProperty('--rx');el.style.removeProperty('--ry');});
 }

 document.addEventListener('DOMContentLoaded',async()=>{
  const f=document.querySelector('[data-footer]');
  if(f)f.innerHTML=`<a href="terms.html">Terms</a><a href="privacy.html">Privacy</a><a href="copyright.html">Copyright & takedown</a><a href="cookies.html">Cookies & storage</a><a href="guidelines.html">Content rules</a><a href="contact.html">Contact / report</a><span>© ${new Date().getFullYear()} Eynex Books · <a href="mailto:eynexventures@gmail.com">eynexventures@gmail.com</a> · <a href="tel:+2349133126689">09133126689</a></span>`;
  const slot=document.querySelector('[data-account]');
  if(slot&&window.EmzyDB?.cloud){
   const u=await EmzyDB.auth.user().catch(()=>null);
   slot.innerHTML=`<a href="account.html">${u?esc(u.name):'Sign in'}</a>${u?.role==='admin'?'<a href="admin.html">Admin ↗</a>':''}`;
  }
 });
 window.Eynex={esc,safeSrc,okSrc,sanitize,page,pageInner,sheet,toast,reveal,tilt,calm};
})();
