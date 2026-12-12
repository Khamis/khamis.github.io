(function(){
  var b=document.querySelector('.burger'),n=document.getElementById('nav');
  if(b&&n){b.addEventListener('click',function(){var o=n.classList.toggle('open');b.setAttribute('aria-expanded',o)});
    n.addEventListener('click',function(e){if(e.target.tagName==='A'){n.classList.remove('open');b.setAttribute('aria-expanded','false')}});}
  /* project filters */
  var fb=document.querySelectorAll('.fbtn');
  fb.forEach(function(x){x.addEventListener('click',function(){
    fb.forEach(function(y){y.classList.remove('on')});x.classList.add('on');var f=x.dataset.f;
    document.querySelectorAll('#pgrid .pcard').forEach(function(c){c.hidden=!(f==='all'||c.dataset.cats.split(' ').indexOf(f)>-1)});
  })});
  /* lightbox */
  var g=document.querySelector('.gallery');
  if(g){
    var links=[].slice.call(g.querySelectorAll('a')),i=0,lb=document.createElement('div');
    lb.className='lb';lb.setAttribute('role','dialog');lb.setAttribute('aria-modal','true');
    lb.innerHTML='<button class="x" aria-label="Close">&times;</button><button class="pv" aria-label="Previous">&#8249;</button><img alt=""><button class="nx" aria-label="Next">&#8250;</button><span class="cnt"></span>';
    document.body.appendChild(lb);
    var im=lb.querySelector('img'),cnt=lb.querySelector('.cnt');
    var rtl=document.documentElement.dir==='rtl';
    function show(k){i=(k+links.length)%links.length;im.src=links[i].href;im.alt=links[i].querySelector('img').alt;cnt.textContent=(i+1)+' / '+links.length}
    function open(k){show(k);lb.classList.add('on');document.body.style.overflow='hidden'}
    function close(){lb.classList.remove('on');document.body.style.overflow=''}
    links.forEach(function(a,k){a.addEventListener('click',function(e){e.preventDefault();open(k)})});
    lb.querySelector('.x').onclick=close;
    lb.querySelector('.pv').onclick=function(){show(i+(rtl?1:-1))};
    lb.querySelector('.nx').onclick=function(){show(i+(rtl?-1:1))};
    lb.addEventListener('click',function(e){if(e.target===lb)close()});
    document.addEventListener('keydown',function(e){if(!lb.classList.contains('on'))return;
      if(e.key==='Escape')close();if(e.key==='ArrowRight')show(i+(rtl?-1:1));if(e.key==='ArrowLeft')show(i+(rtl?1:-1))});
  }
  /* contact form -> WhatsApp */
  var f=document.getElementById('cform');
  if(f){f.addEventListener('submit',function(e){
    e.preventDefault();var d=new FormData(f),ar=f.dataset.lang==='ar';
    var name=(d.get('name')||'').trim(),msg=(d.get('msg')||'').trim();
    if(!name||!msg){(name?f.msg:f.name).focus();return}
    var t=(ar?'السلام عليكم، أنا ':'Hello, I am ')+name+'\n'+(ar?'نوع الطلب: ':'Request: ')+d.get('type')+'\n'+msg;
    var p=(d.get('phone')||'').trim();if(p)t+='\n'+(ar?'جوالي: ':'My number: ')+p;
    window.open('https://wa.me/'+f.dataset.wa+'?text='+encodeURIComponent(t),'_blank','noopener');
  })}
})();
