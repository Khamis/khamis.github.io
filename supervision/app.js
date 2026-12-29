(function(){
'use strict';
const $=id=>document.getElementById(id);
const DATA_KEY='constrckt_supervision_v1';
const PIN_KEY='constrckt_supervision_pin';
const TYPES=['عمالة','مواد','مصاريف'];
const ITEMS=['تجهيز الموقع','الحفر والردم','عزل الأساسات','القواعد والشناجات','الأعمدة والجدران الخرسانية','الأسقف الخرسانية','المباني (الطابوق)','التمديدات الكهربائية','التمديدات الصحية','التكييف','المساح','عزل الأسطح','الأرضيات والسيراميك','الرخام والجرانيت','الواجهات','الجبس والأسقف المعلقة','الأصباغ','الأبواب','الألمنيوم والنوافذ','الحديد المشغول والدرابزين','المطابخ','الأدوات الصحية','الإنارة والمفاتيح','المصاعد','الأعمال الخارجية والحوش','التنظيف والتسليم'];
const OTHER='أخرى';
/* Office / personal items, listed at the end of the البند menu, just before «أخرى».
   They are internal: kept for the owner's own records only, left out of the fee,
   all client totals, the client statement and the WhatsApp text. */
const INTERNAL_ITEMS=['إيجار مكتب','مصاريف مكتب','مصاريف شخصية'];
const EXCLUDE_INTERNAL_ITEMS=true;
/* Compare loosely so older entries typed by hand (extra spaces, أ/إ/آ) are still recognised. */
function normItem(s){return String(s==null?'':s).replace(/[\u064B-\u0652\u0640]/g,'').replace(/[\u0623\u0625\u0622]/g,'\u0627').replace(/\s+/g,' ').trim();}
const INTERNAL_NORM=INTERNAL_ITEMS.map(normItem);
function isInternalItem(item){return INTERNAL_NORM.includes(normItem(item));}
function billableExpenses(p){return EXCLUDE_INTERNAL_ITEMS?p.expenses.filter(e=>!isInternalItem(e.item)):p.expenses;}
function internalExpenses(p){return EXCLUDE_INTERNAL_ITEMS?p.expenses.filter(e=>isInternalItem(e.item)):[];}
function isBuiltInItem(v){return ITEMS.includes(v)||INTERNAL_ITEMS.includes(v);}
function allItems(){return ITEMS.concat((db.customItems||[]).filter(x=>!INTERNAL_ITEMS.includes(x)),INTERNAL_ITEMS,[OTHER]);}
function cleanCustom(arr){
 const out=[];
 (Array.isArray(arr)?arr:[]).forEach(x=>{if(typeof x!=='string')return;const v=x.trim().slice(0,40);if(v&&v!==OTHER&&!isBuiltInItem(v)&&!out.includes(v))out.push(v);});
 return out;
}

/* ---------- numbers (stored as integer fils, 1 د.ك = 1000 فلس) ---------- */
function normDigits(s){
 return String(s==null?'':s)
  .replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660))
  .replace(/[\u06F0-\u06F9]/g,d=>String(d.charCodeAt(0)-0x06F0))
  .replace(/[\u066B]/g,'.').replace(/[\u066C,\u060C\s\u00A0]/g,'');
}
function parseAmount(s){
 const t=normDigits(s);
 if(!/^\d+(\.\d{1,3})?$/.test(t)&&!/^\.\d{1,3}$/.test(t))return null;
 const [a,b='']=t.split('.');
 const fils=Number(a||'0')*1000+Number((b+'000').slice(0,3));
 if(!Number.isSafeInteger(fils)||fils<=0||fils>1e15)return null;
 return fils;
}
function parsePercent(s){
 const t=normDigits(s).replace('%','');
 if(!/^\d+(\.\d{1,2})?$/.test(t))return null;
 const v=Math.round(Number(t)*100);
 if(v<0||v>10000)return null;
 return v;
}
function fmt(fils){
 const neg=fils<0; let f=Math.abs(Math.round(fils));
 const whole=Math.floor(f/1000), frac=f%1000;
 let s=whole.toLocaleString('en-US');
 if(frac){s+='.'+String(frac).padStart(3,'0').replace(/0+$/,'');}
 return (neg?'-':'')+s;
}
function fmtPct(bp){let s=(bp/100).toFixed(2).replace(/\.?0+$/,'');return s;}
function fmtDate(iso){if(!/^\d{4}-\d{2}-\d{2}$/.test(iso||''))return '';const [y,m,d]=iso.split('-');return d+'/'+m+'/'+y;}
function today(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

/* ---------- storage ---------- */
let db={version:1,projects:[],customItems:[]};
function cleanEntry(e,exp){
 if(!e||typeof e!=='object')return null;
 const amount=Number(e.amount);
 if(!Number.isSafeInteger(amount)||amount<=0)return null;
 const o={id:typeof e.id==='string'?e.id:uid(),date:/^\d{4}-\d{2}-\d{2}$/.test(e.date)?e.date:today(),amount,note:typeof e.note==='string'?e.note.slice(0,120):''};
 if(exp){
  let ty=e.type;
  if(!TYPES.includes(ty)){ty=e.category==='عمالة'?'عمالة':(e.category==='خامات'?'مواد':'مصاريف');if(!e.category)ty='مواد';}
  o.type=ty;
  o.item=typeof e.item==='string'&&e.item.trim()?e.item.trim().slice(0,40):OTHER;
 }
 return o;
}
function cleanProject(p){
 if(!p||typeof p!=='object')return null;
 const name=typeof p.name==='string'?p.name.trim().slice(0,80):'';
 if(!name)return null;
 let bp=Number(p.feeBp); if(!Number.isInteger(bp)||bp<0||bp>10000)bp=1500;
 const pv=Number(p.projectValue);
 const projectValue=(Number.isSafeInteger(pv)&&pv>0)?pv:null;
 return {id:typeof p.id==='string'?p.id:uid(),name,client:typeof p.client==='string'?p.client.trim().slice(0,80):'',feeBp:bp,projectValue,
  payments:(Array.isArray(p.payments)?p.payments:[]).map(e=>cleanEntry(e,false)).filter(Boolean),
  expenses:(Array.isArray(p.expenses)?p.expenses:[]).map(e=>cleanEntry(e,true)).filter(Boolean)};
}
function load(){
 try{const raw=localStorage.getItem(DATA_KEY);if(!raw)return {version:1,projects:[],customItems:[]};
  const o=JSON.parse(raw);
  db.customItems=cleanCustom(o.customItems);
  return {version:1,customItems:db.customItems,projects:(Array.isArray(o.projects)?o.projects:[]).map(cleanProject).filter(Boolean)};
 }catch(e){return {version:1,projects:[],customItems:[]};}
}
function save(){
 try{localStorage.setItem(DATA_KEY,JSON.stringify(db));return true;}
 catch(e){toast('تعذر حفظ البيانات على هذا الجهاز');return false;}
}

/* ---------- calculations ---------- */
function totals(p){
 const received=p.payments.reduce((s,e)=>s+e.amount,0);
 const expenses=billableExpenses(p).reduce((s,e)=>s+e.amount,0);
 const fee=Math.round(expenses*p.feeBp/10000);
 const balance=received-expenses-fee;
 const spent=expenses+fee;
 const value=(Number.isSafeInteger(p.projectValue)&&p.projectValue>0)?p.projectValue:null;
 const remainValue=value===null?null:value-spent;
 const clientOwe=value===null?null:value-received;
 const spentPct=value===null?null:spent/value*100;
 return {received,expenses,fee,balance,spent,value,remainValue,clientOwe,spentPct};
}
function fmtPct1(x){return (Math.round(x*10)/10).toFixed(1).replace(/\.0$/,'');}
function remainValueLabel(t){return t.remainValue<0?'المتبقي من قيمة المشروع (تجاوز القيمة)':'المتبقي من قيمة المشروع';}
function clientOweLabel(t){return t.clientOwe<0?'دفع العميل بالزيادة':'المتبقي على العميل';}
function clientOweAmount(t){return t.clientOwe<0?-t.clientOwe:t.clientOwe;}
function byDate(a,b){return a.date<b.date?-1:a.date>b.date?1:0;}

/* ---------- ui helpers ---------- */
let toastT;
function toast(msg){const t=$('toast');t.textContent=msg;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,2600);}
function showErr(id,msg){const e=$(id);e.textContent=msg||'';e.hidden=!msg;}
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));
function openDlg(id){const d=$(id);if(typeof d.showModal==='function')d.showModal();else d.setAttribute('open','');}

let confirmCb=null;
function askConfirm(title,text,yesLabel,cb){
 $('confirm-title').textContent=title;$('confirm-text').textContent=text;$('confirm-yes').textContent=yesLabel||'حذف';
 confirmCb=cb;openDlg('dlg-confirm');
}
$('confirm-no').addEventListener('click',()=>{$('dlg-confirm').close();confirmCb=null;});
$('confirm-yes').addEventListener('click',()=>{const cb=confirmCb;confirmCb=null;$('dlg-confirm').close();if(cb)cb();});

/* ---------- PIN lock ---------- */
async function sha256(text){
 const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('constrckt-supervision:'+text));
 return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
}
function getPin(){try{return localStorage.getItem(PIN_KEY);}catch(e){return null;}}
function showLock(){
 $('app').hidden=true;$('lock').hidden=false;
 $('forgot-box').hidden=true;
 const has=!!getPin();
 $('setup-form').hidden=has;$('unlock-form').hidden=!has;
 $('lock-title').textContent=has?'صفحة خاصة':'اختر رمز الدخول';
 setTimeout(()=>{const el=has?$('pin-enter'):$('pin-new');try{el.focus();}catch(e){}},50);
}
function unlock(){
 db=load();
 $('lock').hidden=true;$('app').hidden=false;
 ['pin-new','pin-confirm','pin-enter'].forEach(id=>$(id).value='');
 showList();
}
const pinOk=v=>/^\d{4,6}$/.test(v);
['pin-new','pin-confirm','pin-enter'].forEach(id=>$(id).addEventListener('input',e=>{e.target.value=normDigits(e.target.value).replace(/\D/g,'').slice(0,6);}));

$('setup-form').addEventListener('submit',async e=>{
 e.preventDefault();
 const a=normDigits($('pin-new').value), b=normDigits($('pin-confirm').value);
 if(!pinOk(a))return showErr('setup-err','الرمز يجب أن يكون من 4 إلى 6 أرقام.');
 if(a!==b)return showErr('setup-err','الرمزان غير متطابقين.');
 if(!crypto.subtle)return showErr('setup-err','المتصفح لا يدعم حماية الرمز. افتح الصفحة من رابط https.');
 try{localStorage.setItem(PIN_KEY,await sha256(a));}catch(err){return showErr('setup-err','تعذر حفظ الرمز على هذا الجهاز.');}
 showErr('setup-err','');unlock();
});
$('unlock-form').addEventListener('submit',async e=>{
 e.preventDefault();
 const a=normDigits($('pin-enter').value);
 if(!pinOk(a))return showErr('unlock-err','أدخل الرمز (من 4 إلى 6 أرقام).');
 const h=await sha256(a);
 if(h===getPin()){showErr('unlock-err','');unlock();}
 else{showErr('unlock-err','الرمز غير صحيح.');$('pin-enter').value='';$('pin-enter').focus();}
});
$('forgot-btn').addEventListener('click',()=>{$('unlock-form').hidden=true;$('forgot-box').hidden=false;$('wipe-word').value='';showErr('wipe-err','');});
$('wipe-cancel').addEventListener('click',()=>{$('forgot-box').hidden=true;$('unlock-form').hidden=false;});
$('wipe-do').addEventListener('click',()=>{
 if($('wipe-word').value.trim()!=='مسح')return showErr('wipe-err','اكتب كلمة «مسح» للتأكيد.');
 try{localStorage.removeItem(DATA_KEY);localStorage.removeItem(PIN_KEY);}catch(e){}
 db={version:1,projects:[],customItems:[]};
 $('pin-enter').value='';showErr('unlock-err','');
 showLock();
});
$('lock-now').addEventListener('click',()=>{showLock();});
window.addEventListener('pageshow',e=>{if(e.persisted)showLock();});

/* ---------- views ---------- */
let currentId=null, tab='pay';
function project(){return db.projects.find(p=>p.id===currentId)||null;}
function showList(){
 currentId=null;
 $('view-list').hidden=false;$('view-project').hidden=true;$('statement').hidden=true;
 const ul=$('plist');ul.innerHTML='';
 db.projects.forEach(p=>{
  const t=totals(p);
  const li=document.createElement('li');
  const b=document.createElement('button');b.type='button';b.className='pitem';
  b.innerHTML='<div class="pname">'+esc(p.name)+'</div>'+
   (p.client?'<div class="pclient">العميل: '+esc(p.client)+'</div>':'')+
   '<div class="pbal"'+(t.balance<0?' style="color:#ff8a8a"':'')+'>رصيد العميل: <b><bdi class="num">'+fmt(t.balance)+'</bdi></b> د.ك</div>';
  b.addEventListener('click',()=>showProject(p.id));
  li.appendChild(b);ul.appendChild(li);
 });
 $('plist-empty').hidden=db.projects.length>0;
 window.scrollTo(0,0);
}
function showProject(id){
 currentId=id;
 $('view-list').hidden=true;$('view-project').hidden=false;$('statement').hidden=true;
 renderProject();window.scrollTo(0,0);
}
function renderProject(){
 const p=project(); if(!p)return showList();
 $('p-name').textContent=p.name;
 $('p-client').textContent=p.client?'العميل: '+p.client:'بدون اسم عميل';
 $('p-fee').innerHTML='نسبة الإشراف: <bdi class="num">'+fmtPct(p.feeBp)+'</bdi>%';
 const t=totals(p);
 $('s-received').textContent=fmt(t.received);
 $('s-expenses').textContent=fmt(t.expenses);
 $('s-fee').textContent=fmt(t.fee);
 $('s-fee-label').innerHTML='أتعاب الإشراف (<bdi class="num">'+fmtPct(p.feeBp)+'</bdi>%)';
 $('s-balance').textContent=fmt(t.balance);
 const neg=t.balance<0;
 $('balance-box').classList.toggle('neg',neg);
 $('balance-label').textContent=neg?'رصيد العميل (سالب)':'رصيد العميل';
 $('neg-warn').hidden=!neg;
 renderValue(t);
 $('n-pay').textContent=p.payments.length;$('n-exp').textContent=p.expenses.length;
 $('tab-pay').setAttribute('aria-selected',tab==='pay');$('tab-exp').setAttribute('aria-selected',tab==='exp');
 const list=(tab==='pay'?p.payments:p.expenses).slice().sort(byDate).reverse();
 const ul=$('elist');ul.innerHTML='';
 list.forEach(en=>{
  const li=document.createElement('li');
  const b=document.createElement('button');b.type='button';b.className='eitem';
  const note=en.note?esc(en.note):(tab==='pay'?'دفعة':'');
  b.innerHTML='<div class="l"><div class="d"><bdi class="num">'+fmtDate(en.date)+'</bdi>'+(tab==='exp'?' <span class="cat">'+esc(en.type)+'</span>'+(isInternalItem(en.item)?' <span class="cat internal">داخلي</span>':''):'')+'</div>'+(tab==='exp'?'<div class="it">'+esc(en.item)+'</div>':'')+(note?'<div class="n">'+note+'</div>':'')+'</div>'+
   '<div class="a"><bdi class="num">'+fmt(en.amount)+'</bdi> <small>د.ك</small></div>';
  b.addEventListener('click',()=>openEntry(tab,en.id));
  li.appendChild(b);ul.appendChild(li);
 });
 $('elist-empty').hidden=list.length>0;
 $('elist-empty').textContent=tab==='pay'?'لا توجد دفعات بعد.':'لا توجد مصاريف بعد.';
 renderBreakdown(p);
}
function renderValue(t){
 const missing=t.value===null;
 $('value-missing').hidden=!missing;
 $('value-details').hidden=missing;
 if(missing)return;
 $('s-value').textContent=fmt(t.value);
 $('s-spent').textContent=fmt(t.spent);
 $('s-spent-pct').textContent=fmtPct1(t.spentPct);
 const over=t.remainValue<0;
 const w=Math.max(0,Math.min(100,t.spentPct));
 $('prog-fill').style.width=w+'%';
 $('prog-fill').classList.toggle('over',over);
 $('prog').setAttribute('aria-valuenow',String(Math.round(w)));
 $('s-remain-value').textContent=fmt(t.remainValue);
 $('remain-value-row').classList.toggle('neg',over);
 $('remain-value-label').textContent=remainValueLabel(t);
 $('s-client-owe').textContent=fmt(clientOweAmount(t));
 $('client-owe-label').textContent=clientOweLabel(t);
 $('client-owe-row').classList.toggle('excess',t.clientOwe<0);
}
function groupBy(list,key,order){
 const m=new Map();
 list.forEach(e=>m.set(e[key],(m.get(e[key])||0)+e.amount));
 const keys=order.filter(k=>m.has(k)).concat(Array.from(m.keys()).filter(k=>!order.includes(k)));
 return keys.map(k=>[k,m.get(k)]);
}
function pct(v,total){if(!total)return '0';return (Math.round(v/total*1000)/10).toFixed(1).replace(/\.0$/,'');}
function renderBreakdown(p){
 const box=$('breakdown');
 const list=billableExpenses(p);
 if(!list.length){box.hidden=true;}
 else{
 box.hidden=false;
 const total=list.reduce((s,e)=>s+e.amount,0);
 const fill=(id,groups)=>{
  $(id).innerHTML='<tbody>'+groups.map(g=>'<tr><td>'+esc(g[0])+'</td><td class="amt"><bdi class="num">'+fmt(g[1])+'</bdi> د.ك</td><td class="pct"><bdi class="num">'+pct(g[1],total)+'</bdi>%</td></tr>').join('')+
   '<tr class="total"><td>إجمالي المصاريف</td><td class="amt"><bdi class="num">'+fmt(total)+'</bdi> د.ك</td><td class="pct"><bdi class="num">100</bdi>%</td></tr></tbody>';
 };
 fill('bd-type',groupBy(list,'type',TYPES));
 fill('bd-item',groupBy(list,'item',allItems()));
 }
 renderInternal(p);
}
function renderInternal(p){
 const box=$('internal-box');
 const list=internalExpenses(p);
 if(!list.length){box.hidden=true;return;}
 box.hidden=false;
 const total=list.reduce((s,e)=>s+e.amount,0);
 const groups=groupBy(list.map(e=>({item:INTERNAL_ITEMS[INTERNAL_NORM.indexOf(normItem(e.item))]||e.item,amount:e.amount})),'item',INTERNAL_ITEMS);
 $('bd-internal').innerHTML='<tbody>'+groups.map(g=>'<tr><td>'+esc(g[0])+'</td><td class="amt"><bdi class="num">'+fmt(g[1])+'</bdi> د.ك</td></tr>').join('')+
  '<tr class="total"><td>إجمالي المصاريف الداخلية</td><td class="amt"><bdi class="num">'+fmt(total)+'</bdi> د.ك</td></tr></tbody>';
}
$('tab-pay').addEventListener('click',()=>{tab='pay';renderProject();});
$('tab-exp').addEventListener('click',()=>{tab='exp';renderProject();});
$('back-list').addEventListener('click',showList);

/* ---------- project form ---------- */
let editingProject=null;
$('add-project').addEventListener('click',()=>{
 editingProject=null;$('dlg-project-title').textContent='مشروع جديد';
 $('f-pname').value='';$('f-client').value='';$('f-value').value='';$('f-fee').value='15';showErr('project-err','');
 openDlg('dlg-project');
});
$('edit-project').addEventListener('click',()=>{
 const p=project();if(!p)return;
 editingProject=p.id;$('dlg-project-title').textContent='تعديل المشروع';
 $('f-pname').value=p.name;$('f-client').value=p.client;$('f-value').value=p.projectValue?fmt(p.projectValue):'';$('f-fee').value=fmtPct(p.feeBp);showErr('project-err','');
 openDlg('dlg-project');
 if(!p.projectValue)setTimeout(()=>{try{$('f-value').focus();}catch(e){}},60);
});
$('fill-value').addEventListener('click',()=>$('edit-project').click());
$('form-project').addEventListener('submit',e=>{
 e.preventDefault();
 const name=$('f-pname').value.trim(), client=$('f-client').value.trim(), bp=parsePercent($('f-fee').value);
 const rawValue=$('f-value').value.trim();
 if(!name)return showErr('project-err','اكتب اسم المشروع.');
 if(!rawValue)return showErr('project-err','اكتب قيمة المشروع (د.ك).');
 const pval=parseAmount(rawValue);
 if(pval===null)return showErr('project-err','اكتب قيمة مشروع صحيحة أكبر من صفر (حتى 3 أرقام عشرية).');
 if(bp===null)return showErr('project-err','اكتب نسبة صحيحة بين 0 و 100.');
 if(editingProject){const p=db.projects.find(x=>x.id===editingProject);if(p){p.name=name;p.client=client;p.feeBp=bp;p.projectValue=pval;}}
 else{const p={id:uid(),name,client,feeBp:bp,projectValue:pval,payments:[],expenses:[]};db.projects.push(p);currentId=p.id;}
 save();$('dlg-project').close();
 if(editingProject)renderProject();else{tab='pay';showProject(currentId);}
});
$('delete-project').addEventListener('click',()=>{
 const p=project();if(!p)return;
 askConfirm('حذف المشروع','سيتم حذف مشروع «'+p.name+'» وكل دفعاته ومصاريفه. لا يمكن التراجع.','حذف المشروع',()=>{
  db.projects=db.projects.filter(x=>x.id!==p.id);save();showList();toast('تم حذف المشروع');
 });
});

/* ---------- work items ---------- */
function fillItems(selected){
 if(selected&&!allItems().includes(selected)){
  db.customItems=(db.customItems||[]).concat([selected]);
 }
 const list=allItems();
 $('f-item').innerHTML=list.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
 $('f-item').value=selected&&list.includes(selected)?selected:ITEMS[0];
}
$('new-item').addEventListener('input',()=>showErr('item-err',''));
$('add-item-btn').addEventListener('click',()=>{$('new-item-box').hidden=false;showErr('item-err','');$('new-item').focus();});
$('new-item-save').addEventListener('click',()=>{
 const v=$('new-item').value.trim().replace(/\s+/g,' ').slice(0,40);
 if(!v)return showErr('item-err','اكتب اسم البند.');
 if(allItems().includes(v)){$('f-item').value=v;$('new-item-box').hidden=true;showErr('item-err','');return;}
 db.customItems=(db.customItems||[]).concat([v]);save();
 fillItems(v);$('new-item-box').hidden=true;$('new-item').value='';showErr('item-err','');
 toast('تمت إضافة البند');
});

/* ---------- entry form ---------- */
let entryKind='pay', editingEntry=null;
function openEntry(kind,id){
 entryKind=kind;editingEntry=id||null;
 const p=project();if(!p)return;
 const isExp=kind==='exp';
 $('cat-wrap').hidden=!isExp;
 const en=id?(isExp?p.expenses:p.payments).find(x=>x.id===id):null;
 $('dlg-entry-title').textContent=(en?'تعديل ':'')+(isExp?'مصروف':'دفعة من العميل');
 $('f-date').value=en?en.date:today();
 $('f-amount').value=en?fmt(en.amount):'';
 $('f-note').value=en?en.note:'';
 const ty=en&&isExp?en.type:'مواد';
 document.querySelectorAll('input[name=etype]').forEach(r=>r.checked=r.value===ty);
 if(isExp){fillItems(en?en.item:ITEMS[0]);}
 $('new-item-box').hidden=true;$('new-item').value='';showErr('item-err','');
 $('entry-delete').hidden=!en;
 showErr('entry-err','');
 openDlg('dlg-entry');
 if(!en)setTimeout(()=>$('f-amount').focus(),60);
}
$('add-payment').addEventListener('click',()=>openEntry('pay'));
$('add-expense').addEventListener('click',()=>openEntry('exp'));
$('form-entry').addEventListener('submit',e=>{
 e.preventDefault();
 const p=project();if(!p)return;
 const date=$('f-date').value;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return showErr('entry-err','اختر التاريخ.');
 const amount=parseAmount($('f-amount').value);
 if(amount===null)return showErr('entry-err','اكتب مبلغًا صحيحًا أكبر من صفر (حتى 3 أرقام عشرية).');
 const note=$('f-note').value.trim().slice(0,120);
 const isExp=entryKind==='exp';
 const arr=isExp?p.expenses:p.payments;
 const ty=(document.querySelector('input[name=etype]:checked')||{}).value||'مواد';
 const item=$('f-item').value||OTHER;
 if(editingEntry){const en=arr.find(x=>x.id===editingEntry);if(en){en.date=date;en.amount=amount;en.note=note;if(isExp){en.type=ty;en.item=item;}}}
 else{const en={id:uid(),date,amount,note};if(isExp){en.type=ty;en.item=item;}arr.push(en);}
 save();$('dlg-entry').close();tab=entryKind;renderProject();
});
$('entry-delete').addEventListener('click',()=>{
 const p=project();if(!p||!editingEntry)return;
 const isExp=entryKind==='exp';
 askConfirm(isExp?'حذف المصروف':'حذف الدفعة','سيتم حذف هذا السطر. لا يمكن التراجع.','حذف',()=>{
  if(isExp)p.expenses=p.expenses.filter(x=>x.id!==editingEntry);else p.payments=p.payments.filter(x=>x.id!==editingEntry);
  save();$('dlg-entry').close();renderProject();toast('تم الحذف');
 });
});

/* ---------- statement ---------- */
function rows(list,exp){
 if(!list.length)return '<tr><td colspan="'+(exp?6:4)+'" class="none">لا يوجد</td></tr>';
 return list.map((e,i)=>'<tr><td class="c">'+(i+1)+'</td><td class="dt"><bdi class="num">'+fmtDate(e.date)+'</bdi></td>'+
  (exp?'<td>'+esc(e.item)+'</td><td>'+esc(e.type)+'</td>':'')+'<td>'+esc(e.note||'—')+'</td><td class="amt">'+fmt(e.amount)+'</td></tr>').join('');
}
function bdTable(groups,total,label){
 return '<table class="bd2"><thead><tr><th>'+label+'</th><th class="amt">المبلغ (د.ك)</th><th class="amt pct">النسبة</th></tr></thead><tbody>'+
  groups.map(g=>'<tr><td>'+esc(g[0])+'</td><td class="amt">'+fmt(g[1])+'</td><td class="amt pct">'+pct(g[1],total)+'%</td></tr>').join('')+
  '<tr class="total"><td>إجمالي المصاريف</td><td class="amt">'+fmt(total)+'</td><td class="amt pct">100%</td></tr></tbody></table>';
}
function renderStatement(){
 const p=project();if(!p)return;
 const t=totals(p), neg=t.balance<0;
 const pays=p.payments.slice().sort(byDate), exps=billableExpenses(p).slice().sort(byDate);
 $('paper').innerHTML=
  '<div class="s-head"><div class="s-logo"><img src="/assets/img/brand/wordmark.png" alt="CONSTRCKT" width="600" height="119"></div>'+
  '<div class="s-co">كونستركت للإنشاءات العامة<br>للمباني السكنية<br>تصميم • تنفيذ • إشراف</div></div>'+
  '<h1><span>كشف حساب العميل</span></h1>'+
  '<div class="s-meta"><div><strong>المشروع:</strong> '+esc(p.name)+'</div><div><strong>العميل:</strong> '+esc(p.client||'—')+'</div>'+
  '<div><strong>تاريخ الكشف:</strong> <bdi class="num">'+fmtDate(today())+'</bdi></div><div><strong>نسبة الإشراف:</strong> <bdi class="num">'+fmtPct(p.feeBp)+'</bdi>%</div>'+
  '<div><strong>قيمة المشروع:</strong> '+(t.value===null?'غير مسجلة':'<bdi class="num">'+fmt(t.value)+'</bdi> د.ك')+'</div></div>'+
  '<h2>دفعات العميل</h2><table><thead><tr><th class="c">م</th><th>التاريخ</th><th>البيان</th><th class="amt">المبلغ (د.ك)</th></tr></thead><tbody>'+rows(pays,false)+
  '<tr class="total"><td colspan="3">إجمالي المستلم من العميل</td><td class="amt">'+fmt(t.received)+'</td></tr></tbody></table>'+
  '<h2>مصاريف المشروع</h2><table class="exp-table"><thead><tr><th class="c">م</th><th>التاريخ</th><th>البند</th><th>النوع</th><th>البيان</th><th class="amt">المبلغ (د.ك)</th></tr></thead><tbody>'+rows(exps,true)+
  '<tr class="total"><td colspan="5">إجمالي المصاريف</td><td class="amt">'+fmt(t.expenses)+'</td></tr></tbody></table>'+
  '<div class="exp-cards">'+(exps.length?exps.map((e,i)=>'<div class="ec"><div class="ec-top"><span><bdi class="num">'+(i+1)+'</bdi> · <bdi class="num">'+fmtDate(e.date)+'</bdi></span><strong><bdi class="num">'+fmt(e.amount)+'</bdi> د.ك</strong></div><div class="ec-item">'+esc(e.item)+' <span class="ec-type">'+esc(e.type)+'</span></div>'+(e.note?'<div class="ec-note">'+esc(e.note)+'</div>':'')+'</div>').join(''):'<div class="ec none">لا يوجد</div>')+'<div class="ec ec-total"><span>إجمالي المصاريف</span><strong><bdi class="num">'+fmt(t.expenses)+'</bdi> د.ك</strong></div></div>'+
  (exps.length?'<h2>المصاريف حسب النوع</h2>'+bdTable(groupBy(exps,'type',TYPES),t.expenses,'النوع')+'<h2>المصاريف حسب البند</h2>'+bdTable(groupBy(exps,'item',allItems()),t.expenses,'البند'):'')+
  '<h2>الملخص</h2><table class="s-sum"><tbody>'+
  '<tr><td>إجمالي المستلم من العميل</td><td class="amt">'+fmt(t.received)+'</td></tr>'+
  '<tr><td>إجمالي المصاريف</td><td class="amt">'+fmt(t.expenses)+'</td></tr>'+
  '<tr><td>أتعاب الإشراف (<bdi class="num">'+fmtPct(p.feeBp)+'</bdi>% من إجمالي المصاريف)</td><td class="amt">'+fmt(t.fee)+'</td></tr>'+
  '<tr class="bal'+(neg?' neg':'')+'"><td>'+(neg?'رصيد العميل (سالب)':'رصيد العميل')+'</td><td class="amt">'+fmt(t.balance)+'</td></tr>'+
  '</tbody></table>'+
  (t.value===null?'':
   '<h2>قيمة المشروع والمتبقي</h2><table class="s-sum s-val"><tbody>'+
   '<tr><td>قيمة المشروع</td><td class="amt">'+fmt(t.value)+'</td></tr>'+
   '<tr><td>المصروف حتى الآن + الأتعاب<div class="pbar"><div class="pfill'+(t.remainValue<0?' over':'')+'" style="width:'+Math.max(0,Math.min(100,t.spentPct)).toFixed(1)+'%"></div></div></td><td class="amt">'+fmt(t.spent)+'<div class="psub">'+fmtPct1(t.spentPct)+'% من قيمة المشروع</div></td></tr>'+
   '<tr'+(t.remainValue<0?' class="neg"':'')+'><td>'+remainValueLabel(t)+'</td><td class="amt">'+fmt(t.remainValue)+'</td></tr>'+
   '<tr><td>'+clientOweLabel(t)+'</td><td class="amt">'+fmt(clientOweAmount(t))+'</td></tr>'+
   '</tbody></table>')+
  (neg?'<div class="s-neg">المبلغ المطلوب من العميل: <bdi class="num">'+fmt(-t.balance)+'</bdi> د.ك</div>':'')+
  '<div class="s-foot">WhatsApp +965 9225 6516 &nbsp;•&nbsp; constrcktkw.com &nbsp;•&nbsp; khamis@constrcktkw.com</div>';
}
$('open-statement').addEventListener('click',()=>{
 renderStatement();
 $('view-project').hidden=true;$('statement').hidden=false;window.scrollTo(0,0);
});
$('back-project').addEventListener('click',()=>showProject(currentId));
$('print-btn').addEventListener('click',()=>{renderStatement();window.print();});
function waText(){
 const p=project();const t=totals(p);
 const L=['كشف حساب العميل','المشروع: '+p.name];
 if(p.client)L.push('العميل: '+p.client);
 L.push('التاريخ: '+fmtDate(today()));
 if(t.value!==null)L.push('قيمة المشروع: '+fmt(t.value)+' د.ك');
 L.push(
  'إجمالي المستلم: '+fmt(t.received)+' د.ك',
  'إجمالي المصاريف: '+fmt(t.expenses)+' د.ك',
  'أتعاب الإشراف ('+fmtPct(p.feeBp)+'%): '+fmt(t.fee)+' د.ك',
  'رصيد العميل: '+fmt(t.balance)+' د.ك');
 if(t.balance<0)L.push('المبلغ المطلوب من العميل: '+fmt(-t.balance)+' د.ك');
 if(t.value!==null){
  L.push('المصروف حتى الآن + الأتعاب: '+fmt(t.spent)+' د.ك ('+fmtPct1(t.spentPct)+'% من قيمة المشروع)',
   remainValueLabel(t)+': '+fmt(t.remainValue)+' د.ك',
   clientOweLabel(t)+': '+fmt(clientOweAmount(t))+' د.ك');
 }
 L.push('CONSTRCKT | constrcktkw.com');
 return L.join('\n');
}
$('wa-btn').addEventListener('click',()=>{window.open('https://wa.me/?text='+encodeURIComponent(waText()),'_blank','noopener');});

/* ---------- backup ---------- */
$('export-btn').addEventListener('click',async()=>{
 showErr('backup-msg','');
 const data=JSON.stringify({app:'constrckt-supervision',version:1,exportedAt:new Date().toISOString(),projects:db.projects,customItems:db.customItems||[]},null,1);
 const name='constrckt-supervision-backup-'+today()+'.json';
 const file=new File([data],name,{type:'application/json'});
 if(navigator.canShare&&navigator.canShare({files:[file]})){
  try{await navigator.share({files:[file],title:name});toast('تم تجهيز النسخة الاحتياطية');return;}
  catch(e){if(e&&e.name==='AbortError')return;}
 }
 const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),4000);
 toast('تم تنزيل النسخة الاحتياطية');
});
$('import-btn').addEventListener('click',()=>{$('import-file').value='';$('import-file').click();});
$('import-file').addEventListener('change',async()=>{
 const f=$('import-file').files[0];if(!f)return;
 showErr('backup-msg','');
 let o;
 try{o=JSON.parse(await f.text());}catch(e){$('backup-msg').className='err';return showErr('backup-msg','الملف غير صالح. اختر ملف النسخة الاحتياطية (JSON).');}
 if(!o||o.app!=='constrckt-supervision'||!Array.isArray(o.projects)){$('backup-msg').className='err';return showErr('backup-msg','هذا الملف ليس نسخة احتياطية لهذه الصفحة.');}
 const projects=o.projects.map(cleanProject).filter(Boolean);
 askConfirm('استيراد نسخة احتياطية','سيتم استبدال كل البيانات الحالية على هذا الجهاز ببيانات الملف ('+projects.length+' مشروع). صدّر نسخة من البيانات الحالية أولًا إذا كنت تحتاجها.','استيراد',()=>{
  const custom=cleanCustom(o.customItems);
  projects.forEach(pr=>pr.expenses.forEach(e=>{if(e.item!==OTHER&&!isBuiltInItem(e.item)&&!custom.includes(e.item))custom.push(e.item);}));
  db={version:1,projects,customItems:custom};save();showList();toast('تم استيراد النسخة الاحتياطية');
 });
});

/* ---------- start ---------- */
showLock();
})();
