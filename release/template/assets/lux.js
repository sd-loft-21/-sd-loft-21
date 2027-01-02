(()=>{
'use strict'
const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)]
const menu=$('menu'),ask=$('ask'),dock=$('dock'),ui=window.loftUI,cfg=$('data')._sd
const track=action=>document.dispatchEvent(new CustomEvent('loft:action',{detail:{action,page:cfg.start}}))
const photo=document.querySelector('.portrait img')
function showPhoto(a){
 const code=a.dataset.look,room=cfg.rooms[code[0].toUpperCase()]
 SDMotion.swap(photo,'/media/'+room.slug+'/'+code+'-1280.webp',photo.alt,()=>{
  $('portraitName').textContent=room.name
  $('portraitInfo').textContent='ул. '+room.addr
 })
}
const links=all('#menu [data-look]')
for(const a of links)for(const e of ['pointerenter','focus'])a.addEventListener(e,()=>{if(innerWidth>760)showPhoto(a)})
$('burger').onclick=()=>{
 menu.showModal();menu.scrollTop=0;$('burger').setAttribute('aria-expanded','true')
 if(innerWidth>760)showPhoto(links.find(a=>a.dataset.page===cfg.start)||links[ui.read().which==='T'?1:0])
 track('menu')
}
menu.addEventListener('close',()=>$('burger').setAttribute('aria-expanded','false'))
menu.addEventListener('close',()=>SDMotion.invalidate(photo))
// site.js opens the form on document click. Run afterwards so opening
// and dismissing stay coordinated even for native (non-scripted) taps.
document.addEventListener('click',e=>{
 if(!e.target.closest('#menu [data-request]')||!ask.open)return
 SDMotion.dismiss(menu)
 ask.addEventListener('close',()=>$('burger').focus({preventScroll:true}),{once:true})
})
$('compose').onclick=()=>$('connect').showModal()
const observe=new IntersectionObserver(([entry])=>{dock.inert=entry.isIntersecting||entry.boundingClientRect.top>0})
observe.observe(document.querySelector('.opening .startMain')||$('top'))
if($('watch')){
 const frames=all('[data-frame]')
 if(ui.read().which==='T'||ui.read().why==='wedding')ui.frame(1)
 for(const a of all('[data-fast]')){
  function preview(){if(!a.classList.contains('on'))ui.frame(frames.findIndex(f=>f.dataset.venue===a.dataset.fast))}
  a.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')preview()});a.addEventListener('focus',preview)
 }
}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-film]'))track('video')
 if(e.target.closest('#shareEstimate'))track('share')
})
const alt=$('alternatives')
const rub=n=>n.toLocaleString('ru-RU')+' ₽'
const fmt=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',weekday:'short',timeZone:'UTC'})
let compared=''
let seen=''
function update(){
 const s=ui.read(),guests=+s.guests,stamp=JSON.stringify(s)
 const keys=s.which==='all'?['B','T']:[s.which],fits=k=>s.visit||guests<=cfg.tariffs.capacity[k]
 alt.replaceChildren()
 const date=s.day,okDate=date&&date>=$('day').min&&date<=$('day').max
 const good=okDate&&(s.visit||Number.isInteger(guests)&&guests>=1&&guests<=50)
 const eligible=good&&keys.some(k=>fits(k)&&ui.probe(date,k,s).ok)&&!$('draft').hidden
 if(eligible&&seen!==stamp){seen=stamp;track('calculate')}
 if(!s.visit&&s.which==='B'&&guests>40&&guests<=50&&!okDate){
  const button=document.createElement('button');button.textContent='Выбрать Текстиль →'
  button.onclick=()=>{track('alternative');ui.pick('','T');$('pickRent').focus()};alt.append(button)
 }
 if(!good||s.visit||s.why!=='wedding'&&s.kind==='hour'&&(!s.hours||!s.start))return
 const suggestions=[]

 const baseRate=k=>LoftQuote.calculate({venue:k,date,mode:s.kind,start:s.start,hours:s.hours,guests,why:s.why})

 const check=(d,k)=>{
  if(!fits(k)||d>$('day').max)return
  const start=s.kind==='evening'?16:+s.start
  if(d===$('day').min&&s.why!=='wedding'&&start<=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',hour:'2-digit',hourCycle:'h23'}).format(new Date())))return
  const p=ui.probe(d,k,s)
  if(!p.ok)return
  const result=LoftQuote.calculate({venue:k,date:d,mode:s.kind,start:s.start,hours:s.hours,guests,why:s.why})
  if(result.valid)suggestions.push({d,k,cost:result.total})
 }
 const blocked=!keys.some(k=>fits(k)&&ui.probe(date,k,s).ok)
 if(s.which!=='all'&&blocked)check(date,s.which==='B'?'T':'B')
 if(blocked)for(let i=1;i<=21&&suggestions.length<3;i++){
  const d=new Date(Date.parse(date)+86400000*i).toISOString().slice(0,10)
  for(const k of keys)if(suggestions.length<3)check(d,k)
 }
 let container=alt
 if(!blocked&&eligible){
  // Offer a quieter, less expensive date with identical rental terms.
  if(s.why==='wedding'||guests<10)return
  const allowed=keys.filter(k=>fits(k)&&ui.probe(date,k,s).ok)
  if(!allowed.length)return
  const current=Math.min(...allowed.map(k=>baseRate(k).total||Infinity))
  if(!Number.isFinite(current))return
  for(let offset=1;offset<=7;offset++)for(const di of [offset,-offset]){
   const d=new Date(Date.parse(date)+di*86400000).toISOString().slice(0,10)
   if(d>=$('day').min)for(const k of allowed)check(d,k)
  }
  const cheaper=suggestions.filter(v=>v.cost&&v.cost<current)
   .sort((a,b)=>a.cost-b.cost||Math.abs(Date.parse(a.d)-Date.parse(date))-Math.abs(Date.parse(b.d)-Date.parse(date)))
   .filter((v,i,list)=>list.findIndex(x=>x.d===v.d)===i).slice(0,3)
  if(!cheaper.length)return
  suggestions.splice(0,suggestions.length,...cheaper)
  container=document.createElement('details')
  const summary=document.createElement('summary')
  summary.textContent='Другие даты · экономия до '+rub(current-cheaper[0].cost)
  container.append(summary);alt.append(container)
  container.open=compared===stamp
  container.ontoggle=()=>{if(container.isConnected)compared=container.open?stamp:''}
 }
 if(!suggestions.length)return
 const note=document.createElement('p');note.textContent=blocked?'Другие варианты для уточнения у администратора':'В пределах недели, на то же время и число гостей. Дату подтвердит администратор.'
 container.append(note)
 for(const {d,k,cost} of suggestions){
  const btn=document.createElement('button'),v=document.createElement('small')
  btn.type='button';btn.textContent=fmt.format(new Date(d))+' · '+cfg.rooms[k].name
  v.textContent=cost?rub(cost):s.why==='wedding'?'от 30 000 ₽':'Уточнить'
  btn.append(v);btn.onclick=()=>{track('alternative');ui.pick(d,k);$('estimate').scrollIntoView({block:'nearest'});$('pickRent').focus({preventScroll:true})}
  container.append(btn)
 }
}
document.addEventListener('loft:quote',update)
if(ask.open)update()

})()
if(document.getElementById('watch')){
 const narrow=matchMedia('(max-width:760px)'),watch=document.getElementById('watch');
 const place=()=>{if(narrow.matches)document.querySelector('.startRow').append(watch);else document.querySelector('.galleryBar').before(watch)};
 narrow.addEventListener('change',place);place()
}
// Some browsers cancel a transition if a dialog closes during capture or the
// tab becomes hidden. Preserve normal navigation and opt out on such frames.
for(const kind of ['pageswap','pagereveal'])addEventListener(kind,e=>{
 const transition=e.viewTransition
 if(!transition)return
 transition.ready.catch(err=>{
  if(!['AbortError','InvalidStateError'].includes(err.name))console.warn('SD Loft: transition',err.name)
 })
 if((kind==='pageswap'&&document.hidden)||matchMedia('(prefers-reduced-motion: reduce)').matches)transition.skipTransition()
})
