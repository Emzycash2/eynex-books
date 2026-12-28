(async function(){
 const params=new URLSearchParams(location.search),bookId=params.get('book'),$=id=>document.getElementById(id);
 const {esc,page,sheet,toast,calm}=Eynex;
 const frame=$('page-frame'),stage=$('stage'),main=$('reader-main');
 const user=await EmzyDB.auth.user().catch(()=>null);
 const book=await EmzyDB.one(bookId).catch(()=>undefined);
 const preview=params.has('preview')&&(!EmzyDB.cloud||user?.role==='admin');
 const settings=await EmzyDB.settings.read();
 if(EmzyDB.cloud&&settings.require_login&&!user){location.replace('account.html?next='+encodeURIComponent('reader.html?book='+bookId));return;}
 if(!book||(!preview&&(book.status!=='published'||book.deletedAt))){$('reader-book-title').textContent='Book unavailable';$('reader-chapter-title').textContent='This title is not available';frame.innerHTML='<div class="page-placeholder">This book may be unpublished or removed. Return to the library to browse available titles.</div>';return;}
 $('reader-book-title').textContent=book.title+(preview?' — PREVIEW':'');
 document.title=book.title+' — EYNEX BOOKS';
 if(EmzyDB.cloud&&!preview)EmzyDB.sb.rpc('count_view',{book:bookId}).then(()=>{},()=>{});
 const chapters=(book.chapters||[]).slice().sort((a,b)=>a.number-b.number);
 $('chapter-select').innerHTML=chapters.map(c=>`<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('');

 const pref=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v);}catch(e){return null;}};
 let chapter=null,index=0,flip=null,isDouble=false;
 let wantDouble=pref('eynex-mode')?pref('eynex-mode')==='double':innerWidth>900;
 let sound=pref('eynex-sound')==='1',favourite=false,saveTimer;
 const pages=()=>chapter?.pages||[];

 /* ---- the book itself ---- */
 function build(){
  stopSpeaking();
  if(flip){try{flip.destroy();}catch(e){}flip=null;}
  frame.innerHTML='';
  const list=pages();
  $('reader-chapter-title').textContent=chapter?.title||'No chapters available';
  if(!list.length){frame.innerHTML='<div class="page-placeholder">This chapter has no pages yet.</div>';frame.style.cssText='';status();return;}
  const full=!!document.fullscreenElement||main.classList.contains('immersive');
  const room=Math.max(240,stage.clientWidth-(innerWidth>700?130:8));
  const maxH=full?stage.clientHeight-8:Math.min(innerHeight*(innerWidth>700?.72:.66),860);
  isDouble=wantDouble&&list.length>1&&room>=520;
  const w=Math.floor(Math.min(room/(isDouble?2:1),maxH*.75)),h=Math.floor(w/.75);
  frame.style.width=w*(isDouble?2:1)+'px';frame.style.height=h+'px';
  frame.classList.toggle('double',isDouble);
  const host=document.createElement('div');frame.append(host);
  const nodes=list.map((p,i)=>pageNode(sheet(p,`${chapter.title} — page ${i+1}`),i));
  if(isDouble&&nodes.length%2)nodes.push(pageNode('<div class="sheet"><div class="page-content end-page">✦<br>End of chapter</div></div>',nodes.length));
  frame.style.setProperty('--s',w/600);              // the flip library rewrites page styles
  index=Math.min(index,list.length-1);
  flip=new St.PageFlip(host,{width:w,height:h,size:'fixed',usePortrait:!isDouble,showCover:false,drawShadow:true,maxShadowOpacity:.6,flippingTime:calm?1:850,mobileScrollSupport:true,swipeDistance:25,startPage:index,showPageCorners:true,autoSize:false});
  flip.loadFromHTML(nodes);
  flip.on('flip',e=>{index=Math.min(e.data,pages().length-1);rustle();stopSpeaking();status();remember();});
  status();
  $('mode-btn').textContent=isDouble?'▯ Single page':'▥ Double page';
 }
 function pageNode(html,i){const d=document.createElement('div');d.className='flip-page '+(i%2?'right':'left');d.innerHTML=html;return d;}
 function status(){
  const n=pages().length,last=isDouble?Math.min(n,index-index%2+2):index+1,first=isDouble?index-index%2+1:index+1;
  $('page-counter').textContent=n?`PAGE ${first===last?first:first+'–'+last} / ${n}`:'PAGE 0 / 0';
  $('scrub').max=Math.max(1,n);$('scrub').value=n?index+1:1;
  const c=chapters.indexOf(chapter);
  $('prev-page').disabled=(!n||first<=1)&&c<=0;
  $('next-page').disabled=(!n||last>=n)&&c>=chapters.length-1;
 }
 function remember(){clearTimeout(saveTimer);if(preview)return;saveTimer=setTimeout(()=>EmzyDB.shelf.write(bookId,{chapter_id:chapter.id,page:index}).catch(()=>{}),700);}

 function selectChapter(id,at=0){chapter=chapters.find(c=>c.id===id)||chapters[0]||null;index=at;if(chapter)$('chapter-select').value=chapter.id;build();remember();}
 function move(dir){
  if(!chapter)return;const n=pages().length,c=chapters.indexOf(chapter);
  const atEnd=isDouble?index-index%2+2>=n:index>=n-1, atStart=isDouble?index<2:index<=0;
  if(dir>0&&(atEnd||!n)){if(c<chapters.length-1)selectChapter(chapters[c+1].id);return;}
  if(dir<0&&(atStart||!n)){if(c>0)selectChapter(chapters[c-1].id,Math.max(0,(chapters[c-1].pages||[]).length-1));return;}
  if(dir>0)flip.flipNext();else flip.flipPrev();
 }
 function jump(i){if(!flip)return;index=Math.max(0,Math.min(pages().length-1,i));flip.turnToPage(index);status();remember();}

 /* ---- extras ---- */
 let audio;
 function rustle(){
  if(!sound)return;
  audio=audio||new (window.AudioContext||window.webkitAudioContext)();audio.resume();
  const len=audio.sampleRate*.28,buf=audio.createBuffer(1,len,audio.sampleRate),d=buf.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.sin(Math.PI*i/len)**2;
  const src=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();
  f.type='bandpass';f.frequency.value=2600;f.Q.value=.6;g.gain.value=.16;src.buffer=buf;src.connect(f).connect(g).connect(audio.destination);src.start();
 }
 let speaking=false;
 function stopSpeaking(){if(speaking){speaking=false;speechSynthesis.cancel();}$('speak-btn').textContent='▶ Read aloud';}
 function speak(){
  if(!('speechSynthesis'in window))return toast('This browser cannot read aloud.');
  if(speaking)return stopSpeaking();
  const from=isDouble?index-index%2:index;
  const text=pages().slice(from,from+(isDouble?2:1)).map(page).filter(p=>p.type==='html').map(p=>{const d=document.createElement('div');d.innerHTML=Eynex.sanitize(p.html).replace(/<\/(p|h\d|li|div|blockquote)>/g,'$& ');return d.textContent;}).join(' ').trim();
  if(!text)return toast('Read aloud works on typed text pages.');
  speaking=true;$('speak-btn').textContent='■ Stop';
  const u=new SpeechSynthesisUtterance(text);u.onend=u.onerror=()=>{speaking=false;$('speak-btn').textContent='▶ Read aloud';};speechSynthesis.speak(u);
 }
 function toggleFull(){
  if(document.fullscreenElement){document.exitFullscreen();return;}
  if(main.classList.contains('immersive')){main.classList.remove('immersive');build();return;}
  if(main.requestFullscreen)main.requestFullscreen().catch(()=>{main.classList.add('immersive');build();});
  else{main.classList.add('immersive');build();}              // iPhone has no element fullscreen
 }
 const paintFav=()=>{$('fav-btn').textContent=favourite?'♥ Saved':'♡ Save';$('fav-btn').setAttribute('aria-pressed',favourite);};
 const paintSound=()=>{$('sound-btn').setAttribute('aria-pressed',sound);};

 $('chapter-select').onchange=e=>selectChapter(e.target.value);
 $('prev-page').onclick=()=>move(-1);$('next-page').onclick=()=>move(1);
 $('first-page').onclick=()=>jump(0);$('last-page').onclick=()=>jump(pages().length-1);
 $('scrub').oninput=e=>jump(e.target.value-1);
 $('mode-btn').onclick=()=>{wantDouble=!isDouble;pref('eynex-mode',wantDouble?'double':'single');build();if(wantDouble&&!isDouble)toast('Turn your phone sideways for double page.');};
 $('fullscreen-btn').onclick=toggleFull;
 $('fav-btn').onclick=async()=>{favourite=!favourite;paintFav();await EmzyDB.shelf.write(bookId,{favourite}).catch(e=>toast(e.message));};
 $('sound-btn').onclick=()=>{sound=!sound;pref('eynex-sound',sound?'1':'0');paintSound();rustle();};
 $('speak-btn').onclick=speak;
 document.addEventListener('keydown',e=>{
  if(/SELECT|INPUT/.test(e.target.tagName))return;
  if(e.key==='ArrowRight'||e.key==='PageDown')move(1);
  if(e.key==='ArrowLeft'||e.key==='PageUp')move(-1);
  if(e.key==='f')toggleFull();if(e.key==='d')$('mode-btn').click();
  if(e.key==='Escape'&&main.classList.contains('immersive'))toggleFull();
 });
 let resizeTimer,lastW=innerWidth,lastH=innerHeight;
 const relayout=()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(build,200);};
 addEventListener('resize',()=>{ // ignore the small height change when a phone hides its address bar
  if(innerWidth!==lastW||Math.abs(innerHeight-lastH)>120){lastW=innerWidth;lastH=innerHeight;relayout();}});
 document.addEventListener('fullscreenchange',relayout);
 addEventListener('pagehide',()=>speaking&&speechSynthesis.cancel());

 paintSound();
 const saved=await EmzyDB.shelf.read(bookId).catch(()=>({}));favourite=!!saved.favourite;paintFav();
 await document.fonts?.ready;
 if(params.get('chapter'))selectChapter(params.get('chapter'));
 else if(chapters.length)selectChapter(saved.chapter_id||chapters[0].id,saved.page||0);
 else build();
})();
