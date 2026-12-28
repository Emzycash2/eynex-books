(async function(){
 const grid=document.getElementById('book-grid'),empty=document.getElementById('empty-state'),count=document.getElementById('book-count'),search=document.getElementById('search'),category=document.getElementById('category');
 const {esc,safeSrc,reveal,tilt}=Eynex;
 tilt(document.querySelector('.hero-art'),18);
 reveal('.section-heading,.quote-band p');
 const settings=await EmzyDB.settings.read();
 if(settings.announcement){const a=document.getElementById('announce');a.textContent=settings.announcement;a.hidden=false;}
 let books=[];
 try{books=(await EmzyDB.all()).filter(b=>b.status==='published'&&!b.deletedAt);}
 catch(e){count.textContent='COULD NOT LOAD THE SHELF. CHECK YOUR CONNECTION AND REFRESH.';return;}
 if(!books.length&&EmzyDB.cloud&&settings.require_login&&!(await EmzyDB.auth.user())){
  count.textContent='MEMBERS ONLY';grid.innerHTML='<div class="empty-state"><h3>Sign in to see the shelf.</h3><a class="button button-dark" href="account.html">Sign in or join</a></div>';return;}
 books.sort((a,b)=>(!!b.featured-!!a.featured)||String(b.createdAt).localeCompare(String(a.createdAt)));
 [...new Set(books.map(b=>b.category).filter(Boolean))].sort().forEach(c=>category.add(new Option(c,c)));
 function render(){
  const q=search.value.trim().toLowerCase(),c=category.value;
  const list=books.filter(b=>(!c||b.category===c)&&(!q||[b.title,b.author,b.category,b.description].join(' ').toLowerCase().includes(q)));
  count.textContent=`${list.length} ${list.length===1?'TITLE':'TITLES'} ON THE SHELF`;
  empty.hidden=books.length>0;
  grid.innerHTML=list.map(b=>{const href=`reader.html?book=${encodeURIComponent(b.id)}`;return `<article class="book-card"><a href="${href}" aria-label="Read ${esc(b.title)}"><div class="book3d"><i class="book3d-pages"></i><div class="cover-wrap">${safeSrc(b.cover)?`<img src="${safeSrc(b.cover)}" alt="Cover of ${esc(b.title)}">`:`<div class="cover-fallback"><small>EYNEX BOOKS</small><strong>${esc(b.title)}</strong><span>AN ORIGINAL STORY</span></div>`}${b.featured?'<em class="badge">FEATURED</em>':''}</div></div></a><div class="book-info"><h3>${esc(b.title)}</h3><p>${esc(b.category||'Book')} · ${esc(b.author||'Independent creator')}</p><a class="read-link" href="${href}">OPEN BOOK&nbsp; ↗</a></div></article>`;}).join('')||(books.length?'<p class="muted">No book matches that search.</p>':'');
  grid.querySelectorAll('.book3d').forEach(el=>tilt(el,22));
  reveal('.book-card');
 }
 search.oninput=category.onchange=render;render();
})();
