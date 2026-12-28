/* EYNEX BOOKS data layer.
   Local mode: IndexedDB, same database and keys as before, so existing books stay.
   Cloud mode: Supabase, when js/config.js is filled in. */
(function(){
 const DB_NAME='emzy-library-db', STORE='records', VERSION=1;           // names kept on purpose
 function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,VERSION);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE,{keyPath:'key'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
 async function get(key){const db=await openDB();return new Promise((res,rej)=>{const r=db.transaction(STORE).objectStore(STORE).get(key);r.onsuccess=()=>res(r.result?.value);r.onerror=()=>rej(r.error);});}
 async function set(key,value){const db=await openDB();return new Promise((res,rej)=>{const t=db.transaction(STORE,'readwrite');t.objectStore(STORE).put({key,value});t.oncomplete=()=>res(true);t.onerror=t.onabort=()=>rej(t.error);});}
 const localBooks=async()=>(await get('books'))||[];

 const cfg=window.EYNEX_CONFIG||{};
 /* forgive common paste mistakes: spaces, missing https://, extra /rest/v1 on the end */
 let url=String(cfg.supabaseUrl||'').trim(),key=String(cfg.supabaseKey||'').trim();
 if(url){try{url=new URL(/^https?:\/\//i.test(url)?url:'https://'+url).origin;}catch(e){console.error('Check supabaseUrl in js/config.js');url='';}}
 const cloud=!!(url&&key&&window.supabase);
 const sb=cloud?window.supabase.createClient(url,key):null;
 const must=r=>{if(r.error)throw new Error(r.error.message);return r.data;};

 const id=(p='book')=>p+'_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8);
 function fileData(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(file);});}

 const toRow=b=>({id:b.id,title:b.title,author:b.author||'',category:b.category||'',description:b.description||'',status:b.status,featured:!!b.featured,cover:b.cover||null,chapters:b.chapters||[],created_at:b.createdAt||new Date().toISOString(),updated_at:new Date().toISOString(),deleted_at:b.deletedAt||null});
 const fromRow=r=>({id:r.id,title:r.title,author:r.author,category:r.category,description:r.description,status:r.status,featured:r.featured,cover:r.cover,chapters:r.chapters||[],views:r.views,createdAt:r.created_at,updatedAt:r.updated_at,deletedAt:r.deleted_at});

 /* Cloud: pictures go to Storage and the book keeps only their links. */
 const uploaded=new Map();
 async function upload(dataUrl,bookId){
  if(uploaded.has(dataUrl))return uploaded.get(dataUrl);
  const blob=await (await fetch(dataUrl)).blob();
  const path=`${bookId}/${id('img')}.${(blob.type.split('/')[1]||'png').replace('jpeg','jpg')}`;
  must(await sb.storage.from('books').upload(path,blob,{contentType:blob.type,cacheControl:'31536000'}));
  const url=sb.storage.from('books').getPublicUrl(path).data.publicUrl;
  uploaded.set(dataUrl,url);return url;
 }
 const DATA=/data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=]+/g;
 async function hoist(value,bookId){
  if(typeof value==='string'){
   const found=value.match(DATA);if(!found)return value;
   let out=value;for(const d of new Set(found))out=out.split(d).join(await upload(d,bookId));return out;
  }
  if(value&&typeof value==='object'){ // only swap in a link if nobody edited the field while it uploaded
   for(const k of Object.keys(value)){const old=value[k],next=await hoist(old,bookId);if(next!==old&&value[k]===old)value[k]=next;}
  }
  return value;
 }

 async function all(){
  if(!cloud)return localBooks();
  return must(await sb.from('books').select('*').order('created_at')).map(fromRow);
 }
 async function one(bookId){
  if(!cloud)return (await localBooks()).find(b=>b.id===bookId);
  const r=must(await sb.from('books').select('*').eq('id',bookId).maybeSingle());return r?fromRow(r):undefined;
 }
 /* Saves one book. Saves are queued so fast autosaves cannot overwrite each other. */
 let queue=Promise.resolve();
 const enqueue=fn=>{const run=queue.then(fn,fn);queue=run.catch(()=>{});return run;};
 function save(book){return enqueue(async()=>{
  book.updatedAt=new Date().toISOString();
  if(cloud){await hoist(book,book.id);must(await sb.from('books').upsert(toRow(book)));return book;}
  const books=await localBooks(),i=books.findIndex(b=>b.id===book.id);
  if(i<0)books.push(book);else books[i]=book;
  await set('books',books);return book;
 });}
 function remove(bookId){return enqueue(async()=>{
  if(!cloud){await set('books',(await localBooks()).filter(b=>b.id!==bookId));return;}
  const files=must(await sb.storage.from('books').list(bookId,{limit:1000}));
  must(await sb.from('books').delete().eq('id',bookId));
  if(files.length)await sb.storage.from('books').remove(files.map(f=>`${bookId}/${f.name}`));
 });}
 async function saveBooks(books){
  if(!cloud)return set('books',books);
  for(const b of books)await save(b);return true;
 }
 async function exportData(){const books=await all();const blob=new Blob([JSON.stringify({app:'EMZY LIBRARY',version:2,exportedAt:new Date().toISOString(),books},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='eynex-books-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);}
 async function importData(file){const data=JSON.parse(await file.text());if(!['EMZY LIBRARY','EYNEX BOOKS'].includes(data.app)||!Array.isArray(data.books))throw new Error('This is not an Eynex Books / EMZY LIBRARY backup.');
  const safe=data.books.filter(b=>b&&/^[\w-]+$/.test(b.id)&&typeof b.title==='string');
  safe.forEach(b=>{b.status=b.status==='published'?'published':'draft';});
  await saveBooks(safe);return safe.length;}

 /* ---------- accounts, settings, reading shelf ---------- */
 const auth={
  async user(){if(!cloud)return null;const {data}=await sb.auth.getSession();const u=data.session?.user;if(!u)return null;
   const p=must(await sb.from('profiles').select('display_name,role').eq('id',u.id).maybeSingle());
   return {id:u.id,email:u.email,notice:u.user_metadata?.notice||'',name:p?.display_name||u.email.split('@')[0],role:p?.role||'reader',token:data.session.access_token};},
  async ackNotice(version){must(await sb.auth.updateUser({data:{notice:version,notice_read_at:new Date().toISOString()}}));},
  async signUp(email,password,name,notice){return must(await sb.auth.signUp({email,password,options:{data:{display_name:name,accepted_terms:new Date().toISOString(),notice,notice_read_at:new Date().toISOString()},emailRedirectTo:new URL('account.html',location.href).href}}));},
  async signIn(email,password){return must(await sb.auth.signInWithPassword({email,password}));},
  async signOut(){must(await sb.auth.signOut());},
  async reset(email){must(await sb.auth.resetPasswordForEmail(email,{redirectTo:new URL('account.html',location.href).href}));},
  async newPassword(password){must(await sb.auth.updateUser({password}));},
  async rename(uid,name){must(await sb.from('profiles').update({display_name:name}).eq('id',uid));},
  async deleteMe(){must(await sb.rpc('delete_my_account'));await sb.auth.signOut();}
 };
 const settings={
  async read(){const d={require_login:false,announcement:''};
   try{return Object.assign(d,cloud?must(await sb.from('settings').select('require_login,announcement').eq('id',1).maybeSingle()):await get('settings'));}catch(e){return d;}},
  async write(v){if(cloud)must(await sb.from('settings').upsert({id:1,...v}));else await set('settings',v);}
 };
 const local=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k));localStorage.setItem(k,JSON.stringify(v));}catch(e){return null;}};
 const shelf={
  async read(bookId){const u=await auth.user();
   if(u){const r=must(await sb.from('shelf').select('chapter_id,page,favourite').eq('book_id',bookId).maybeSingle());if(r)return r;}
   return local('eynex-shelf-'+bookId)||{};},
  async write(bookId,patch){const next={...(local('eynex-shelf-'+bookId)||{}),...patch};local('eynex-shelf-'+bookId,next);
   const u=await auth.user();if(u)must(await sb.from('shelf').upsert({user_id:u.id,book_id:bookId,...patch,updated_at:new Date().toISOString()}));},
  async mine(){if(!cloud||!(await auth.user()))return [];return must(await sb.from('shelf').select('*').order('updated_at',{ascending:false}));}
 };
 window.EmzyDB={get,set,all,one,save,remove,saveBooks,localBooks,id,fileData,exportData,importData,cloud,sb,must,auth,settings,shelf};
})();
