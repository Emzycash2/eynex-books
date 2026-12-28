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

 /* Change the version whenever the wording changes, and everyone is asked to read it again. */
 const NOTICE={version:'2026-12-28',html:`<p><b>AI and book content.</b> Eynex Books may use Google's AI to convert or tidy book content, including unpublished drafts. On Google's free service, Google may use that content and the AI's replies to improve its products, and human reviewers may read them.</p><p>Your account details and reading history are not sent to the AI. If you send us writing or artwork to publish, ask us before we run it through AI. <a href="privacy.html" target="_blank">Privacy Policy</a></p>`};
 /* Signed-in people who have not read the current notice must tick it before carrying on. */
 function showNotice(){
  const box=document.createElement('div');box.className='modal-backdrop notice';
  box.innerHTML=`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="notice-title"><h2 id="notice-title">Please read</h2>${NOTICE.html}<label class="check"><input type="checkbox" id="notice-tick"> I have read this notice.</label><div class="form-actions"><button class="button button-ghost" id="notice-out">Sign out</button><button class="button button-dark" id="notice-go" disabled>Continue</button></div></div>`;
  document.body.append(box);document.body.classList.add('locked');
  const tick=box.querySelector('#notice-tick'),go=box.querySelector('#notice-go');
  tick.onchange=()=>go.disabled=!tick.checked;
  go.onclick=async()=>{go.disabled=true;try{await EmzyDB.auth.ackNotice(NOTICE.version);box.remove();document.body.classList.remove('locked');}catch(e){go.disabled=false;toast('Could not save. Try again.');}};
  box.querySelector('#notice-out').onclick=async()=>{await EmzyDB.auth.signOut();location.reload();};
  /* keep keys (page turns, fullscreen) away from the page behind */
  addEventListener('keydown',e=>{if(box.isConnected)e.stopPropagation();},true);
 }

 document.addEventListener('DOMContentLoaded',async()=>{
  const legal=/(terms|privacy|copyright|cookies|guidelines|contact)(\.html)?$/.test(location.pathname);
  const f=document.querySelector('[data-footer]');
  if(f)f.innerHTML=`<a href="terms.html">Terms</a><a href="privacy.html">Privacy</a><a href="copyright.html">Copyright & takedown</a><a href="cookies.html">Cookies & storage</a><a href="guidelines.html">Content rules</a><a href="contact.html">Contact / report</a><span>© ${new Date().getFullYear()} Eynex Books · <a href="mailto:eynexventures@gmail.com">eynexventures@gmail.com</a> · <a href="tel:+2349133126689">09133126689</a></span>`;
  if(!window.EmzyDB?.cloud)return;
  const u=await EmzyDB.auth.user().catch(()=>null);
  if(u&&u.notice!==NOTICE.version&&!legal)showNotice();
  const slot=document.querySelector('[data-account]');
  if(slot){
   slot.innerHTML=`<a href="account.html">${u?esc(u.name):'Sign in'}</a>${u?.role==='admin'?'<a href="admin.html">Admin ↗</a>':''}`;
  }
 });
 window.Eynex={NOTICE,esc,safeSrc,okSrc,sanitize,page,pageInner,sheet,toast,reveal,tilt,calm};
})();
