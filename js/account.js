(async function(){
 const box=document.getElementById('account'),{esc,toast}=Eynex,A=EmzyDB.auth;
 if(!EmzyDB.cloud){box.innerHTML='<h1>Accounts</h1><p>Sign-in switches on once the site is connected to its online database. You can read books without an account.</p><a class="button button-dark" href="index.html">Go to the library</a>';return;}
 let recovering=location.hash.includes('type=recovery'),mode='in';
 const next=()=>{const n=new URLSearchParams(location.search).get('next');return n&&/^(admin|reader)\.html(\?[\w=&%.-]*)?$/.test(n)?n:null;};
 const field=(label,attrs)=>`<label class="field">${label}<input ${attrs}></label>`;
 async function render(){
  const u=await A.user();
  if(recovering&&u){
   box.innerHTML=`<h1>New password</h1><form id="f" class="book-form">${field('New password','name="password" type="password" minlength="8" required autocomplete="new-password"')}<div class="form-actions"><button class="button button-dark">Save password</button></div></form>`;
   return submit(async d=>{await A.newPassword(d.password);recovering=false;history.replaceState(null,'','account.html');toast('Password changed.');render();});
  }
  if(u){
   if(next())return location.replace(next());
   const [mine,books]=await Promise.all([EmzyDB.shelf.mine(),EmzyDB.all()]);
   const list=mine.map(s=>({s,b:books.find(b=>b.id===s.book_id&&b.status==='published'&&!b.deletedAt)})).filter(x=>x.b);
   box.innerHTML=`<h1>Hello, ${esc(u.name)}</h1><p class="muted">${esc(u.email)} · ${esc(u.role)}</p>
   <h2>Your shelf</h2>${list.length?list.map(({s,b})=>`<p><a href="reader.html?book=${encodeURIComponent(b.id)}">${s.favourite?'♥ ':''}<b>${esc(b.title)}</b> — continue at page ${(s.page||0)+1} →</a></p>`).join(''):'<p>Books you open will appear here.</p>'}
   <h2>Profile</h2><form id="f" class="book-form">${field('Display name',`name="name" value="${esc(u.name)}" maxlength="60" required`)}<div class="form-actions"><button class="button button-dark">Save</button></div></form>
   <p><button class="button button-ghost" id="out">Sign out</button> <button class="button button-ghost danger" id="del">Delete my account</button></p>`;
   document.getElementById('out').onclick=async()=>{await A.signOut();location.reload();};
   document.getElementById('del').onclick=async()=>{if(!confirm('Delete your account and reading history for good?'))return;try{await A.deleteMe();toast('Account deleted.');render();}catch(e){toast(e.message);}};
   return submit(async d=>{await A.rename(u.id,d.name.trim());toast('Saved.');render();});
  }
  const up=mode==='up',forgot=mode==='forgot';
  box.innerHTML=`<h1>${up?'Create your account':forgot?'Reset password':'Sign in'}</h1><form id="f" class="book-form">
  ${up?field('Name','name="name" required maxlength="60" autocomplete="name"'):''}${field('Email','name="email" type="email" required autocomplete="email"')}
  ${forgot?'':field('Password',`name="password" type="password" minlength="8" required autocomplete="${up?'new-password':'current-password'}"`)}
  ${up?`<div class="notice-box">${Eynex.NOTICE.html}</div><label class="check"><input type="checkbox" required> I have read the AI notice above.</label>`:''}
  ${up?'<label class="check"><input type="checkbox" required> I accept the <a href="terms.html" target="_blank">Terms</a> and <a href="privacy.html" target="_blank">Privacy Policy</a>.</label><label class="check"><input type="checkbox" required> I am 18 or older, or my parent or guardian has given permission.</label>':''}
  <div class="form-actions"><button class="button button-dark">${up?'Create account':forgot?'Send reset link':'Sign in'}</button></div></form>
  <p>${mode==='in'?'<button class="link" data-m="up">Create an account</button> · <button class="link" data-m="forgot">Forgot password?</button>':'<button class="link" data-m="in">Back to sign in</button>'}</p>`;
  box.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{mode=b.dataset.m;render();});
  submit(async d=>{
   if(up){const r=await A.signUp(d.email,d.password,d.name.trim(),Eynex.NOTICE.version);if(!r.session){box.innerHTML='<h1>Check your email</h1><p>Tap the confirmation link we sent you, then sign in.</p>';return;}}
   else if(forgot){await A.reset(d.email);toast('If that email has an account, a link is on its way.');return;}
   else await A.signIn(d.email,d.password);
   render();
  });
 }
 function submit(fn){const f=document.getElementById('f');f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button');b.disabled=true;try{await fn(Object.fromEntries(new FormData(f)));}catch(err){toast(err.message);}b.disabled=false;};}
 render();
})();
