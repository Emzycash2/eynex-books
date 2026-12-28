/* Book studio: type into pages and draw on them. */
(function(){
 const $=id=>document.getElementById(id),{sanitize,toast,safeSrc,page}=Eynex;
 let chapter,index,onSave,p,mode,dirty=false,timer,range,inserting=false;
 const root=$('editor'),area=$('write-area'),canvas=$('draw-area'),ctx=canvas.getContext('2d'),desk=$('desk'),paper=$('paper');
 const W=900,H=1200,ink=document.createElement('canvas');ink.width=W;ink.height=H;const ix=ink.getContext('2d',{willReadFrequently:true});
 let bg=null,tool='pen',undos=[],redos=[],start=null,last=null;

 function fit(){const s=Math.min((desk.clientWidth-16)/600,mode==='draw'?(desk.clientHeight-16)/800:1.1);paper.style.setProperty('--s',Math.max(s,.3));paper.parentElement.scrollTop=0;}
 function setMode(m){mode=m;area.hidden=m!=='write';canvas.hidden=m!=='draw';$('write-tools').hidden=m!=='write';$('draw-tools').hidden=m!=='draw';fit();}
 const status=t=>$('ed-saved').textContent=t;

 async function load(){
  p=chapter.pages[index];inserting=false;dirty=false;status('');
  $('ed-label').textContent=`${chapter.title} · page ${index+1} of ${chapter.pages.length}`;
  $('ed-prev').disabled=index===0;$('ed-next').disabled=index>=chapter.pages.length-1;
  if(p.type==='html'){setMode('write');area.innerHTML=sanitize(p.html);overflow();area.focus({preventScroll:true});}
  else{setMode('draw');await startDrawing(p.src);}
 }
 async function startDrawing(src){
  ix.clearRect(0,0,W,H);bg=null;undos=[];redos=[];
  if(safeSrc(src)){const img=new Image();img.crossOrigin='anonymous';img.src=/^https:/.test(src)?src+'?edit':src;try{await img.decode();bg=img;}catch(e){toast('Could not load that picture.');}}
  paint();
 }
 function composite(target,withPaper=true){
  if(withPaper){target.fillStyle='#fff';target.fillRect(0,0,W,H);}
  if(bg){const k=Math.min(W/bg.width,H/bg.height);target.drawImage(bg,(W-bg.width*k)/2,(H-bg.height*k)/2,bg.width*k,bg.height*k);}
  target.drawImage(ink,0,0);
 }
 const paint=()=>composite(ctx);

 /* ---- saving ---- */
 function changed(){dirty=true;status('Saving…');clearTimeout(timer);if(mode==='write')timer=setTimeout(flush,900);else status('Unsaved drawing');}
 async function flush(){
  clearTimeout(timer);if(!dirty||inserting)return;dirty=false;
  if(mode==='write')p.html=sanitize(area.innerHTML);
  else{paint();p.type='image';p.src=canvas.toDataURL('image/jpeg',.9);}
  try{await onSave();status('Saved ✓');}catch(e){dirty=true;status('Not saved');toast('Could not save: '+e.message);}
 }
 function overflow(){const over=area.scrollHeight>area.clientHeight+2;$('ed-split').hidden=!over;area.classList.toggle('over',over);}

 /* ---- writing ---- */
 document.addEventListener('selectionchange',()=>{const s=getSelection();if(s.rangeCount&&area.contains(s.anchorNode))range=s.getRangeAt(0).cloneRange();});
 function restore(){area.focus({preventScroll:true});if(range){const s=getSelection();s.removeAllRanges();s.addRange(range);}}
 function command(name,value){restore();document.execCommand('styleWithCSS',false,name!=='fontSize'&&name!=='fontName');document.execCommand(name,false,value);changed();overflow();}
 $('write-tools').querySelectorAll('button[data-cmd]').forEach(b=>{b.onmousedown=e=>e.preventDefault();b.onclick=()=>command(b.dataset.cmd);});
 $('write-tools').querySelectorAll('select[data-cmd],input[data-cmd]').forEach(el=>el.onchange=()=>command(el.dataset.cmd,el.value));
 area.addEventListener('input',()=>{changed();overflow();});
 area.addEventListener('paste',e=>{e.preventDefault();const h=e.clipboardData.getData('text/html'),t=e.clipboardData.getData('text/plain');document.execCommand(h?'insertHTML':'insertText',false,h?sanitize(h):t);});
 $('ed-image').onclick=()=>$('ed-image-file').click();
 $('ed-image-file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const src=await Importer.shrink(await EmzyDB.fileData(f),1100);restore();document.execCommand('insertHTML',false,`<img src="${src}" alt="">`);changed();setTimeout(overflow,150);};
 $('ed-sketch').onclick=async()=>{await flush();inserting=true;setMode('draw');await startDrawing(null);};
 $('ed-split').onclick=async()=>{
  const parts=await Importer.paginate(area.innerHTML);if(parts.length<2)return toast('Nothing to move. Try a smaller picture.');
  p.html=parts[0];chapter.pages.splice(index+1,0,...parts.slice(1).map(Importer.htmlPage));
  dirty=false;await onSave();await load();toast(`Moved text onto ${parts.length-1} new page(s).`);
 };
 $('ed-ai').onclick=async()=>{if(!area.textContent.trim())return toast('Write something first.');if(!confirm('Send this page to the AI to fix spelling and layout?'))return;const b=$('ed-ai');b.disabled=true;status('AI working…');
  const target=p;try{const html=await Importer.tidy(sanitize(area.innerHTML));if(p===target){area.innerHTML=html;changed();overflow();}}catch(e){toast(e.message);status('');}b.disabled=false;};

 /* ---- drawing ---- */
 const point=e=>{const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*W,y:(e.clientY-r.top)/r.height*H,p:e.pointerType==='pen'&&e.pressure?e.pressure*1.6:1};};
 const snapshot=()=>{undos.push(ix.getImageData(0,0,W,H));if(undos.length>15)undos.shift();redos=[];};
 function style(c,pt){
  c.lineCap=c.lineJoin='round';c.strokeStyle=c.fillStyle=$('draw-color').value;
  c.globalCompositeOperation=tool==='eraser'?'destination-out':'source-over';c.globalAlpha=tool==='marker'?.35:1;
  c.lineWidth=$('draw-size').value*(tool==='marker'?4:tool==='eraser'?3:1)*(pt?.p||1);
 }
 function shape(c,a,b){style(c);c.beginPath();if(tool==='line'){c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);}else if(tool==='rect')c.rect(a.x,a.y,b.x-a.x,b.y-a.y);else c.ellipse((a.x+b.x)/2,(a.y+b.y)/2,Math.abs(b.x-a.x)/2,Math.abs(b.y-a.y)/2,0,0,7);c.stroke();c.globalAlpha=1;}
 function stroke(a,b){style(ix,b);ix.beginPath();ix.moveTo(a.x,a.y);ix.lineTo(b.x+.01,b.y);ix.stroke();ix.globalAlpha=1;ix.globalCompositeOperation='source-over';paint();}
 function fill(at){
  const ref=document.createElement('canvas');ref.width=W;ref.height=H;const rx=ref.getContext('2d',{willReadFrequently:true});composite(rx);
  const src=rx.getImageData(0,0,W,H).data,out=ix.getImageData(0,0,W,H),seen=new Uint8Array(W*H);
  const x=Math.floor(at.x),y=Math.floor(at.y);if(x<0||y<0||x>=W||y>=H)return;
  const o=(y*W+x)*4,hex=$('draw-color').value,col=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  const like=i=>Math.abs(src[i*4]-src[o])+Math.abs(src[i*4+1]-src[o+1])+Math.abs(src[i*4+2]-src[o+2])<90;
  const stack=[y*W+x];
  while(stack.length){const i=stack.pop();if(seen[i]||!like(i))continue;seen[i]=1;out.data.set([...col,255],i*4);
   if(i%W>0)stack.push(i-1);if(i%W<W-1)stack.push(i+1);if(i>=W)stack.push(i-W);if(i<W*(H-1))stack.push(i+W);}
  ix.putImageData(out,0,0);
 }
 canvas.addEventListener('pointerdown',e=>{
  e.preventDefault();const at=point(e);
  if(tool==='text'){const t=prompt('Text to add:');if(!t)return;snapshot();style(ix);ix.font=`600 ${12+$('draw-size').value*3}px 'DM Sans',sans-serif`;t.split('\\n').forEach((l,i)=>ix.fillText(l,at.x,at.y+i*(18+$('draw-size').value*3)));paint();changed();return;}
  snapshot();
  if(tool==='fill'){fill(at);paint();changed();return;}
  canvas.setPointerCapture(e.pointerId);start=last=at;if(tool==='pen'||tool==='marker'||tool==='eraser')stroke(at,at);
 });
 canvas.addEventListener('pointermove',e=>{if(!start)return;const at=point(e);
  if(tool==='line'||tool==='rect'||tool==='ellipse'){paint();shape(ctx,start,at);}else stroke(last,at);last=at;});
 const lift=()=>{if(!start)return;if(tool==='line'||tool==='rect'||tool==='ellipse'){shape(ix,start,last);paint();}start=null;changed();};
 canvas.addEventListener('pointerup',lift);canvas.addEventListener('pointercancel',lift);
 $('draw-tools').querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{tool=b.dataset.tool;$('draw-tools').querySelectorAll('[data-tool]').forEach(x=>x.classList.toggle('on',x===b));});
 const travel=(from,to)=>{if(!from.length)return;to.push(ix.getImageData(0,0,W,H));ix.putImageData(from.pop(),0,0);paint();changed();};
 $('draw-undo').onclick=()=>travel(undos,redos);$('draw-redo').onclick=()=>travel(redos,undos);
 $('draw-clear').onclick=()=>{snapshot();ix.clearRect(0,0,W,H);paint();changed();};
 $('draw-image').onclick=()=>$('draw-image-file').click();
 $('draw-image-file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const img=new Image();img.src=await Importer.imageFile(f);await img.decode();snapshot();const k=Math.min(1,W*.9/img.width,H*.9/img.height);ix.globalCompositeOperation='source-over';ix.drawImage(img,(W-img.width*k)/2,(H-img.height*k)/2,img.width*k,img.height*k);paint();changed();};
 $('draw-done').onclick=async()=>{
  if(inserting){paint();const src=await Importer.shrink(canvas.toDataURL('image/png'),900);inserting=false;dirty=false;setMode('write');restore();document.execCommand('insertHTML',false,`<img src="${src}" alt="Drawing">`);changed();setTimeout(overflow,150);return;}
  await flush();
 };

 /* ---- moving between pages ---- */
 async function go(i){await flush();if(dirty&&!inserting)return;index=i;await load();}
 $('ed-prev').onclick=()=>go(index-1);$('ed-next').onclick=()=>go(index+1);
 $('ed-new').onclick=async()=>{await flush();chapter.pages.splice(index+1,0,Importer.htmlPage(''));index++;await onSave();await load();};
 let done;
 $('ed-close').onclick=async()=>{if(inserting){inserting=false;dirty=false;setMode('write');area.focus();return;}await flush();if(dirty&&!confirm('This page could not be saved. Close anyway?'))return;root.hidden=true;document.body.classList.remove('locked');done?.();};
 addEventListener('resize',()=>{if(!root.hidden)fit();});
 addEventListener('beforeunload',e=>{if(!root.hidden&&dirty)e.preventDefault();});
 window.Editor={async open(ch,i,save,closed){chapter=ch;index=i;onSave=save;done=closed;root.hidden=false;document.body.classList.add('locked');await load();}};
})();
