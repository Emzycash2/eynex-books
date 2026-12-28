(function(){
 const form=document.getElementById('report-form'),params=new URLSearchParams(location.search);
 if(params.get('book'))form.book.value=params.get('book');
 form.onsubmit=async e=>{
  e.preventDefault();const d=Object.fromEntries(new FormData(form));
  try{
   if(EmzyDB.cloud){EmzyDB.must(await EmzyDB.sb.from('reports').insert(d));form.reset();Eynex.toast('Sent. We will reply by email.');}
   else location.href=`mailto:eynexventures@gmail.com?subject=${encodeURIComponent(d.reason)}&body=${encodeURIComponent(`${d.message}\n\nBook/page: ${d.book}\nFrom: ${d.name} <${d.email}>`)}`;
  }catch(err){Eynex.toast('Could not send. Please email us instead.');}
 };
})();
