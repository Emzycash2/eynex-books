(async function(){
 const $=id=>document.getElementById(id),{esc,safeSrc,sheet,page,toast,reveal}=Eynex;
 /* ---- who may enter ---- */
 let user=null;
 if(EmzyDB.cloud){
  user=await EmzyDB.auth.user().catch(()=>null);
  if(user?.role!=='admin'){const g=$('gate');g.hidden=false;g.innerHTML=user?'<h2>Admins only</h2><p>This account is not an administrator.</p><a class="button button-dark" href="index.html">Back to the library</a>':'<h2>Admin sign in</h2><p>Sign in with your administrator account.</p><a class="button button-dark" href="account.html?next=admin.html">Sign in</a>';return;}
  $('admin-badge').textContent='ONLINE ADMIN';$('save-where').textContent='Your library is saved online.';
 }else document.querySelectorAll('.cloud-only').forEach(e=>e.remove());
 $('studio').hidden=false;

 let books=await EmzyDB.all(),currentBook=null;
 const panels=['overview','books','create','detail','trash','readers','reports','settings'];
 const live=()=>books.filter(b=>!b.deletedAt);
 const count=()=>$('total-books').textContent=live().length;
 async function persist(book=currentBook){try{await EmzyDB.save(book);count();}catch(e){toast('Could not save: '+e.message);throw e;}}
 function showPanel(name){panels.forEach(p=>$('panel-'+p)?.classList.toggle('active',p===name));document.querySelectorAll('.side-item[data-panel]').forEach(b=>b.classList.toggle('selected',b.dataset.panel===name));
  ({overview:renderOverview,books:renderBooks,trash:renderTrash,readers:renderReaders,reports:renderReports}[name])?.();}
 const pageCount=b=>(b.chapters||[]).reduce((n,c)=>n+(c.pages||[]).length,0);
 const cover=b=>safeSrc(b.cover)?`<img class="mini-cover" src="${safeSrc(b.cover)}" alt="">`:`<div class="mini-cover mini-cover-fallback">${esc(b.title.slice(0,1).toUpperCase())}</div>`;
 const row=(b,actions)=>`<div class="admin-book-row"><div>${cover(b)}</div><div><h3>${b.featured?'★ ':''}${esc(b.title)}</h3><p>${esc(b.author||'No creator listed')} · ${(b.chapters||[]).length} chapter(s) · ${pageCount(b)} page(s)${b.views?` · ${b.views} opens`:''}</p><span class="status-pill ${esc(b.status)}">${esc(b.status.toUpperCase())}</span></div><div class="row-actions">${actions.map(([a,label,cls])=>`<button class="tiny-btn ${cls||''}" data-action="${a}" data-id="${esc(b.id)}">${label}</button>`).join('')}</div></div>`;
 const empty=(h,t)=>`<div class="empty-state"><div class="empty-icon">＋</div><h3>${h}</h3><p>${t}</p></div>`;

 function renderBooks(){
  count();
  const q=$('admin-search').value.trim().toLowerCase(),f=$('admin-filter').value,sort=$('admin-sort').value;
  const list=live().filter(b=>(!f||b.status===f)&&(!q||[b.title,b.author,b.category].join(' ').toLowerCase().includes(q)));
  list.sort((a,b)=>sort==='title'?a.title.localeCompare(b.title):String(sort==='edited'?b.updatedAt||b.createdAt:b.createdAt).localeCompare(String(sort==='edited'?a.updatedAt||a.createdAt:a.createdAt)));
  $('admin-book-list').innerHTML=list.length?list.map(b=>row(b,[['manage','Pages'],['edit','Edit'],['preview','Preview'],['toggle',b.status==='published'?'Unpublish':'Publish'],['duplicate','Duplicate'],['delete','Trash','danger']])).join(''):empty(live().length?'No match':'No books yet',live().length?'Try another search.':'Create your first title or import a file.');
 }
 async function renderOverview(){
  const l=live(),stats=[['Books',l.length],['Published',l.filter(b=>b.status==='published').length],['Drafts',l.filter(b=>b.status!=='published').length],['Chapters',l.reduce((n,b)=>n+(b.chapters||[]).length,0)],['Pages',l.reduce((n,b)=>n+pageCount(b),0)]];
  if(EmzyDB.cloud){stats.push(['Book opens',l.reduce((n,b)=>n+(b.views||0),0)]);
   const [r,o]=await Promise.all([EmzyDB.sb.from('profiles').select('id',{count:'exact',head:true}),EmzyDB.sb.from('reports').select('id',{count:'exact',head:true}).eq('status','open')]);
   stats.push(['Accounts',r.count||0],['Open reports',o.count||0]);}
  $('stats').innerHTML=stats.map(([k,v])=>`<div class="stat-card"><strong data-to="${v}">0</strong><span>${k}</span></div>`).join('');
  $('stats').querySelectorAll('strong').forEach(el=>{const to=+el.dataset.to,t0=performance.now();const step=t=>{const k=Eynex.calm?1:Math.min(1,(t-t0)/700);el.textContent=Math.round(to*k);if(k<1)requestAnimationFrame(step);};requestAnimationFrame(step);});
  $('recent').innerHTML=l.slice().sort((a,b)=>String(b.updatedAt||b.createdAt).localeCompare(String(a.updatedAt||a.createdAt))).slice(0,3).map(b=>row(b,[['manage','Pages']])).join('')||empty('Nothing yet','Add your first book.');
 }
 function renderTrash(){const t=books.filter(b=>b.deletedAt);$('trash-list').innerHTML=t.length?t.map(b=>row(b,[['restore','Restore'],['destroy','Delete forever','danger']])).join(''):empty('Trash is empty','Deleted books wait here until you remove them for good.');}
 async function renderReaders(){
  const {data,error}=await EmzyDB.sb.from('profiles').select('id,email,display_name,role,created_at').order('created_at',{ascending:false}).limit(500);
  $('reader-list').innerHTML=error?empty('Could not load',esc(error.message)):data.map(r=>`<div class="list-row"><div><b>${esc(r.display_name||'')}</b><p>${esc(r.email)} · ${esc(r.role)} · joined ${esc(r.created_at.slice(0,10))}</p></div>${r.id===user.id?'':`<button class="tiny-btn" data-role="${r.role==='admin'?'reader':'admin'}" data-id="${esc(r.id)}">${r.role==='admin'?'Remove admin':'Make admin'}</button>`}</div>`).join('');
 }
 async function renderReports(){
  const {data,error}=await EmzyDB.sb.from('reports').select('*').order('created_at',{ascending:false}).limit(200);
  $('report-list').innerHTML=error?empty('Could not load',esc(error.message)):data.length?data.map(r=>`<div class="list-row"><div><b>${esc(r.reason)}</b> <span class="status-pill">${esc(r.status)}</span><p>${esc(r.name)} · <a href="mailto:${esc(r.email)}">${esc(r.email)}</a> · ${esc(r.created_at.slice(0,10))} ${r.book?'· '+esc(r.book):''}</p><p class="message">${esc(r.message)}</p></div>${r.status==='open'?`<button class="tiny-btn" data-resolve="${esc(r.id)}">Mark resolved</button>`:''}</div>`).join(''):empty('No reports','Messages from the contact page appear here.');
 }
 $('reader-list')?.addEventListener('click',async e=>{const b=e.target.closest('[data-role]');if(!b||!confirm(`Change this account to ${b.dataset.role}?`))return;const {error}=await EmzyDB.sb.rpc('set_role',{target:b.dataset.id,new_role:b.dataset.role});toast(error?error.message:'Role updated.');renderReaders();});
 $('report-list')?.addEventListener('click',async e=>{const b=e.target.closest('[data-resolve]');if(!b)return;const {error}=await EmzyDB.sb.from('reports').update({status:'resolved'}).eq('id',b.dataset.resolve);if(error)toast(error.message);renderReports();});

 function resetForm(){$('book-form').reset();$('book-id').value='';$('form-heading').textContent='Add a book';}
 function editBook(id){const b=books.find(x=>x.id===id);if(!b)return;resetForm();$('book-id').value=b.id;$('book-title').value=b.title;$('book-author').value=b.author||'';$('book-category').value=b.category||'';$('book-description').value=b.description||'';$('book-status').value=b.status;$('book-featured').checked=!!b.featured;$('form-heading').textContent='Edit book';showPanel('create');}
 function manageBook(id){currentBook=books.find(x=>x.id===id);if(!currentBook)return;
  currentBook.chapters=(currentBook.chapters||[]).sort((a,b)=>a.number-b.number);
  currentBook.chapters.forEach(c=>c.pages=(c.pages||[]).map(p=>typeof p==='string'?{id:EmzyDB.id('page'),type:'image',src:p}:p));
  $('detail-title').textContent=currentBook.title;$('detail-subtitle').textContent=`${currentBook.author||'Independent creator'} · ${currentBook.status}`;renderChapters();showPanel('detail');}

 /* ---- chapters and pages ---- */
 let sorters=[];
 const thumb=(p,i)=>`<div class="thumb" data-id="${esc(p.id)}" tabindex="0" role="button" aria-label="Edit page ${i+1}"><div class="thumb-sheet">${sheet(p,'Page '+(i+1))}</div><span>${i+1}</span><button data-page="dup" title="Duplicate">⧉</button><button data-page="del" title="Delete">×</button></div>`;
 function renderChapters(){
  sorters.forEach(s=>s.destroy());sorters=[];
  const chapters=currentBook.chapters;
  $('chapter-list').innerHTML=chapters.length?chapters.map(c=>`<div class="chapter-card" data-id="${esc(c.id)}"><div class="chapter-head"><div><h3><span class="drag" title="Drag to reorder">≡</span> ${esc(c.title)}</h3><p>CHAPTER ${Number(c.number)} · ${c.pages.length} PAGE(S)</p></div><div class="page-actions"><button class="tiny-btn" data-chapter-action="edit">Edit</button><button class="tiny-btn danger" data-chapter-action="delete">Delete</button></div></div><div class="chapter-pages">${c.pages.map(thumb).join('')}</div><div class="add-row"><button class="tiny-btn" data-chapter-action="write">＋ Write page</button><button class="tiny-btn" data-chapter-action="draw">＋ Draw page</button><button class="tiny-btn" data-chapter-action="images">＋ Pictures</button></div></div>`).join(''):empty('No chapters yet','Add a chapter, or import a file to create pages automatically.');
  sorters.push(new Sortable($('chapter-list'),{handle:'.drag',animation:180,draggable:'.chapter-card',onEnd:reorder}));
  $('chapter-list').querySelectorAll('.chapter-pages').forEach(el=>sorters.push(new Sortable(el,{group:'pages',animation:180,delay:180,delayOnTouchOnly:true,filter:'button',preventOnFilter:false,onEnd:reorder})));
 }
 async function reorder(){
  const pool=new Map(currentBook.chapters.flatMap(c=>c.pages.map(p=>[p.id,p])));
  const cards=[...$('chapter-list').querySelectorAll('.chapter-card')];
  currentBook.chapters=cards.map((card,i)=>{const c=currentBook.chapters.find(x=>x.id===card.dataset.id);c.number=i+1;c.pages=[...card.querySelectorAll('.thumb')].map(t=>pool.get(t.dataset.id));return c;});
  renderChapters();await persist();toast('Order saved.');
 }
 const openEditor=(c,i)=>Editor.open(c,i,()=>persist(),renderChapters);
 function openChapter(c){$('chapter-form').reset();$('chapter-id').value=c?.id||'';$('chapter-title').value=c?.title||'';$('chapter-number').value=c?.number||(currentBook.chapters.length+1);$('chapter-modal-title').textContent=c?'Edit chapter':'Add chapter';$('existing-pages').innerHTML=(c?.pages||[]).map((p,i)=>page(p).type==='image'?`<img src="${safeSrc(page(p).src)}" title="Existing page ${i+1}" alt="">`:'').join('');$('chapter-modal').hidden=false;}
 const picker=document.createElement('input');picker.type='file';picker.accept='image/*';picker.multiple=true;
 function addPictures(c){picker.value='';picker.onchange=async()=>{toast('Adding pictures…');for(const f of [...picker.files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true})))c.pages.push(Importer.imgPage(await Importer.imageFile(f)));renderChapters();await persist();toast('Pictures added.');};picker.click();}

 document.querySelectorAll('.side-item[data-panel]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.panel==='create')resetForm();showPanel(b.dataset.panel);}));
 $('new-book-btn').onclick=()=>{resetForm();showPanel('create');};$('cancel-form').onclick=()=>showPanel('books');$('back-books').onclick=()=>showPanel('books');
 $('admin-search').oninput=$('admin-filter').onchange=$('admin-sort').onchange=renderBooks;
 $('book-form').onsubmit=async e=>{e.preventDefault();const id=$('book-id').value||EmzyDB.id();const b=books.find(x=>x.id===id)||{id,chapters:[],createdAt:new Date().toISOString()};b.title=$('book-title').value.trim();b.author=$('book-author').value.trim();b.category=$('book-category').value.trim();b.description=$('book-description').value.trim();b.status=$('book-status').value;b.featured=$('book-featured').checked;const f=$('book-cover').files[0];if(f)b.cover=await Importer.imageFile(f);await persist(b);if(!books.includes(b))books.push(b);count();toast('Book saved successfully.');showPanel('books');};

 async function bookAction(e){const btn=e.target.closest('button[data-action]');if(!btn)return;const id=btn.dataset.id,action=btn.dataset.action,b=books.find(x=>x.id===id);if(!b)return;
  if(action==='manage')manageBook(id);
  if(action==='edit')editBook(id);
  if(action==='preview')window.open(`reader.html?book=${encodeURIComponent(id)}&preview=1`,'_blank');
  if(action==='toggle'){b.status=b.status==='published'?'draft':'published';await persist(b);renderBooks();toast(b.status==='published'?'Published.':'Moved to drafts.');}
  if(action==='duplicate'){const copy=structuredClone(b);copy.id=EmzyDB.id();copy.title=(b.title+' (copy)').slice(0,100);copy.status='draft';copy.featured=false;copy.views=0;copy.createdAt=new Date().toISOString();await persist(copy);books.push(copy);count();renderBooks();toast('Copy created as a draft.');}
  if(action==='delete'&&confirm('Move this book to the trash?')){b.deletedAt=new Date().toISOString();await persist(b);renderBooks();toast('Moved to trash.');}
  if(action==='restore'){b.deletedAt=null;b.status='draft';await persist(b);count();renderTrash();toast('Restored as a draft.');}
  if(action==='destroy'&&confirm(EmzyDB.cloud?'Delete forever, with its pictures? Duplicated books that share these pictures will lose them.':'Delete this book forever?')){try{await EmzyDB.remove(id);books=books.filter(x=>x.id!==id);renderTrash();toast('Deleted for good.');}catch(err){toast(err.message);}}
 }
 ['admin-book-list','trash-list','recent'].forEach(id=>$(id).addEventListener('click',bookAction));

 $('add-chapter').onclick=()=>openChapter();$('close-modal').onclick=$('cancel-chapter').onclick=()=>$('chapter-modal').hidden=true;
 $('chapter-form').onsubmit=async e=>{e.preventDefault();const id=$('chapter-id').value||EmzyDB.id('ch');const c=currentBook.chapters.find(x=>x.id===id)||{id,pages:[]};c.title=$('chapter-title').value.trim();c.number=Number($('chapter-number').value);for(const f of [...$('chapter-pages').files])c.pages.push(Importer.imgPage(await Importer.imageFile(f)));if(!currentBook.chapters.includes(c))currentBook.chapters.push(c);currentBook.chapters.sort((a,b)=>a.number-b.number);await persist();renderChapters();$('chapter-modal').hidden=true;toast('Chapter saved.');};
 async function chapterAction(e){
  const card=e.target.closest('.chapter-card');if(!card)return;const c=currentBook.chapters.find(x=>x.id===card.dataset.id);if(!c)return;
  const t=e.target.closest('.thumb');
  if(t){const i=c.pages.findIndex(p=>p.id===t.dataset.id),act=e.target.closest('button[data-page]')?.dataset.page;
   if(act==='del'){if(!confirm('Delete this page?'))return;c.pages.splice(i,1);}
   else if(act==='dup')c.pages.splice(i+1,0,{...c.pages[i],id:EmzyDB.id('page')});
   else return openEditor(c,i);
   renderChapters();await persist();return;}
  const a=e.target.closest('button[data-chapter-action]')?.dataset.chapterAction;
  if(a==='edit')openChapter(c);
  if(a==='delete'&&confirm('Delete this chapter and its pages?')){currentBook.chapters=currentBook.chapters.filter(x=>x.id!==c.id);renderChapters();await persist();toast('Chapter deleted.');}
  if(a==='write'||a==='draw'){c.pages.push(a==='write'?Importer.htmlPage(''):Importer.imgPage(''));await persist();await openEditor(c,c.pages.length-1);}
  if(a==='images')addPictures(c);
 }
 $('chapter-list').onclick=chapterAction;
 $('chapter-list').onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('.thumb'))chapterAction(e);};
 $('edit-current').onclick=()=>editBook(currentBook.id);
 $('preview-book').onclick=()=>window.open(`reader.html?book=${encodeURIComponent(currentBook.id)}&preview=1`,'_blank');

 /* ---- import a document ---- */
 let importTarget=null,busy=false;
 function openImport(target){importTarget=target;$('import-form').reset();$('import-status').textContent='';if(!EmzyDB.cloud){$('use-ai').disabled=true;$('ai-row').title='Available after you connect Supabase and add an AI key on Netlify.';}$('import-modal').hidden=false;}
 $('import-book-btn').onclick=()=>openImport(null);$('import-into').onclick=()=>openImport(currentBook);
 $('import-modal').querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if(!busy)$('import-modal').hidden=true;});
 $('import-form').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;$('import-go').disabled=true;const status=t=>$('import-status').textContent=t;
  try{
   const list=$('doc-files').files;
   const chapters=await Importer.files(list,{mode:new FormData($('import-form')).get('mode'),useAi:$('use-ai').checked,status});
   status('Saving…');
   const b=importTarget||{id:EmzyDB.id(),title:list[0].name.replace(/\.[^.]+$/,'').slice(0,100),status:'draft',chapters:[],createdAt:new Date().toISOString()};
   const base=b.chapters?.length||0;
   b.chapters=[...(b.chapters||[]),...chapters.map((c,i)=>({id:EmzyDB.id('ch'),title:c.title,number:base+i+1,pages:c.pages}))];
   const first=chapters[0].pages[0];if(!b.cover&&first.type==='image')b.cover=first.src;
   await persist(b);if(!books.includes(b))books.push(b);count();
   $('import-modal').hidden=true;manageBook(b.id);toast(`Imported ${chapters.reduce((n,c)=>n+c.pages.length,0)} pages. Check them, then publish.`);
  }catch(err){console.error(err);status('⚠ '+(err.message||'Could not import this file.'));}
  busy=false;$('import-go').disabled=false;
 };

 /* ---- settings, backup ---- */
 const s=await EmzyDB.settings.read();$('set-announce').value=s.announcement||'';if($('set-login'))$('set-login').checked=!!s.require_login;
 $('settings-form').onsubmit=async e=>{e.preventDefault();try{await EmzyDB.settings.write({announcement:$('set-announce').value.trim(),require_login:!!$('set-login')?.checked});toast('Settings saved.');}catch(err){toast(err.message);}};
 if($('migrate-btn'))$('migrate-btn').onclick=async()=>{const local=await EmzyDB.localBooks(),have=new Set(books.map(b=>b.id)),todo=local.filter(b=>!have.has(b.id));if(!todo.length)return toast('No new local books found in this browser.');if(!confirm(`Upload ${todo.length} book(s)?`))return;try{for(const b of todo){toast('Uploading '+b.title);await EmzyDB.save(b);}books=await EmzyDB.all();count();toast('Upload finished.');}catch(err){toast(err.message);}};
 $('export-btn').onclick=()=>EmzyDB.exportData();
 $('import-file').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(!confirm(EmzyDB.cloud?'Add the books in this backup to the online library? Matching books are overwritten.':'Importing replaces the current library in this browser. Continue?'))return;await EmzyDB.importData(f);books=await EmzyDB.all();count();showPanel('books');toast('Library imported.');}catch(err){alert(err.message||'Could not import this backup.');}finally{e.target.value='';}};
 showPanel('books');reveal('.admin-sidebar .side-item');
})();
