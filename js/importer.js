/* Turns files into chapters and pages. PDF, DOCX, EPUB, TXT, MD, HTML, images, ZIP. */
(function(){
 const {esc,sanitize,okSrc}=Eynex, uid=()=>EmzyDB.id('page');
 const htmlPage=html=>({id:uid(),type:'html',html}), imgPage=src=>({id:uid(),type:'image',src});
 const byName=(a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'});
 const MIME={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',bmp:'image/bmp'};
 const ext=n=>n.split('.').pop().toLowerCase();

 /* Keep pictures a sensible size so books load fast and storage lasts. */
 async function shrink(src,max=1600){
  if(!/^data:/.test(src))return src;
  const img=new Image();img.src=src;try{await img.decode();}catch(e){return src;}
  const k=Math.min(1,max/Math.max(img.width,img.height));
  if(k===1&&src.length<700000)return src;
  const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
  return c.toDataURL('image/jpeg',.86);
 }
 const imageFile=async file=>shrink(await EmzyDB.fileData(file));

 /* Split a long flow of HTML into 600×800 pages by measuring it. */
 async function paginate(html){
  const rig=document.createElement('div');rig.className='sheet measure';rig.innerHTML='<div class="page-content"></div>';document.body.append(rig);
  const box=rig.firstChild,pages=[];
  const src=document.createElement('div');src.innerHTML=sanitize(html);
  await Promise.all([...src.querySelectorAll('img')].map(i=>i.decode().catch(()=>{})));
  const fits=()=>box.scrollHeight<=box.clientHeight+1;
  const flush=()=>{if(box.textContent.trim()||box.querySelector('img,hr'))pages.push(box.innerHTML);box.innerHTML='';};
  const queue=[...src.childNodes];
  let guard=0;
  while(queue.length&&guard++<20000){
   const node=queue.shift();box.append(node);
   if(node.nodeType===1){const imgs=node.matches('img')?[node]:[...node.querySelectorAll('img')];await Promise.all(imgs.map(i=>i.decode().catch(()=>{})));}
   if(fits())continue;
   const rest=splitToFit(node,fits);
   if(rest){flush();queue.unshift(rest);continue;}
   if(box.childNodes.length>1){node.remove();flush();queue.unshift(node);continue;}
   if(node.nodeType===1&&node.childNodes.length>1){const kids=[...node.childNodes];node.remove();queue.unshift(...kids);continue;}
   flush();                                   // one thing bigger than a page: give it its own
  }
  flush();rig.remove();return pages;
 }
 /* Cut a paragraph at the last word that fits, keeping bold/italic. */
 function splitToFit(node,fits){
  if(node.nodeType!==1||!/^(P|DIV|BLOCKQUOTE|LI)$/.test(node.tagName))return null;
  const full=node.cloneNode(true),cuts=[];
  const walker=document.createTreeWalker(full,NodeFilter.SHOW_TEXT);
  for(let t,n=0;(t=walker.nextNode());n++){const re=/\s+/g;let m;while((m=re.exec(t.data)))cuts.push([n,m.index+m[0].length]);}
  const part=([n,off],head)=>{const c=full.cloneNode(true),w=document.createTreeWalker(c,NodeFilter.SHOW_TEXT);let t;for(let i=0;i<=n;i++)t=w.nextNode();const r=document.createRange();r.selectNodeContents(c);head?r.setStart(t,off):r.setEnd(t,off);r.deleteContents();return c;};
  let lo=0,hi=cuts.length-1,best=-1;
  while(lo<=hi){const mid=(lo+hi)>>1,h=part(cuts[mid],true);node.replaceChildren(...h.childNodes);if(fits()){best=mid;lo=mid+1;}else hi=mid-1;}
  if(best<0){node.replaceChildren(...full.cloneNode(true).childNodes);return null;}
  node.replaceChildren(...part(cuts[best],true).childNodes);
  return part(cuts[best],false);
 }

 /* ---------- optional AI, through the Netlify function ---------- */
 async function ai(payload){
  const u=await EmzyDB.auth.user();
  if(!u)throw new Error('AI needs the online version: connect Supabase, sign in as admin and add an AI key on Netlify.');
  const r=await fetch('/.netlify/functions/ai',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+u.token},body:JSON.stringify(payload)});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(data.error||'AI is not available on this site yet.');
  return sanitize(data.html);
 }

 /* ---------- PDF ---------- */
 async function pdf(file,{mode,useAi,status}){
  const lib=await import('./vendor/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc=new URL('js/vendor/pdf.worker.min.mjs',location.href).href;
  const task=lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false});
  const doc=await task.promise,pages=[];let flow='';
  const flushText=async()=>{if(!flow)return;if(useAi){status('AI is tidying the text…');flow=await tidy(flow,status);}(await paginate(flow)).forEach(h=>pages.push(htmlPage(h)));flow='';};
  const picture=async p=>{const base=p.getViewport({scale:1}),vp=p.getViewport({scale:Math.min(1400/base.height,2.5)});const c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;await p.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;return c.toDataURL('image/jpeg',.84);};
  for(let n=1;n<=doc.numPages;n++){
   status(`Reading PDF page ${n} of ${doc.numPages}…`);
   const p=await doc.getPage(n);
   if(mode==='keep'){pages.push(imgPage(await picture(p)));continue;}
   const content=await p.getTextContent(),html=textToHtml(content.items);
   if(html.replace(/<[^>]+>/g,'').trim().length>20){flow+=html;continue;}
   await flushText();                                        // scanned or picture page
   const shot=await picture(p);
   if(useAi){status(`AI is reading scanned page ${n}…`);const read=await ai({task:'ocr',image:await shrink(shot,1200)});
    if(read.replace(/<[^>]+>/g,'').trim().length>20){(await paginate(read)).forEach(h=>pages.push(htmlPage(h)));continue;}}
   pages.push(imgPage(shot));
  }
  await flushText();await task.destroy();
  return [{title:'',pages}];
 }
 function textToHtml(items){
  const lines=[];
  items.filter(i=>i.str!==undefined).forEach(i=>{const y=i.transform[5],size=Math.hypot(i.transform[2],i.transform[3])||i.height||10,last=lines[lines.length-1];
   if(last&&Math.abs(last.y-y)<size*.5){last.text+=i.str;last.size=Math.max(last.size,size);}else if(i.str.trim())lines.push({y,size,text:i.str});});
  if(!lines.length)return '';
  const sizes=lines.map(l=>Math.round(l.size)).sort((a,b)=>a-b),body=sizes[sizes.length>>1];
  const out=[];let para='',prev=null;
  const end=()=>{if(para.trim())out.push(`<p>${esc(para.trim())}</p>`);para='';};
  lines.forEach(l=>{
   if(l.size>body*1.3){end();out.push(`<h2>${esc(l.text.trim())}</h2>`);prev=l;return;}
   if(prev&&(Math.abs(prev.y-l.y)>l.size*1.9))end();
   if(/^\s*\d{1,4}\s*$/.test(l.text))return;                 // lone page numbers
   para=para.endsWith('-')?para.slice(0,-1)+l.text:para+(para?' ':'')+l.text;prev=l;
  });
  end();return out.join('');
 }
 /* Send long text to the AI in pieces so no request is too big. */
 async function tidy(html,status){
  const d=document.createElement('div');d.innerHTML=html;
  const chunks=[''];[...d.children].forEach(el=>{if((chunks[chunks.length-1]+el.outerHTML).length>7000&&chunks[chunks.length-1])chunks.push('');chunks[chunks.length-1]+=el.outerHTML;});
  let out='';
  for(let i=0;i<chunks.length;i++){status?.(`AI is tidying part ${i+1} of ${chunks.length}…`);
   out+=/<img/.test(chunks[i])?chunks[i]:await ai({task:'tidy',html:chunks[i]});}
  return out;
 }

 /* ---------- other formats ---------- */
 async function flowPages(html,{mode,useAi,status}){
  if(mode!=='keep'&&useAi)html=await tidy(sanitize(html),status);
  return (await paginate(html)).map(htmlPage);
 }
 async function docx(file,o){
  o.status('Reading Word document…');
  const r=await window.mammoth.convertToHtml({arrayBuffer:await file.arrayBuffer()});
  return [{title:'',pages:await flowPages(r.value,o)}];
 }
 const textHtml=t=>t.replace(/\r/g,'').split(/\n{2,}/).map(b=>{
  const h=b.match(/^(#{1,3})\s+(.*)/);if(h)return `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`;
  return `<p>${inline(b).replace(/\n/g,'<br>')}</p>`;}).join('');
 const inline=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/(^|\W)\*(?!\s)(.+?)\*/g,'$1<i>$2</i>');

 async function epub(file,o){
  const zip=await JSZip.loadAsync(file),xml=async p=>new DOMParser().parseFromString(await zip.file(p).async('string'),'application/xml');
  const opfPath=(await xml('META-INF/container.xml')).querySelector('rootfile').getAttribute('full-path');
  const opf=await xml(opfPath);
  const join=(base,rel)=>decodeURIComponent(new URL(rel,'http://x/'+base).pathname.slice(1));
  const items=Object.fromEntries([...opf.getElementsByTagName('item')].map(i=>[i.getAttribute('id'),i.getAttribute('href')]));
  const chapters=[];
  for(const ref of [...opf.getElementsByTagName('itemref')]){
   const path=join(opfPath,items[ref.getAttribute('idref')]||'');if(!zip.file(path))continue;
   o.status(`Reading EPUB section ${chapters.length+1}…`);
   const doc=new DOMParser().parseFromString(await zip.file(path).async('string'),'text/html');
   for(const el of [...doc.querySelectorAll('img,image')]){
    const href=el.getAttribute('src')||el.getAttribute('xlink:href')||el.getAttribute('href'),p=href&&join(path,href),f=p&&zip.file(p);
    const img=doc.createElement('img');if(f&&MIME[ext(p)])img.setAttribute('src',await shrink(`data:${MIME[ext(p)]};base64,`+await f.async('base64'),1200));
    (el.closest('svg')||el).replaceWith(img);
   }
   const title=doc.querySelector('h1,h2,h3')?.textContent.trim().slice(0,90)||'';
   const pages=await flowPages(doc.body.innerHTML,o);
   if(pages.length)chapters.push({title,pages});
  }
  return chapters;
 }
 async function zipImages(file,status){
  const zip=await JSZip.loadAsync(file),names=Object.keys(zip.files).filter(n=>!zip.files[n].dir&&MIME[ext(n)]&&!n.includes('__MACOSX')).sort(byName);
  const pages=[];
  for(const n of names){status(`Unpacking ${pages.length+1} of ${names.length}…`);pages.push(imgPage(await shrink(`data:${MIME[ext(n)]};base64,`+await zip.file(n).async('base64'))));}
  return [{title:'',pages}];
 }

 async function files(list,opts){
  const o={mode:'edit',useAi:false,status(){},...opts};
  const all=[...list].sort((a,b)=>byName(a.name,b.name)),chapters=[];let pictures=null;
  for(const f of all){
   const e=ext(f.name),name=f.name.replace(/\.[^.]+$/,'');let got;
   if(MIME[e]){if(!pictures){pictures={title:name,pages:[]};chapters.push(pictures);}o.status(`Adding ${f.name}…`);pictures.pages.push(imgPage(await imageFile(f)));continue;}
   pictures=null;
   if(e==='pdf')got=await pdf(f,o);
   else if(e==='docx')got=await docx(f,o);
   else if(e==='epub')got=await epub(f,o);
   else if(e==='zip')got=await zipImages(f,o.status);
   else if(e==='txt'||e==='md')got=[{title:'',pages:await flowPages(textHtml(await f.text()),o)}];
   else if(e==='html'||e==='htm')got=[{title:'',pages:await flowPages(new DOMParser().parseFromString(await f.text(),'text/html').body.innerHTML,o)}];
   else throw new Error(e==='doc'?'Old .doc files are not supported. Save it as .docx first.':`Cannot read .${e} files. Export it to PDF or DOCX first.`);
   got.forEach((c,i)=>{c.title=c.title||(got.length>1?`${name} — ${i+1}`:name);if(c.pages.length)chapters.push(c);});
  }
  if(!chapters.length)throw new Error('No readable pages were found.');
  return chapters;
 }
 window.Importer={files,paginate,shrink,imageFile,ai,tidy,htmlPage,imgPage};
})();
