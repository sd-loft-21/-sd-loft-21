// SD LOFT. Ориентир по открытым ставкам. Без обращения к календарю и без резервирования.
(function () {
  "use strict";

  const { rates, capacity, weddingFrom, specialDates, specialEvenings, guestFees, minHours, prepayment, deposit } = typeof module !== 'undefined' && module.exports
    ? require('../content/tariffs.json')
    : ((el)=>el._sd=JSON.parse(el.textContent))(document.getElementById('data')).tariffs;

  const firstStart = 10, lastEnd = 28, lastStart = lastEnd - minHours;
  const limits = Object.freeze({ minHours, firstStart, lastStart, lastEnd });

  function localToday() {
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Moscow", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(new Date());
  }

  // Значение даты — день начала смены в Чебоксарах. UTC здесь нужен
  // только для календарной арифметики, без сдвига от часового пояса гостя.
  function calendarDate(iso) {
    if (typeof iso !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(iso)) return null;
    const date = new Date(iso + "T00:00:00Z");
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
    return date;
  }

  function integer(value) {
    if (typeof value === "string" && /^\d+$/.test(value)) value = Number(value);
    return Number.isSafeInteger(value) ? value : NaN;
  }

  const readable = iso => iso.split("-").reverse().join(".");
  const clock = hour => String(hour % 24).padStart(2, "0") + ":00";
  // Пересечения, неполное обновление одной таблицы и ошибочные ставки
  // переводят соответствующую дату на ручной расчёт, без подстановки будней.
  function specialInfo(iso) {
    const covers = row => Array.isArray(row) && row[0] <= iso && iso <= row[1];
    const days = Array.isArray(specialDates) ? specialDates.filter(covers) : [];
    const packages = Array.isArray(specialEvenings) ? specialEvenings.filter(covers) : [];
    const special = days.length > 0 || packages.length > 0;
    if (days.length !== 1 || packages.length !== 1) return { special, price: null };
    const price = packages[0][2];
    const valid = days[0].length === 2 && packages[0].length === 3 &&
      [days[0], packages[0]].every(([from, to]) => calendarDate(from) && calendarDate(to)) &&
      Number.isSafeInteger(price) && price > 0;
    return { special, price: valid ? price : null };
  }

  // Календарю требуется только базовая стоимость пакета. Занятость здесь не проверяется.
  function specialRate(iso, occasion) {
    if (occasion === "wedding") return null;
    return calendarDate(iso) ? specialInfo(iso).price : null;
  }

  function unpriced(valid, reason, special, period = "", notes = []) {
    return { valid, reason, special, base: null, extra: null, total: null, rate: null, period, notes,
      payment: null, eveningOffer: null };
  }

  function guestExtra(guests) {
    if (guests <= 20) return 0;
    if (guests <= 25) return guestFees.upTo25;
    return guestFees.upTo30 + Math.max(0, guests - 30) * guestFees.perExtra;
  }

  function ratesFor(day) {
    const weekday = day.getUTCDay();
    return weekday === 6 ? rates.saturday : weekday === 5 || weekday === 0 ? rates.friSun : rates.weekday;
  }

  // Сохранён метод прежнего клиента. Сумма любой запрошенной услуги неизвестна.
  // Нельзя складывать null с рублями или показывать услуги как бесплатные.
  function serviceCost(date, selected) {
    if (!calendarDate(date) || specialInfo(date).special || !Array.isArray(selected)) return null;
    return selected.length ? null : 0;
  }

  // Свадьбу рассчитывает администратор. Ставка «от» не подменяет итог,
  // не участвует в расчёте доплаты за гостей, экономии или предоплаты.
  function wedding(input) {
    const { venue, date, guests, today = localToday() } = input;
    const invalid = reason => unpriced(false, reason, false);
    if (!["B", "T", "all"].includes(venue)) return invalid("Выберите лофт.");
    if (date != null && date !== "" && (!calendarDate(date) || !calendarDate(today) || date < today))
      return invalid("Проверьте дату свадьбы.");
    const group = guests == null || guests === "" ? 0 : integer(guests);
    if (!(group > 0) && guests != null && guests !== "") return invalid("Проверьте число гостей.");
    const limit = venue === 'all' ? Math.max(capacity.B, capacity.T) : capacity[venue];
    const reason = group > limit ? "Для такой компании обсудите выбор площадки с администратором."
      : "Администратор уточнит стоимость с учётом даты, формата и числа гостей.";
    const value = unpriced(true, reason, false, date ? readable(date) : "");
    value.weddingFrom = group <= limit && Number.isSafeInteger(weddingFrom) && weddingFrom > 0 ? weddingFrom : null;
    return value;
  }

  function calculate(input) {
    if (input?.why === "wedding" || input?.occasion === "wedding") return wedding(input);
    const { venue, date, mode, today = localToday() } = input || {};
    const day = calendarDate(date);
    const { special, price } = day ? specialInfo(date) : { special: false, price: null };
    const invalid = reason => unpriced(false, reason, special);
    if (venue !== "B" && venue !== "T") return invalid("Выберите лофт.");
    if (mode !== "hour" && mode !== "evening") return invalid("Выберите почасовую аренду или вечер.");
    if (!day) return invalid("Укажите дату аренды.");
    if (!calendarDate(today)) return invalid("Не удалось определить текущую дату.");
    if (date < today) return invalid("Выберите сегодняшнюю или будущую дату.");

    const start = mode === "hour" ? integer(input.start) : 16;
    const hours = mode === "hour" ? integer(input.hours) : 12;
    if (!(start >= firstStart && start <= lastStart)) {
      return invalid("Выберите начало с " + clock(firstStart) + " до " + clock(lastStart) + " следующего дня. Аренда от " + minHours + " часов.");
    }
    if (!(hours >= minHours)) return invalid("Аренда от " + minHours + " часов подряд. Укажите целое число часов.");
    const end = start + hours;
    if (end > lastEnd) return invalid("Завершить аренду нужно до 04:00 следующего дня включительно.");
    const guests = integer(input.guests);
    if (!(guests >= 1)) return invalid("Укажите число гостей целым положительным числом.");

    const next = new Date(day.getTime() + 86400000);
    if (end >= 24 && next.getUTCFullYear() > 9999) return invalid("Проверьте год аренды.");
    const tomorrow = next.toISOString().slice(0, 10);
    const from = start >= 24 ? tomorrow : date;
    const to = end >= 24 ? tomorrow : date;
    const period = readable(from) + ", " + clock(start)
      + (to === from ? "–" : " – " + readable(to) + ", ") + clock(end);
    const notes = [];
    if (start >= 24) notes.push("Начало в полночь следующего дня. Выбрана смена за " + readable(date) + ".");
    if (guests > 30) notes.push("Подтвердите вместимость и расстановку с администратором до предоплаты.");

    if (guests > capacity[venue]) {
      return unpriced(true, "Вместимость лофта — до " + capacity[venue] + " гостей.", special, period, notes);
    }
    // Для ручной оценки заявку можно сформировать без числовой цены.
    if (special && price === null) {
      return unpriced(true, "На эту дату действует особый тариф. Стоимость аренды уточнит администратор.", special, period, notes);
    }
    if (guests < 10) {
      return unpriced(true, "Для такой компании стоимость нужно уточнить у администратора.", special, period, notes);
    }

    const row = ratesFor(day);
    // Согласовано: праздничный час = пакет / 6,5 с округлением до ближайших 100 рублей.
    const eveningRate = special ? price : row[venue];
    const hourlyRate = special ? Math.round(price / 650) * 100 : row.hour;
    const rate = mode === "hour" ? hourlyRate : eveningRate;
    if (!Number.isSafeInteger(rate) || rate <= 0) {
      return unpriced(true, "Стоимость аренды уточнит администратор.", special, period, notes);
    }
    const base = mode === "hour" ? rate * hours : rate;
    const extra = guestExtra(guests);
    const total = base + extra;
    if (![total, prepayment, deposit].every(n => Number.isSafeInteger(n) && n > 0) ||
        prepayment > total || !Number.isSafeInteger(total - prepayment + deposit)) {
      return unpriced(true, "Условия оплаты уточнит администратор.", special, period, notes);
    }
    const balance = total - prepayment;
    // atArrival — справочная сумма двух разных платежей. Срок выплаты остатка согласуют отдельно.
    const payment = { prepayment, balance, deposit, atArrival: balance + deposit };
    notes.push(special
      ? (mode === "hour" ? "Ориентир по особому почасовому тарифу. " : "Ориентир по особому тарифу с 16:00 до 04:00. ") + "Дату и сумму проверит администратор."
      : "Ориентир по базовому тарифу. В праздники цена может отличаться. Дату и сумму проверит администратор.");
    notes.push("Возвратный залог, дополнительные услуги и скидки в стоимость аренды не входят.");
    // Сегодня после начала пакета нельзя предлагать гостю уже прошедшее время.
    const canStart = date > today || (typeof input.now === "string" &&
      /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input.now) && input.now < "16:00");
    let eveningOffer = null;
    if (mode === "hour" && start >= 16 && end <= 28 && canStart && base > eveningRate) {
      eveningOffer = { total: eveningRate + extra, saving: base - eveningRate };
      notes.push("Для этого интервала пакет с 16:00 до 04:00 может быть выгоднее.");
    }
    return { valid: true, reason: "", special, base, extra, total, rate, period, notes, payment, eveningOffer };
  }

  const api = Object.freeze({ calculate, limits, serviceCost, specialRate });
  if (typeof window !== "undefined") window.LoftQuote = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();

;
/* Смена в Чебоксарах с 10:00 до 04:00 следующего дня. Интервалы полуоткрытые. */
window.LoftSchedule=function(settings){
 'use strict';
 const {rooms,tariffs}=settings, $=id=>document.getElementById(id);
 const cal=$('rentCalendar'),toggle=$('calendarToggle'),dates=$('calendarDays'),status=$('dayStatus');
 const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'});
 const dayNow=()=>clock.format(new Date());
 const timeNow=()=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).format(new Date());
 const pad=n=>String(n).padStart(2,'0');
 const dateText=(iso,options={day:'numeric',month:'long'})=>new Date(iso+'T12:00:00Z').toLocaleDateString('ru-RU',{...options,timeZone:'UTC'});
 const validDate=d=>typeof d==='string'&&/^[1-9]\d{3}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const badge={past:'Прошло',clear:'По запросу',booked:'Занято',partial:'Часть дня',check:'Закрыто до сверки',unknown:'Уточнить у администратора',limited:'Один из залов'};
 let data=settings.schedule,shown='',selected='',venue='all',today=dayNow(),lastDraw='',visit=false,form={},nowTime='',revision=0;
 let rateDate='',revisionTime=0,fresh=false,busy=false,failed=false,lastFetch=0;
 const fallback='https://script.google.com/macros/s/AKfycbzcjj6n8GQu1A-wesgBQo8sun9awCExKdY8upWxDjhCUr0NkNGVpU1Wpv67rUC0mNiu/exec',publicGet=location.origin+'/api/calendar',live=Boolean(publicGet);
 const web=live||!settings.offline&&/^https?:$/.test(location.protocol);
 const trigger=()=>document.querySelector('[data-pick="'+(visit?'visitDay':'day')+'"]');
 const keys=()=>venue==='all'?['B','T']:[venue];
 function season(){
  const d=dayNow(),already=timeNow()>='16:00',signature=d+already;
  if(signature===rateDate)return;
  rateDate=signature;
  const book=document.querySelector('.specialBook');
  if(!book)return;
  const dl=book.querySelector('dl'),jump=document.querySelector('.specialJump');
  const first=new Date(d+'T00:00:00Z');if(already)first.setUTCDate(first.getUTCDate()+1);
  const a=first.toISOString().slice(0,10);
  dl.replaceChildren();
  for(const [from,to,amount] of tariffs.specialEvenings){
   if(to<a)continue;
   const start=a>from?a:from;
   let name=dateText(to)+' '+to.slice(0,4);
   if(start!==to)name=(start.slice(0,7)===to.slice(0,7)?Number(start.slice(8)):dateText(start)+(start.slice(0,4)!==to.slice(0,4)?' '+start.slice(0,4):''))+'–'+name;
   const row=document.createElement('div'),day=document.createElement('dt'),sum=document.createElement('dd');
   row.dataset.from=start;row.dataset.to=to;day.textContent=name;sum.textContent=amount.toLocaleString('ru-RU')+' ₽';
   row.append(day,sum);dl.append(row);
  }
  book.hidden=!dl.childElementCount;if(jump)jump.hidden=book.hidden;
  if(book.hidden)book.open=false;
 }
 function monthAfter(iso,n){
  const first=new Date(iso.slice(0,7)+'-01T12:00:00Z');
  first.setUTCMonth(first.getUTCMonth()+n);return first.toISOString().slice(0,7);
 }
 const lastMonth=()=>monthAfter(today,11);
 const covered=day=>data.covered.includes(day.slice(0,7));
 function verify(o,archive=false){
  if(!o||Object.keys(o).sort().join('/')!=='asOf/check/covered/generatedAt/months/partial'||!validDate(o.asOf)||o.asOf>dayNow()||!archive&&o.asOf!==dayNow()||!o.months||typeof o.months!=='object'||Array.isArray(o.months))return false;
  const stamp=Date.parse(o.generatedAt);
  if(typeof o.generatedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(o.generatedAt)||!Number.isFinite(stamp)||clock.format(new Date(stamp))!==o.asOf||stamp> Date.now()+60000||!archive&&Date.now()-stamp>300000||stamp<revisionTime)return false;
  if(!Array.isArray(o.covered)||!o.covered.every(m=>Object.hasOwn(o.months,m))||Object.keys(o.months).length>14||!Object.hasOwn(o.months,o.asOf.slice(0,7)))return false;
  for(const [m,row] of Object.entries(o.months)){
   if(!validDate(m+'-01')||!row||Object.keys(row).sort().join()!=='B,T')return false;
   for(const v of Object.values(row))if(!Array.isArray(v)||v.length>31||!v.every((n,i)=>Number.isInteger(n)&&validDate(m+'-'+pad(n))&&m+'-'+pad(n)>=o.asOf&&(!i||v[i-1]<n)))return false;
  }
  const seen=new Set();
  for(const type of ['partial','check']){
   if(!Array.isArray(o[type])||o[type].length>800)return false;
   for(const item of o[type]){
    if(!Array.isArray(item)||item.length!==(type==='check'?2:3))return false;
    const [day,k,time]=item,tag=day+k;
    if(!validDate(day)||day<o.asOf||!['B','T'].includes(k)||seen.has(tag))return false;
    seen.add(tag);
    const m=o.months[day.slice(0,7)];
    if(!m||m[k].includes(+day.slice(-2))!==(type==='partial'))return false;
    if(type==='partial'&&(!/^(?:[01]\d|2[0-3]):[0-5]\d–(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)||time.slice(0,5)<'06:00'||time.slice(0,5)>=time.slice(-5)))return false;
   }
  }
  return true;
 }
 // GET читает ограничения по часам с учётом уборки. Ограничения выше доступности.
 let mainCoverage=null;
 const extra=new Map(),storage='sdloft:v17:occupied:v1';
 function mergeDay(map,id,hours){
  const prev=map.get(id);
  if(prev===null)return;
  if(hours===null){map.set(id,null);return}
  const merged=Array.from(new Set([...(prev||[]),...hours])).sort((a,b)=>a-b);
  map.set(id,merged.length===24?null:merged);
 }
 const hourList=v=>Array.isArray(v)&&v.length>0&&v.length<=24&&v.every(h=>Number.isInteger(h)&&h>=0&&h<24)&&new Set(v).size===v.length;
 const inWindow=(day,from)=>day>=from&&day.slice(0,7)<=monthAfter(from,11);
 function combine(rows){
  const start=dayNow();
  for(const [id,h] of rows){
   const day=id.slice(1);
   if(/^[BT]/.test(id)&&validDate(day)&&inWindow(day,start)&&(h===null||hourList(h)))mergeDay(extra,id,h);
  }
  for(const id of extra.keys())if(!inWindow(id.slice(1),start))extra.delete(id);
 }
 function readOccupied(){
  try{
   const stored=localStorage.getItem(storage);
   if(stored&&stored.length<110000){
    const pairs=JSON.parse(stored);
    if(Array.isArray(pairs)&&pairs.length<=740&&pairs.every(r=>Array.isArray(r)&&r.length===2&&typeof r[0]==='string'))combine(pairs);
   }
  }catch(_){}
 }
 if(live){
  readOccupied();
  // Новая бронь из другой вкладки сразу отменяет устаревший расчёт.
  window.addEventListener('storage',e=>{
   if(e.key!==storage||!e.newValue)return;
   const before=JSON.stringify([...extra]);
   readOccupied();
   if(before!==JSON.stringify([...extra])){fresh=false;failed=true;revision++;notify()}
  });
 }
 function validatePublic(o){
  const require=v=>{if(!v)throw Error('schedule')};
  const day=dayNow(),group=v=>v&&typeof v==='object'&&!Array.isArray(v);
  require(group(o)&&o.ok===true&&o.cleaningBufferHours===2&&typeof o.updatedAt==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(o.updatedAt));
  const when=Date.parse(o.updatedAt),age=Date.now()-when;
  require(Number.isFinite(when)&&age>=-60000&&age<=300000&&when>=revisionTime&&clock.format(new Date(when))===day);
  for(const g of [o.blocked,o.bookedHours])require(group(g)&&Object.keys(g).sort().join()==='bogdanka,tekstil');
  const coverage=o.mainCoverage??[];
  if(coverage!==undefined)require(Array.isArray(coverage)&&coverage.length<=26&&
    coverage.every(m=>typeof m==='string'&&validDate(m+'-01'))&&new Set(coverage).size===coverage.length);
  const found=new Map();
  for(const [name,k] of [['bogdanka','B'],['tekstil','T']]){
   const full=o.blocked[name],parts=o.bookedHours[name];
   require(Array.isArray(full)&&group(parts)&&full.length+Object.keys(parts).length<=10000);
   for(const d of full){
    require(validDate(d));
    if(inWindow(d,day))mergeDay(found,k+d,null);
   }
   for(const [d,hours] of Object.entries(parts)){
    require(validDate(d)&&hourList(hours));
    if(inWindow(d,day))mergeDay(found,k+d,hours);
   }
  }
  // Никакая неполная выгрузка не может открыть ранее закрытый день.
  require(found.size>0);
  // При одновременных обновлениях межвкладочное событие может ещё не прийти.
  readOccupied();
  combine(found);
  let missing=0;
  const check=(id,h)=>{
   const got=found.get(id);
   if(got!==null&&(!got||h===null||!h.every(x=>got.includes(x))))missing++;
  };
  for(const [id,h] of extra)check(id,h);
  for(const [m,v] of Object.entries(data.months))for(const k of ['B','T'])for(const n of v[k]){
   const d=m+'-'+pad(n);
   if(inWindow(d,day))check(k+d,baseHours(d,k));
  }
  for(const [d,k] of data.check)if(inWindow(d,day))check(k+d,null);
  try{localStorage.setItem(storage,JSON.stringify([...extra]));}catch(_){}
  if(missing)throw Error('review');
  mainCoverage=coverage??null;
  revisionTime=when;
 }
 function baseHours(d,k){
  const slot=range(d,k);
  if(!slot)return null;
  const [a,b]=slot.split('–').map(t=>+t.slice(0,2)*60+ +t.slice(3));
  const start=Math.floor(a/60)-2,end=Math.ceil(b/60)+2;
  return Array.from({length:end-start},(_,i)=>start+i);
 }
 function busyHours(d,k){
  const preset=baseHours(d,k),remote=extra.get(k+d);
  const a=Array.from(new Set([...(preset||[]),...(remote||[])])).sort((a,b)=>a-b);
  return a;
 }
 function nextNight(d,k){
  const next=new Date(Date.parse(d)+86400000).toISOString().slice(0,10);
  return (extra.get(k+next)||[]).filter(h=>h<4);
 }
 function liveStatus(d,k){
  if(data.check.some(([date,key])=>d===date&&k===key))return extra.get(k+d)===null?'booked':'check';
  const base=data.months[d.slice(0,7)]?.[k]?.includes(+d.slice(-2));
  if(extra.get(k+d)===null||base&&!range(d,k))return 'booked';
  if(busyHours(d,k).length||nextNight(d,k).length)return 'partial';
  return fresh&&!failed&&mainCoverage?.includes(d.slice(0,7))?'clear':'unknown';
 }
 function liveFits(d,k,start,hours){
  // После полуночи учитываем также часы следующей календарной даты.
  const a=Number(start),b=a+Number(hours),now=busyHours(d,k);
  // Legacy выдаёт часы по модулю 24. 00–04 относятся также к ночному хвосту смены.
  if(now.some(h=>(h>=a&&h<b)||(h<4&&h+24>=a&&h+24<b)))return false;
  if(b>24&&nextNight(d,k).some(h=>24+h>=a&&24+h<b))return false;
  return true;
 }
 function describeLive(d,k){
  const hs=[...new Set([...busyHours(d,k).map(h=>h<4?24+h:h),...nextNight(d,k).map(h=>24+h)])].sort((a,b)=>a-b),ranges=[];
  for(const v of hs){
   if(ranges.length&&v===ranges.at(-1)[1])ranges.at(-1)[1]++;
   else ranges.push([v,v+1]);
  }
  const span=ranges.map(([a,b])=>pad(a%24)+':00–'+pad(b===24?24:b%24)+':00'+(b>24?' следующего дня':'')).join(', ');
  return 'с уборкой занято '+span;
 }
 function syncLive(force){
  if(fresh&&(Date.now()-revisionTime>300000||clock.format(new Date(revisionTime))!==dayNow())){
   fresh=false;failed=true;revision++;notify();
  }
  if(busy||Date.now()-lastFetch<(force?4000:55000)&&Date.now()>=lastFetch)return;
  busy=true;lastFetch=Date.now();
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),14500);
  Promise.resolve().then(async()=>{const options={method:'GET',mode:'cors',credentials:'omit',cache:'no-store',redirect:'follow',referrerPolicy:'no-referrer',signal:controller.signal};try{const r=await fetch(publicGet,{...options,redirect:'error',signal:AbortSignal.timeout(6200)});if(r.ok&&r.headers.get('content-type')?.includes('application/json'))return r}catch{}return fetch(fallback,options)})
   .then(async r=>{
    const loc=new URL(r.url);
    if(!r.ok||!(r.url===publicGet||r.url===fallback||(loc.origin==='https://script.googleusercontent.com'&&loc.pathname==='/macros/echo'))||r.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw Error('feed');
    const raw=await r.text();if(raw.length>1048576)throw Error('feed');
    validatePublic(JSON.parse(raw));fresh=true;failed=false;
   }).catch(()=>{failed=true;fresh=false})
   .finally(()=>{clearTimeout(timer);busy=false;revision++;notify()});
 }
 function sync(force=false){
  season();
  if(live)return syncLive(force);
  if(!web)return;
  if(fresh&&(Date.now()-revisionTime>300000||data.asOf!==dayNow())){
   fresh=false;failed=true;revision++;notify();
  }
  if(busy||Date.now()-lastFetch<(force?4000:55000)&&Date.now()>=lastFetch)return;
  busy=true;lastFetch=Date.now();
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
  const endpoint=settings.feedOrigin?settings.feedOrigin+'/availability.json':settings.base+'availability.json';
  fetch(endpoint,{signal:controller.signal,cache:'no-store',credentials:'omit',mode:settings.feedOrigin?'cors':'same-origin',redirect:'error',referrerPolicy:'no-referrer'})
   .then(async r=>{
    if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw Error();
    const text=await r.text();if(text.length>90000)throw Error();
    const obj=JSON.parse(text);
    if(!verify(obj)){
     // Просроченный файл может только ДОБАВИТЬ запреты, никогда снять их.
     if(verify(obj,true)){
      for(const [m,row] of Object.entries(obj.months)){
       if(m<dayNow().slice(0,7)||m>monthAfter(dayNow(),11))continue;
       const next=data.months[m]??={B:[],T:[]};
       for(const k of ['B','T']){
        const all=row[k].map(n=>m+'-'+pad(n)).concat(obj.check.filter(([d,v])=>v===k&&d.startsWith(m)).map(x=>x[0]));
        for(const day of all){
         if(day<dayNow()||day<data.asOf||data.check.some(([date,key])=>date===day&&key===k))continue;
         const hr=range(day,k);
         if(hr&&obj.partial.some(([d,v,t])=>d===day&&v===k&&t===hr))continue;
         if(hr){data.partial=data.partial.filter(([d,v])=>d!==day||v!==k);revision++}
         if(!next[k].includes(+day.slice(-2))){data.check.push([day,k]);revision++}
        }
       }
      }
      revisionTime=Date.parse(obj.generatedAt);
     }
     throw Error();
    }
    // Неполные месяцы не снимают имеющиеся блокировки, даже если источник потерял строки.
    for(const [m,row] of Object.entries(data.months)){
     if(m<obj.asOf.slice(0,7)||obj.covered.includes(m)||m>monthAfter(obj.asOf,11))continue;
     const next=obj.months[m]??={B:[],T:[]};
     for(const k of ['B','T']){
      const days=row[k].map(n=>m+'-'+pad(n)).concat(data.check.filter(([d,v])=>v===k&&d.startsWith(m)).map(x=>x[0]));
      for(const d of days)if(d>=obj.asOf&&!next[k].includes(+d.slice(-2))&&!obj.check.some(([date,key])=>date===d&&key===k))obj.check.push([d,k]);
     }
    }
    data=obj;revisionTime=Date.parse(obj.generatedAt);revision++;fresh=true;failed=false;
   }).catch(()=>{if(!failed)revision++;failed=true;fresh=false})
   .finally(()=>{clearTimeout(timer);busy=false;notify()});
 }
 function notify(){document.dispatchEvent(new Event('loft:dates'))}
 function range(day,k){
  return data.partial.find(([d,v])=>d===day&&k===v)?.[2];
 }
 function mark(day,k){
  if(day<today)return 'past';
  if(live)return liveStatus(day,k);
  const m=data.months[day.slice(0,7)];
  if(day<data.asOf||!m)return 'unknown';
  if(data.check.some(([d,v])=>d===day&&k===v))return 'check';
  if(range(day,k))return 'partial';
  if(m[k].includes(+day.slice(-2)))return 'booked';
  return covered(day)&&((fresh&&!failed)||(!web&&dayNow()===data.asOf))?'clear':'unknown';
 }
 function timeFits(day,k,start,hours){
  if(live)return liveFits(day,k,start,hours);
  const slot=range(day,k);
  if(!slot)return true;
  const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
  const [a,b]=slot.split('–').map(minutes);
  return (Number(start)+Number(hours))*60<=a-120||Number(start)*60>=b+120;
 }
 function free(day,k,s=form,anyHour=false){
  const state=mark(day,k);
  if(['past','booked','check'].includes(state))return false;
  if(visit)return true;
  if(Number(s.guests)>tariffs.capacity[k]&&Number(s.guests)<=Math.max(...Object.values(tariffs.capacity))&&!anyHour)return false;
  if(s.which==='all'&&Number(s.guests)>tariffs.capacity[k]&&Number(s.guests)<=Math.max(...Object.values(tariffs.capacity)))return false;
  if(s.why==='wedding')return state!=='partial';
  if(s.kind==='evening')return (day!==today||nowTime<'16:00')&&timeFits(day,k,16,12);
  if(anyHour){
   const {firstStart,lastStart,minHours}=window.LoftQuote.limits;
   for(let h=firstStart;h<=lastStart;h++)if((day!==today||pad(h)+':00'>nowTime)&&timeFits(day,k,h,minHours))return true;
   return false;
  }
  return !s.start||!s.hours||timeFits(day,k,s.start,s.hours);
 }
 function describe(day,k){
  let key=mark(day,k);
  if(key==='partial'){
   if(live)return describeLive(day,k);
   const [a,b]=range(day,k).split('–');
   const shift=(t,h)=>pad(+t.slice(0,2)+h)+t.slice(2);
   const end=+b.slice(0,2)+2>24||(+b.slice(0,2)+2===24&&b.slice(3)!=='00')?shift(b,-22)+' следующего дня':shift(b,2);
   return 'мероприятие '+a+'–'+b+', с уборкой занято '+shift(a,-2)+'–'+end;
  }
  if(key==='clear')return 'можно запросить';
  return badge[key].toLowerCase();
 }
 function stamp(){
  if(live&&failed)return 'Нужна сверка с администратором. Известные ограничения сохранены.';
  if(web&&fresh&&!failed&&mainCoverage?.includes(shown||today.slice(0,7)))return 'Данные журнала на '+new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit'}).format(new Date(revisionTime))+' мск. Дату подтвердит администратор.';
  if(web)return busy&&!failed?'Проверяем расписание.':'Расписание за этот месяц нужно уточнить у администратора.';
  return 'Данные на '+data.asOf.split('-').reverse().join('.')+'. Точное время подтвердит администратор.';
 }
 function preferred(){
  const m=selected.slice(0,7);
  return m&&m>=today.slice(0,7)&&m<=lastMonth()?m:today.slice(0,7);
 }
 function draw(){
  if(cal.hidden)return;
  if(!shown||shown<today.slice(0,7)||shown>lastMonth())shown=preferred();
  const signature=[today,selected,shown,venue,visit,form.kind,form.why,form.guests,revision,nowTime.slice(0,2)].join('/');
  if(lastDraw===signature)return;
  lastDraw=signature;
  const first=new Date(shown+'-01T12:00:00Z'),label=dateText(shown+'-01',{month:'long'});
  $('monthLabel').textContent=label[0].toUpperCase()+label.slice(1)+' '+shown.slice(0,4);
  $('prevMonth').disabled=shown===today.slice(0,7);
  $('nextMonth').disabled=shown===lastMonth();
  const end=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  const focused=dates.contains(document.activeElement)?document.activeElement.dataset.date:null;
  dates.replaceChildren();
  const states=new Set();
  const start=shown===today.slice(0,7)?+today.slice(-2):1;
  for(let n=start;n<=end;n++){
   const iso=shown+'-'+pad(n),options=keys().filter(k=>free(iso,k,form,true));
   const disabled=!options.length;
   let key=disabled?'booked':options.length<keys().length?'limited':options.some(k=>mark(iso,k)==='partial')?'partial':mark(iso,options[0]);
   if(disabled&&keys().some(k=>mark(iso,k)==='check'))key='check';
   if(disabled&&iso===today&&form.kind==='evening'&&nowTime>='16:00'&&!visit&&form.why!=='wedding')key='past';
   states.add(key);
   const btn=document.createElement('button');
   btn.type='button';btn.dataset.date=iso;btn.dataset.state=key;
   btn.disabled=disabled;btn.textContent=String(n);
   if(n===start)btn.style.gridColumnStart=String((first.getUTCDay()+n+5)%7+1);
   if(iso===today)btn.setAttribute('aria-current','date');
   btn.setAttribute('aria-pressed',String(iso===selected&&!disabled));
   btn.title=dateText(iso)+'. '+keys().map(k=>rooms[k].name+' — '+describe(iso,k)).join('. ')+(disabled?'. Выберите другую дату.':'');
   btn.setAttribute('aria-label',btn.title);dates.append(btn);
  }
  if(focused)dates.querySelector('[data-date="'+focused+'"]:enabled')?.focus({preventScroll:true});
  const legend=$('calendarLegend');legend.replaceChildren();
  for(const key of ['booked','past','partial','limited','check','clear','unknown']){
   if(!states.has(key))continue;
   const el=document.createElement('span');el.dataset.state=key;
   el.textContent=badge[key];legend.append(el);
  }
  $('calendarAsOf').textContent=stamp();
  if(!dates.querySelector('button:enabled')&&!$('nextMonth').disabled){
   const next=monthAfter(shown,1);
   const more=document.createElement('button');more.type='button';more.className='monthJump';
   more.textContent='Доступных дат нет. Посмотреть '+dateText(next+'-01',{month:'long'})+' →';
   more.onclick=()=>{$('nextMonth').click();$('monthLabel').tabIndex=-1;$('monthLabel').focus({preventScroll:true})};
   $('calendarAsOf').append(more);
  }
 }
 function expand(active){
  cal.hidden=!active;toggle.setAttribute('aria-expanded',String(active));trigger().setAttribute('aria-expanded',String(active));
 }
 function close(){expand(false)}
 function open(){
  sync(true);shown=preferred();expand(true);lastDraw='';draw();
  cal.scrollIntoView({block:'nearest',behavior:'auto'});
 }
 function update(isVisit,s,now){
  if(visit!==isVisit){close();visit=isVisit}
  today=now;venue=s.which;form=s;nowTime=timeNow();
  const valid=validDate(s.day)&&s.day>=today&&s.day.slice(0,7)<=lastMonth();
  const next=valid?s.day:'';
  if(next!==selected){selected=next;shown=preferred()}
  draw();status.hidden=!valid;status.textContent='';
  const active=valid?keys().filter(k=>free(s.day,k,s)):keys();
  const hard=valid&&!keys().some(k=>free(s.day,k,s,true));
  const partial=valid&&keys().some(k=>mark(s.day,k)==='partial');
  const field=visit?'visitDay':'day';
  $(field).max=lastMonth()+'-'+pad(new Date(Date.UTC(+lastMonth().slice(0,4),+lastMonth().slice(5),0)).getUTCDate());
  for(const o of $('start').options)o.disabled=!o.value||!!(valid&&partial&&!visit&&!keys().some(k=>free(s.day,k,{...s,kind:'hour',start:o.value,hours:tariffs.minHours})));
  for(const o of $('hours').options)o.disabled=!o.value||!!(valid&&partial&&!visit&&!keys().some(k=>free(s.day,k,{...s,kind:'hour',hours:o.value})));
  const blocked=valid&&(!active.length||hard);
  trigger().setAttribute('aria-invalid',String(blocked||!!s.day&&!valid));
  if(valid){
   status.dataset.state=blocked?'booked':partial?'partial':'clear';
   let hint=keys().map(k=>rooms[k].name+' — '+describe(s.day,k)).join('. ');
   if(active.length===1&&keys().length===2&&!blocked)hint='Запрос только для лофта «'+rooms[active[0]].name+'». '+hint;
   status.textContent=dateText(s.day)+' · '+hint+'.';
   if(hard)status.append(' Выберите другую дату или другой лофт.');
   else if(blocked)status.append(' Выберите другое время.');
   else if(web&&failed)status.append(' Нет свежих данных.');
   else if(live&&fresh&&!partial)status.append(' '+stamp());
   const rate=window.LoftQuote.specialRate(s.day,s.why);
   if(!visit&&!blocked&&rate&&s.day>today&&(!s.guests||s.kind==='hour'&&Number(s.guests)>=10&&Number(s.guests)<=20)&&active.some(k=>free(s.day,k,{...s,kind:'evening'}))){
    const line=document.createElement('span');
    line.textContent='Вечер с 16:00 до 04:00 для компании до 20 гостей — '+rate.toLocaleString('ru-RU')+' ₽.';status.append(line);
   }
  }
  return {active,blocked,hard,partial,exceeds:!!s.day&&s.day.slice(0,7)>lastMonth(),evening:k=>free(s.day,k,{...s,kind:'evening'})};
 }
 toggle.onclick=()=>cal.hidden?open():close();
 document.querySelectorAll('[data-pick]').forEach(btn=>btn.onclick=e=>{e.preventDefault();if(cal.hidden)open();else close()});
 for(const [id,delta] of [['prevMonth',-1],['nextMonth',1]]){
  $(id).onclick=()=>{shown=monthAfter(shown,delta);draw();if($(id).disabled)$(delta===1?'prevMonth':'nextMonth').focus({preventScroll:true})};
 }
 dates.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-date]');
  if(!btn||btn.disabled||btn.dataset.date<dayNow())return;
  close();
  const field=$(visit?'visitDay':'day');field.value=btn.dataset.date;
  field.dispatchEvent(new Event('input',{bubbles:true}));
  trigger().focus({preventScroll:true});field.closest('label').scrollIntoView({block:'nearest',behavior:'auto'});
 });
 season();
 return {open,close,update,sync,season,probe(day,k,s){return {ok:free(day,k,s),mark:mark(day,k),fresh:fresh&&!failed&&Date.now()-revisionTime<=300000&&!!mainCoverage?.includes(day.slice(0,7))}}};
};

;
(() => {
'use strict';
const one=(q,el=document)=>el.querySelector(q), all=(q,el=document)=>[...el.querySelectorAll(q)];
const cfg=one('#data')._sd,{offline,rooms,labels,contacts,pages}=cfg;
const $=id=>document.getElementById(id);
const occupancy=window.LoftSchedule(cfg);
const mobile=matchMedia('(max-width:760px)');
let requestedSection=null;
let current=cfg.start,activeEvent='unset',userChoice=false,manualVenue=false;
const menu=$('menu'),ask=$('ask'),viewer=$('viewer');
const navRoom=()=>({bogdanka:'B',tekstil:'T',svadba:'T'})[current];
const navEvent=()=>current==='svadba'?'wedding':activeEvent;
const route=()=>offline&&location.hash.startsWith('#/')?location.hash.slice(2).split('?')[0]:cfg.start;
const photoUrl=(c)=>offline? cfg.photos[c]:cfg.base+'media/'+rooms[c[0]].slug+'/'+c.toLowerCase()+'-1280.webp';
function image(img,code){
 img.src=photoUrl(code);img.alt=labels[code][1];
}
function paint(){
 if(offline)all('[data-view]:not([hidden]) img[data-id]').forEach(img=>image(img,mobile.matches&&img.dataset.narrow||img.dataset.id));
}
function changePage(reset){
 current=Object.hasOwn(pages,route())?route():cfg.start;
 all('[data-view]').forEach(el=>el.hidden=el.dataset.view!==current);
 all('nav a[data-page]').forEach(el=>el.dataset.page===current?el.setAttribute('aria-current','page'):el.removeAttribute('aria-current'));
 document.title=pages[current].title;document.body.dataset.section=current;
 if(reset){[menu,viewer,ask].forEach(d=>{if(d.open)d.close()});$('main').focus({preventScroll:true});scrollTo({top:0,behavior:'instant'})}

 if(current==='formats'||current==='home')chooseEvent(activeEvent,false);
 paint();all('.card').forEach(el=>setPhoto(el,0));
 if(current==='home'){
  try{
   if(!offline&&sessionStorage.getItem('sd-view-return')==='rooms'){requestedSection='rooms';sessionStorage.removeItem('sd-view-return')}
  }catch{}
  if(requestedSection==='rooms'){
   requestedSection=null;
   const node=$('rooms');
   node.focus({preventScroll:true});node.scrollIntoView({block:'start',behavior:'instant'})
  }
 }
}
function remember(){
 const box=readState();box.timeChosen=timeChosen;box.visitDay=$('visitDay').value;box.event=activeEvent;box.picked=userChoice;box.manual=manualVenue;
 try{sessionStorage.setItem('sdloft-request-v2',JSON.stringify(box))}catch(e){}
}
function chooseEvent(name,pick=true){
 if(!['birthday','party','wedding'].includes(name))name='birthday';
 if(pick)activeEvent=name;
 all('[data-story]').forEach(x=>x.hidden=x.dataset.story!==name);
 all('[data-choose]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.choose===name)));
 if(pick){localChoice='';localReason='';$('why').value=activeEvent;userChoice=true;manualVenue=false;remember()}
}
function group(k,home=false){
 let list=rooms[k].main.slice();
 if(current==='svadba'&&k==='T')list=['T02','T01','T07','T08','T03','T05'];
 const first=home?k==='B'&&mobile.matches?'B05':rooms[k].first:null;
 return first?[first,...list.filter(id=>id!==first && !(first==='B10'&&id==='B05'))]:list;
}
function setPhoto(card,i){
 const list=group(card.dataset.room,true),n=(i+list.length)%list.length;
 card.dataset.n=n;
 const btn=one('.heroPhoto',card);
 const img=one('img',btn), c=list[n];
 const count=()=>{btn.dataset.shown=n;one('.photoNav span',card).textContent=String(n+1).padStart(2,'0')+' / '+String(list.length).padStart(2,'0')};
 if(!offline&&n===0&&!btn.dataset.changed){SDMotion.invalidate(img);img.alt=labels[c][1];count();return}
 SDMotion.swap(img,photoUrl(c),labels[c][1],()=>{btn.dataset.changed='true';count()},()=>{card.dataset.n=btn.dataset.shown||0})
}
let shots=[],pos=0;
function zoom(code,arr){
 shots=arr.includes(code)?arr:[code,...arr];pos=shots.indexOf(code);turn(0);viewer.showModal();
}
function turn(n){
 pos=(pos+n+shots.length)%shots.length;const code=shots[pos];
 const shown=pos;SDMotion.swap($('shot'),photoUrl(code),labels[code][1],()=>{viewer.dataset.shown=shown;$('source').textContent=rooms[code[0]].name+'  /  '+(pos+1)+' из '+shots.length;
 $('caption').textContent=labels[code][0];
 },()=>{pos=Number(viewer.dataset.shown||0);$('caption').textContent='Фото не загрузилось. Выберите другой кадр.'})
}
viewer.addEventListener('close',()=>{
 const img=$('shot');SDMotion.invalidate(img);img.removeAttribute('src');img.alt='';
 $('caption').textContent='';$('source').textContent='';viewer.querySelectorAll('.afterimage').forEach(el=>el.remove());
});
function swipe(el,move){
 let x=0,y=0;
 el.addEventListener('touchstart',e=>{x=e.touches[0].clientX;y=e.touches[0].clientY},{passive:true});
 el.addEventListener('touchend',e=>{const t=e.changedTouches[0];if(Math.abs(t.clientX-x)>48&&Math.abs(t.clientY-y)<45)move(t.clientX<x?1:-1)},{passive:true});
}
swipe($('shot'),turn);
all('.card').forEach(card=>swipe(one('.heroPhoto',card),dir=>setPhoto(card,Number(card.dataset.n||0)+dir)));
mobile.addEventListener('change',()=>{paint();all('.card').forEach(c=>setPhoto(c,0))});
const rub=n=>new Intl.NumberFormat('ru-RU').format(n)+' ₽';
const dayNow=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const localClock=()=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).format(new Date());
const useful=cfg.tariffs.options;
const optionList=Object.keys(useful);
for(const [key,[desc]] of Object.entries(useful)){
 const label=document.createElement('label'),input=document.createElement('input'),labelText=document.createElement('span');
 input.type='checkbox';input.value=key;labelText.textContent=desc;label.append(input,labelText);$('options').append(label)
}
let comparedHours=false;
let manualSelection='all',manualOccasion='unset';
let visit=false,seatingRequested=false,localChoice='',localReason='',timeChosen=false;
const ids=['which','why','day','guests','kind','start','hours','weddingStyle'];
function readState(){
 const form=Object.fromEntries(ids.map(k=>[k,$(k).value]));form.add=all('#options input:checked').map(i=>i.value);return form;
}
const calendarLabel=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
function dateLabel(field){
 const control=$(field);
 const date=control.valueAsDate;
 const label=date?calendarLabel.format(date).replace(/\s*г\.$/,''):'Выбрать дату';
 const button=document.querySelector('[data-pick="'+field+'"]');
 button.textContent=label;button.setAttribute('aria-label',(field==='day'?'Дата праздника':'Дата визита')+'. '+label);
 if(control.validity.badInput)delete control.parentNode.dataset.local;
 else control.parentNode.dataset.local=label;
}
const quote=window.LoftQuote;
const {firstStart,lastStart,minHours,lastEnd}=quote.limits;
function pickTime(select,value){
 const prompt=select.querySelector('option[value=""]');
 if(prompt)prompt.remove();
 select.value=String(value);
 if(select.selectedIndex<0){
  const missing=new Option('Выберите','',false,true);
  missing.disabled=true;select.add(missing,0);select.value='';
 }
}
function opts(){
 $('kind').querySelector('[value="hour"]').textContent='Почасовая аренда от '+minHours+' часов';
 for(let h=firstStart;h<=lastStart;h++)$('start').add(new Option(String(h%24).padStart(2,'0')+':00'+(h>23?' (+1)':''),String(h)));
 $('start').value='17';durations(minHours);
}
function durations(previous){
 const maximum=lastEnd-Number($('start').value||firstStart);
 const hours=$('hours');hours.replaceChildren();hours.disabled=!$('start').value;
 for(let i=minHours;i<=maximum;i++)hours.add(new Option(i+' ч',String(i)));
 pickTime(hours,previous);
}
function restore(input){
 for(const k of ids){
  const el=$(k),v=String(input[k]??'');
  if(k==='start'){pickTime(el,v);continue}
  if(k==='hours'){durations(v);continue}
  if(el.tagName==='SELECT'){
   el.selectedIndex=0;
   if(Array.from(el.options).some(o=>o.value===v))el.value=v;
  }else if(k==='day')el.value=/^\d{4}-\d{2}-\d{2}$/.test(v)?v:'';
  else if(k==='guests')el.value=/^\d{1,3}$/.test(v)?v:'';
 }
 all('#options input').forEach(i=>i.checked=Array.isArray(input.add)&&input.add.includes(i.value));
}
function getSaved(){
 try{const x=JSON.parse(sessionStorage.getItem('sdloft-request-v2')||'{}');
 if(!x||!x.which)return;restore(x);timeChosen=!!x.timeChosen;if(['birthday','wedding','party','unset','other','team'].includes(x.event))activeEvent=x.event;if(/^\d{4}-\d{2}-\d{2}$/.test(x.visitDay))$('visitDay').value=x.visitDay;userChoice=!!x.picked;manualVenue=!!x.manual}catch(e){}
}
function openAsk(source,stored=false){
 const intent=source.intent||'';
 comparedHours=false;
 visit=intent==='visit';seatingRequested=intent==='seating';
 if(!stored){
  let k=source.request||navRoom()||'all';
  if(k==='all'&&!manualVenue&&navEvent()==='wedding')k='T';
  if(k!=='all'||!manualVenue)$('which').value=k;
  if(current==='svadba'||source.occasion==='wedding')$('why').value='wedding';
  else if(source.occasion)$('why').value=source.occasion;
  else $('why').value=navEvent();
  if(localChoice===current&&!source.request)$('which').value=manualSelection;
  if(source.request&&localChoice===current)manualSelection=source.request;
  if(localReason===current&&!source.occasion&&current!=='svadba')$('why').value=manualOccasion;
  if(['evening','hour'].includes(intent)){$('kind').value=intent;timeChosen=true}
  // Явная свадебная кнопка заменяет прежний повод в форме и сохранённом расчёте.
  if(source.occasion==='wedding'||seatingRequested)chooseEvent('wedding');
 }
 occupancy.close();occupancy.sync(true);
 $('day').min=dayNow();showFields();ask.showModal();ask.scrollTop=0;one('.askBody').scrollTop=0;
 if(intent==='calendar'){occupancy.open();$('calendarToggle').focus({preventScroll:true})}
}
function showFields(){
 const wedding=$('why').value==='wedding';
 ask.dataset.occasion=$('why').value;
 if(!wedding)seatingRequested=false;
 all('[data-form]').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.form==='visit')===visit)));
 $('askTitle').textContent=visit?'Просмотр лофта':seatingRequested?'Обсудить рассадку':wedding?'Обсудить свадьбу':'Уточнить дату';
 $('guide').textContent=visit?'Выберите лофт и удобный день для встречи.':wedding?'Выберите дату и укажите число гостей. Дату закрепим после подтверждения администратором и предоплаты.':'Администратор проверит дату и стоимость. Бронь закрепляется после предоплаты.';
 if(!visit&&!wedding&&$('kind').value==='hour'&&(!$('start').value||!$('hours').value)){
  $('guide').textContent='Аренда от '+minHours+' часов. Выберите '+(!$('start').value?'начало':'продолжительность')+' заново, чтобы увидеть расчёт.';
 }
 $('visitLabel').hidden=!visit;
 all('.rent').forEach(el=>el.hidden=visit||(el.classList.contains('clock')&&$('kind').value!=='hour')||
   (el.classList.contains('ordinary')&&wedding)||(el.classList.contains('weddingOnly')&&!wedding));
 renderEstimate()
}
function row(container,tag,txt,cls=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=txt;container.append(e);return e;
}
// Разбивка на один лофт. При сравнении значения не складываются.
function breakdown(el,label,price,attr){
 const line=row(el,'div','','payLine');
 row(line,'span',label);
 const val=row(line,'strong',rub(price));
 if(attr)val.dataset[attr]='';
}
function showPrices(out,results,s,msg,{preview=false}={}){
 const first=results[0];
 // Если условия полностью совпадают, достаточно показать одну смету за один зал.
 const same=results.length>1&&results.every(r=>r.base===first.base&&r.extra===first.extra&&
   r.eveningOffer?.total===first.eveningOffer?.total);
 if(same)results=[first];
 const single=results.length===1;
 const onlyOne=single&&!same&&s.which==='all';
 const heading=same?'Любой из залов · за один лофт':single?'Предварительная стоимость':'Стоимость каждого лофта';
 row(out,'p',preview?(same?'Для сравнения · за один лофт':'Стоимость для сравнения'):heading,'quoteKind');
 for(const result of results){
  const name=rooms[result.k].name;
  const entry=row(out,'div','','quoteEntry');
  const r=row(entry,'div','','sum');
  row(r,'span',single&&!onlyOne?'Аренда':name);row(r,'b',rub(result.total));
  const price=s.kind==='evening'?(result.special?'Особый тариф · вечер ':'Вечер ')+rub(result.base):s.hours+' ч × '+rub(result.rate);
  row(entry,'small',price+(result.extra?'  +  '+rub(result.extra)+' за гостей':' · без доплаты за гостей'),'baseInfo');
  if(preview)continue;
  if(single)breakdown(entry,'Предоплата в счёт аренды',result.payment.prepayment,'prepayment');
  breakdown(entry,single?'Остаток за аренду':'После предоплаты',result.payment.balance,'balance');
  msg.push((same?'Ориентир за один лофт':'Ориентир для лофта «'+name+'»')+' — '+rub(result.total)+'.');
 }
 if(!preview&&!single)breakdown(out,'Предоплата за один лофт',first.payment.prepayment,'prepayment');
 const collateral=row(out,'div','','collateral');
 breakdown(collateral,'Возвратный залог',first.payment.deposit,'deposit');
 row(collateral,'small','Отдельно при заезде. В аренду не входит.');
 if(preview)return;
 const alternatives=results.filter(item=>item.eveningOffer);
 if(alternatives.length){
  const pane=row(out,'div','','alternative');
  if(single)row(pane,'p','Весь вечер выйдет на '+rub(first.eveningOffer.saving)+' дешевле.');
  else{
   row(pane,'strong','Экономия с пакетом на весь вечер');
   for(const item of alternatives)breakdown(pane,rooms[item.k].name,item.eveningOffer.saving);
  }
  const btn=row(pane,'button','Выбрать вечер 16:00–04:00','lineLink');
  btn.type='button';btn.id='takeEvening';
 }else if(comparedHours&&s.kind==='evening'){
  const btn=row(out,'button','Вернуться к почасовой аренде','lineLink');
  btn.type='button';btn.id='backHourly';
 }
}
function showWedding(out,s,msg){
 const result=quote.calculate({why:'wedding',date:s.day,venue:s.which,guests:s.guests});
 if(s.day){
  row(out,'b',calendarLabel.format($('day').valueAsDate),'period');
  msg.push('Дата свадьбы — '+result.period+'.');
 }else msg.push('Точную дату ещё выбираем.');
 if(s.weddingStyle)msg.push('Формат — '+$('weddingStyle').selectedOptions[0].text.toLowerCase()+'.');
 if(result.weddingFrom){
  const from='от '+rub(result.weddingFrom);
  row(out,'span','Аренда на свадьбу','quoteKind');
  row(out,'b',from,'weddingPrice').dataset.weddingFrom='';
  row(out,'p',result.reason,'weddingNote');
  msg.push('На сайте указана цена '+from+'. Подскажите, пожалуйста, итоговую стоимость.');
 }
}
$('estimate').addEventListener('click',e=>{
 const target=e.target.closest('#takeEvening,#backHourly');
 if(!target)return;
 const take=target.id==='takeEvening';
 // Не подменяем время запроса, если при открытой форме началась новая смена.
 renderEstimate();
 if(!$(target.id))return;
 $('kind').value=take?'evening':'hour';
 comparedHours=take;timeChosen=true;showFields();remember();
 const next=$(take?'backHourly':'takeEvening')||$('kind');
 next.focus({preventScroll:true});$('estimate').scrollIntoView({block:'nearest'});
});
function renderEstimate(){try{return recalc()}finally{document.dispatchEvent(new Event("loft:quote"))}}function recalc(){
 const localToday=dayNow();
 for(const id of ['day','visitDay']){
  const input=$(id);
  input.min=localToday;
  if(input.value&&input.value<localToday)input.value='';
 }
 previousMoment=localToday+localClock().slice(0,2);
 const s=readState(),out=$('estimate'),msg=[],today=dayNow();
 const field=visit?'visitDay':'day';$(field).min=today;if(visit)s.day=$('visitDay').value;
 const wedding=s.why==='wedding';
 const availability=occupancy.update(visit,s,today),list=availability.active;
 const restricted=s.which==='all'&&list.length===1;
 if(restricted)s.which=list[0];
 dateLabel('day');dateLabel('visitDay');
 const panelRoom=rooms[s.which];
 ask.dataset.venue=s.which;
 $('panelName').textContent=panelRoom?panelRoom.name:'Богданка и Текстиль';
 $('panelStreet').textContent=panelRoom?'ул. '+panelRoom.addr:'Чебоксары  ·  Два лофта';
 $('sendHint').textContent=visit?'Отправьте сообщение в чате, чтобы согласовать время визита.':'Отправьте сообщение в чате. Переход в мессенджер не закрепляет дату.';
 $('moreLabel').textContent='Дополнительные услуги'+(s.add.length?' · '+s.add.length:'');
 $('copied').textContent='';$('manual').hidden=true;$('manual').value='';
 $('shareEstimate').textContent=wedding?'Ссылка на запрос':'Ссылка на расчёт';
 $('shareEstimate').hidden=visit||offline||!/^https?:$/.test(location.protocol)||!s.day||!s.guests;
 out.replaceChildren();$('draft').hidden=false;
 ['day','visitDay','guests','start','hours','kind','more'].forEach(id=>$(id).removeAttribute('aria-invalid'));
 const error=(id,text)=>{$('draft').hidden=true;$('shareEstimate').hidden=true;$('manual').value='';$('message').textContent='';for(const el of [$('tg'),$('wa')])el.removeAttribute('href');$(id).setAttribute('aria-invalid','true');row(out,'p',text,'warning')};
 if($(field).validity.badInput||s.day&&(s.day<today||s.day.length!==10))return error(field,'Проверьте дату. Выберите сегодняшний или будущий день.');
 if(availability.exceeds)return error(field,'Выберите дату в ближайшие 12 месяцев или позвоните администратору.');
 if(!visit&&!wedding&&s.day===today&&s.kind==='evening'&&localClock()>='16:00')return error('kind','Сегодняшний вечер уже начался. Выберите почасовую аренду или другую дату.');
 const hour=s.kind==='evening'?16:+s.start,time=String(hour).padStart(2,'0')+':00';
 const startPassed=s.day===today&&time<=localClock();
 const calculateRoom=k=>quote.calculate({venue:k,date:s.day,mode:s.kind,start:s.start,hours:s.hours,guests:s.guests,today,now:localClock()});
 if(!visit&&s.which==='B'&&+s.guests>40&&+s.guests<=50){error('guests','Богданка вмещает до 40 гостей. В Текстиле поместится до 50, за столами — до 40.');return}if(availability.blocked){
  // Дата могла остаться при смене зала, переходе по ссылке или обновлении расписания.
  // Сначала убираем заявку и ссылки. Справочный расчёт не меняет доступность.
  error(field,availability.hard?'Эта дата недоступна. Выберите другой день или лофт.':'Выбранные часы пересекаются с мероприятием или уборкой. Выберите другое время.');
  if(!visit&&!wedding&&!startPassed&&$('guests').validity.valid&&/^\d{1,3}$/.test(s.guests)){
   const venues=s.which==='all'?['B','T']:[s.which];
   const priced=venues.map(k=>({...calculateRoom(k),k})).filter(r=>r.valid&&r.total!==null);
   if(priced.length){
    const period=document.createElement('b');
    period.className='period';period.textContent=priced[0].period;out.prepend(period);
    showPrices(out,priced,s,null,{preview:true});
    if(s.add.length)row(out,'p','Дополнительные услуги в расчёт не входят.','onRequest');
   }
  }
  const again=row(out,'button','Выбрать другую дату','lineLink');again.type='button';again.onclick=()=>occupancy.open();
  return;
 }
 if($('guests').validity.badInput||s.guests&&(!/^\d{1,3}$/.test(s.guests)||+s.guests<1))return error('guests','Пожалуйста, укажите целое число гостей от 1 до 999.');
 if(!visit&&!wedding&&s.kind==='hour'){
  if(!s.start)return error('start','Выберите время начала заново. Аренда от '+minHours+' часов, до 04:00 следующего дня. Самое позднее начало — в полночь.');
  if(!s.hours)return error('hours','Выберите продолжительность заново. Аренда от '+minHours+' часов подряд, до 04:00 следующего дня.');
 }
 if(!visit&&!wedding&&startPassed)return error(s.kind==='evening'?'kind':'start','Это время в Чебоксарах уже прошло. Выберите более позднее начало или другую дату.');
 const venue=list.length>1?(visit?'обоих лофтов':'лофта. Сравниваю Богданку и Текстиль'):'лофта «'+rooms[s.which].name+'»';
 msg.push('Здравствуйте! '+(visit?'Хочу договориться о просмотре ':'Хочу уточнить дату и стоимость аренды ')+venue+'.');
 if(s.why!=='unset')msg.push('Повод — '+(s.why==='party'?'частная вечеринка':$('why').selectedOptions[0].text.toLowerCase())+'.');
 if(s.guests)msg.push('Гостей — '+s.guests+'.');
 const given=s.day&&s.guests;
 if(restricted)row(out,'p','Запрос для лофта «'+rooms[s.which].name+'».','important');
 if(visit){
  if(s.day)msg.push('Желаемая дата визита — '+s.day.split('-').reverse().join('.')+'.');
  row(out,'p','Администратор предложит время для просмотра.');
 }else{
  const capacity=cfg.tariffs.capacity;
  const possible=list.filter(k=>+s.guests<=capacity[k]);
  const results=[];
  if(wedding)showWedding(out,s,msg);
  else if(given){
   for(const k of list){
    const res=calculateRoom(k);
    if(!res.valid)return error('day',res.reason);
    results.push({...res,eveningOffer:availability.evening(k)?res.eveningOffer:null,k});
   }
   const first=results[0];row(out,'b',first.period,'period');msg.push('Аренда — '+first.period+'.');
   const priced=results.filter(item=>item.total!==null);
   if(priced.length)showPrices(out,priced,s,msg);
   else if(possible.length){
    row(out,'p',results.find(item=>possible.includes(item.k)).reason,'noPrice');
    msg.push('Подскажите, пожалуйста, стоимость для нашей компании.');
   }
  }else{
   if(s.day){
    const block=quote.calculate({venue:list[0],date:s.day,mode:s.kind,start:s.start,hours:s.hours,guests:1,today});
    if(!block.valid)return error('day',block.reason);
    row(out,'b',block.period,'period');msg.push('Аренда — '+block.period+'.');
   }else{
    msg.push('Точную дату ещё выбираем.');
    if(timeChosen)msg.push(s.kind==='evening'?'Пакет с 16:00 до 04:00.':'Начало в '+$('start').selectedOptions[0].text.replace(' (+1)',' следующего дня')+', продолжительность '+s.hours+' ч.');
   }
   const missing=s.day?'число гостей':s.guests?'дату':'дату и число гостей';
   row(out,'p','Укажите '+missing+', чтобы увидеть стоимость. Задать вопрос администратору можно уже сейчас.');
  }
  if(!wedding&&hour>=24)row(out,'p','Начало в 00:00 (+1) — в полночь следующего дня.');
  if(possible.length<list.length){
   const limits=list.filter(k=>!possible.includes(k)).map(k=>rooms[k].name+' — до '+capacity[k]+' гостей').join('. ')+'.';
   row(out,'p',limits+(possible.length||s.which==='B'&&+s.guests<=capacity.T?' Рассмотрите лофт «Текстиль».':' Уточните варианты у администратора.'),'important');
   msg.push('Подскажите, какой зал можно выбрать для нашей компании.');
  }
  if(s.add.length){
   row(out,'p','Услуги по запросу. Их стоимость уточним отдельно.','onRequest');
   msg.push('Отдельно интересуют услуги — '+s.add.map(i=>useful[i][0]).join(', ')+'.');
  }
 }
 const seats=rooms.T.seating,cap=cfg.tariffs.capacity;
 if(!visit&&+s.guests>seats.standard&&+s.guests<=cap[s.which==='B'?'B':'T']){
  const useLounge=+s.guests>seats.max&&s.which!=='B';
  let note;
  if(s.which==='B')note='Богданка вмещает до '+cap.B+' гостей. Расстановку столов согласуем заранее.';
  else if(useLounge)note='Текстиль вмещает до '+cap.T+' гостей с учётом лаунж-зоны. За столами до '+seats.max+' мест. Для вашей компании подойдёт формат с фуршетом.';
  else if(s.which==='T')note='В Текстиле до '+cap.T+' гостей. За столами обычно до '+seats.standard+' мест, по согласованию — до '+seats.max+'.';
  else note='Богданка вмещает до '+cap.B+' гостей, Текстиль — до '+cap.T+'. В Текстиле за столами до '+seats.max+' мест в зависимости от расстановки.';
  row(out,'p',note,'important');
  msg.push(useLounge?'Подскажите, как организовать рассадку и разместить часть гостей в лаунж-зоне.':'Подтвердите, пожалуйста, возможную рассадку для нашей компании.');
 }else if(seatingRequested&&!visit)msg.push('Хочу обсудить расстановку столов и рассадку гостей.');
 if(!visit&&wedding&&s.which==='B'&&+s.guests<=cfg.tariffs.capacity.B)row(out,'p','Для свадьбы можно также рассмотреть Текстиль с отдельной гостиной.');
 const text=msg.join(' ');$('message').textContent=text;
 $('tg').href=contacts.telegram+'?text='+encodeURIComponent(text);$('wa').href=contacts.whatsapp+'?text='+encodeURIComponent(text);
}
function estimateLink(){
 const q=readState();
 if(q.why==='wedding'){
  if(seatingRequested)q.intent='seating';
  delete q.start;delete q.hours;delete q.kind;
 }else{
  delete q.weddingStyle;
  if(q.kind==='evening'&&(!q.start||!q.hours)){q.start='16';q.hours='12'}
 }
 const params=new URLSearchParams({...q,add:q.add.join(',')});
 return location.origin+location.pathname+'#estimate?'+params;
}
function fromLink(){
 if(offline||!location.hash.startsWith('#estimate?'))return;
 if(ask.open)ask.close();
 const param=Object.fromEntries(new URLSearchParams(location.hash.split('?')[1]));
 param.add=String(param.add||'').split(',').filter(x=>optionList.includes(x));
 if(param.intent==='seating')param.why='wedding';
 if(param.why==='wedding'){param.kind='hour';param.start='17';param.hours=String(minHours)}
 restore(param);activeEvent=$('why').value;userChoice=activeEvent!=='unset';manualVenue=true;timeChosen=true;localChoice=localReason=current;manualSelection=$('which').value;manualOccasion=activeEvent;remember();openAsk({intent:param.intent==='seating'?'seating':''},true)
}
async function copy(txt){
 try{await navigator.clipboard.writeText(txt);$('copied').textContent='Скопировано';$('manual').hidden=true}
 catch(e){$('manual').hidden=false;$('manual').value=txt;$('manual').select();$('copied').textContent='Скопируйте выделенный текст.'}
}
function isCurrent(){
 renderEstimate();
 if($('draft').hidden){$('estimate').scrollIntoView({block:'center'});return false}
 return true;
}
$('copy').onclick=()=>{if(isCurrent())copy($('message').textContent)};
$('shareEstimate').onclick=()=>{if(isCurrent()&&!$('shareEstimate').hidden)copy(estimateLink())};
for(const id of ['tg','wa','vkChat'])for(const action of ['click','auxclick'])$(id).addEventListener(action,e=>{if(!isCurrent())e.preventDefault()});
let previousMoment='';
function refresh(force=false){
 occupancy.season();
 if(!ask.open)return;
 occupancy.sync(force===true);
 const moment=dayNow()+localClock().slice(0,2);
 if(moment!==previousMoment)refreshEstimate();
}
function refreshEstimate(){
 const old=$('message').textContent,keep=!$('manual').hidden,status=$('copied').textContent,manual=$('manual').value;renderEstimate();if(old===$('message').textContent&&old){$('manual').hidden=!keep;$('manual').value=manual;$('copied').textContent=status}
}
window.addEventListener('focus',()=>refresh(true));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh(true)});
window.addEventListener('pageshow',()=>refresh(true));
document.addEventListener('loft:dates',()=>{if(ask.open)refreshEstimate()});
function midnightTick(){
 const t=new Date();
 setTimeout(()=>{refresh();midnightTick()},(60-t.getMinutes())*60000-t.getSeconds()*1000-t.getMilliseconds()+30);
}
midnightTick();setInterval(()=>{if(!document.hidden)refresh()},20000);
$('vkChat').addEventListener('click',e=>{if(!e.defaultPrevented&&$('message').textContent)copy($('message').textContent)});
$('request').onsubmit=e=>e.preventDefault();
$('request').oninput=e=>{
 const key=e.target.id;
 if((key==='start'||key==='hours')&&e.target.value)e.target.querySelector('option[value=""]')?.remove();
 if(key==='start')durations($('hours').value);
 if(key==='why'){userChoice=true;activeEvent=$('why').value;if($('why').value==='wedding'&&!manualVenue)$('which').value='T'}
 if(key==='which'){manualVenue=true;localChoice=current;manualSelection=$('which').value}
 if(key==='why'){localReason=current;manualOccasion=$('why').value}
 if(['start','hours','kind'].includes(key)){timeChosen=true;comparedHours=false}
 if(current==='svadba'&&key!=='why'&&$('why').value==='wedding'&&!userChoice)activeEvent='wedding';
 showFields();remember()
};
$('burger').onclick=()=>menu.showModal();
all('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)SDMotion.dismiss(d)}}));
document.addEventListener('keydown',e=>{if(viewer.open&&['ArrowLeft','ArrowRight'].includes(e.key))turn(e.key==='ArrowRight'?1:-1)});
document.addEventListener('click',async e=>{
 const t=e.target.closest('button,a');if(!t)return;
 const d=t.dataset;
 if(t.matches('.skip')){e.preventDefault();$('main').focus();return}
 if(d.go==='rooms'||(d.page==='home'&&current==='home'&&t.closest('nav'))){
  e.preventDefault();if(menu.open)await SDMotion.dismiss(menu);
  const destination=$('rooms');destination.focus({preventScroll:true});destination.scrollIntoView({block:'start'});return;
 }
 if(d.reveal){
  const area=one('[data-view]:not([hidden]) .'+d.reveal);
  if(!area)return;
  if(area.matches('details'))area.open=true;
  const focus=area.matches('details')?one('summary',area):area;
  if(focus===area)focus.tabIndex=-1;
  focus.focus({preventScroll:true});
  area.scrollIntoView({block:d.reveal==='place'?'center':'start'});return;
 }
 if(d.frameStep){moveFrame(Number(d.frameStep));return}
 if(d.page){
  if(d.back==='rooms'&&e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey){
   requestedSection='rooms';
   if(!offline){try{sessionStorage.setItem('sd-view-return','rooms')}catch{}}
  }
  if(offline&&menu.open)menu.close();
  if(d.event){chooseEvent(d.event)}
  if(offline&&route()===d.page){e.preventDefault();changePage(true)}
  return;
 }
 if('close' in d)SDMotion.dismiss(t.closest('dialog'));
 else if(d.choose)chooseEvent(d.choose);
 else if(d.shift){const card=t.closest('.card');setPhoto(card,Number(card.dataset.n||0)+Number(d.shift))}
 else if(d.gallery){const card=t.closest('.card'),arr=group(d.gallery,!!card);zoom(arr[Number(card?.dataset.n||0)],arr)}
 else if(d.allphotos){const list=rooms[d.allphotos].album;zoom(list[0],list)}
 else if(d.zoom){const k=d.zoom[0];zoom(d.zoom,t.closest('.tour')?rooms[k].album:rooms[k].utility.includes(d.zoom)?rooms[k].utility:group(k))}
 else if(d.turn)turn(Number(d.turn));
 else if('request' in d)openAsk(d);
 else if(d.form){occupancy.close();visit=d.form==='visit';showFields()}
 else if(t.matches('.up')){scrollTo({top:0,behavior:'auto'});one('#top a').focus({preventScroll:true})}
});
let photoIndex=0;
const frames=all('[data-frame]');
function moveFrame(delta){
 if(!frames.length)return;
 photoIndex=(photoIndex+delta+frames.length)%frames.length;
 SDMotion.slide(frames,photoIndex,()=>{
 const target=frames[photoIndex];document.getElementById('watch').dataset.film=target.dataset.venue;
 $('slideCount').textContent=String(photoIndex+1).padStart(2,'0');
 $('slideCount').setAttribute('aria-label',rooms[target.dataset.venue].name+' · '+(photoIndex+1)+' из '+frames.length);
 one('.count').style.setProperty('--shift',String(photoIndex));
 all('[data-fast]').forEach(x=>x.classList.toggle('on',x.dataset.fast===target.dataset.venue));
 },()=>{photoIndex=Math.max(0,frames.findIndex(f=>f.getAttribute('aria-hidden')==='false'))});
}
if(frames.length){
 const cover=one('.curtain');
 swipe(cover,moveFrame);moveFrame(0);
 cover.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)) {e.preventDefault();moveFrame(e.key==='ArrowRight'?1:-1)}});
}
// Старые ссылки BookingAtelier. Переносим только параметры аренды.
// Поля скидки, персональной подписи и услуг не попадают в форму или хранилище.
function initialEstimate(){
 if(offline)return;
 const url=new URL(location.href), offers=url.searchParams.getAll('offer');
 if(!offers.length)return fromLink();
 url.searchParams.delete('offer');
 // Актуальная ссылка на расчёт имеет приоритет.
 if(url.hash.startsWith('#estimate?')){
  try{history.replaceState(history.state,'',url.href)}catch{}
  return fromLink();
 }
 function parseOld(){
  if(offers.length!==1||offers[0].length>2048||!['bogdanka','tekstil'].includes(current))return;
  const parts=offers[0].split('.',9);
  if(parts.length!==9)return;
  const [id,day,mode,raw,guests,hookah,tech,extra]=parts;
  const which=navRoom();
  if(id!==which.toLowerCase()||!['d','h'].includes(mode)||!/^[01]{2}$/.test(hookah+tech)||hookah.length!==1)return;
  if(!/^[1-5]\d$/.test(guests)||+guests>Math.min(50,cfg.tariffs.capacity[which]))return;
  if(extra!=='0'){
   const codes=extra.split('-');
   if(new Set(codes).size!==codes.length||codes.some(c=>!['balloons','catering','photo','host_dj','papershow'].includes(c)))return;
  }
  // Старый выбор шёл от 10 до 23, затем от 0 до 3 следующего дня.
  const times=raw.split('-');
  if(times.length<3||times.length>18||times.some(t=>! /^(?:1\d|2[0-3]|[0-3])$/.test(t)))return;
  const slots=times.map(t=>+t<4?+t+24:+t);
  if(slots.some((h,i)=>i>0&&h<=slots[i-1]))return;
  // Пакет «Сутки» всегда означал 16–04. Список старых часов к нему не относился.
  const hourly=mode==='h',kind=hourly?'hour':'evening';
  if(hourly&&slots.some((h,i)=>h!==slots[0]+i))return;
  const start=hourly?slots[0]:16,hours=hourly?slots.length:12,today=dayNow();
  if(!quote.calculate({venue:which,date:day,mode:kind,start,hours,guests,today}).valid)return;
  const month=s=>12*Number(s.slice(0,4))+Number(s.slice(5,7));
  if(month(day)-month(today)>=12||day===today&&start<=Number(localClock().slice(0,2)))return;
  return {which,day,kind,start,hours,guests,why:'unset'};
 }
 const params=parseOld();
 url.hash=params?'estimate?'+new URLSearchParams(params):'';
 let changed=false;
 try{history.replaceState(history.state,'',url.href);changed=true}catch{}
 if(params&&changed){
  fromLink(); // Действующие тарифы, лимиты и занятость проверяет общая форма.
  $('guide').textContent='Из старой ссылки перенесли дату, зал, время и число гостей. Услуги выберите заново. Сумму и свободное время подтвердит администратор. Бронь закрепляется после предоплаты.';
 }else{
  restore({which:navRoom()||'all',why:'unset',kind:'hour',start:17,hours:minHours});
  activeEvent='unset';userChoice=manualVenue=timeChosen=false;
  openAsk({},true);
  $('guide').textContent='Старый расчёт открыть не удалось. Выберите дату и время заново. Аренда от '+minHours+' часов. Бронь закрепляется после предоплаты.';
 }
}

window.loftUI={read(){return {...readState(),visit,...(visit?{day:$('visitDay').value}:{})}},probe:occupancy.probe,refresh:()=>refresh(true),frame(i){moveFrame(i-photoIndex)},pick(d,k){$('which').value=k;$('day').value=d;$('which').dispatchEvent(new Event('input',{bubbles:true}));occupancy.close()}};opts();getSaved();changePage(false);initialEstimate();
window.addEventListener('hashchange',()=>{if(offline)changePage(true);else fromLink()});
})();

;
// Локальный интерфейс для аналитики. Подписчик и внешняя отправка по умолчанию отсутствуют.
(function(){
 'use strict';
 let send=null, source=null;
 const pages=document.getElementById('data')._sd.pages;
 const page=()=>document.querySelector('[data-view]:not([hidden])')?.dataset.view;
 const safe=(s,opts)=>opts.includes(s)?s:undefined;
 function report(name,extra={}){
  if(!send)return;
  try{send({name,page:page(),...source,...extra})}catch{}
 }
 const api={
  connect(handler){
   if(typeof handler!=='function')throw new TypeError('Нужна функция');
   const url=new URL(location.href);
   const fields={entry:page()};
   for(const k of ['utm_source','utm_medium','utm_campaign']){
    const v=url.searchParams.get(k);
    if(v&&/^[a-zA-Z0-9._-]{1,60}$/.test(v)&&!/[0-9]{7}/.test(v))fields[k]=v;
   }
   source=fields;
   try{
    const prev=JSON.parse(sessionStorage.getItem('sdloft-source')||'null');
    if(prev&&Object.hasOwn(pages,prev.entry)){
     source={entry:prev.entry};
     for(const k of ['utm_source','utm_medium','utm_campaign']){
      if(typeof prev[k]==='string'&&/^[a-zA-Z0-9._-]{1,60}$/.test(prev[k])&&!/[0-9]{7}/.test(prev[k]))source[k]=prev[k];
     }
    }else sessionStorage.setItem('sdloft-source',JSON.stringify(fields));
   }catch{}
   send=handler;
   report('view');
  },
  disconnect(){
   send=null;source=null;
   try{sessionStorage.removeItem('sdloft-source')}catch{}
  }
 };
 window.SDLoftEvents=Object.freeze(api);
 addEventListener('hashchange',()=>{if(location.hash.startsWith('#/'))report('view')});
 document.addEventListener('click',e=>{
  if(!send||e.defaultPrevented)return;
  const a=e.target.closest('button,a');if(!a)return;
  const data=a.dataset;
  const venue=safe(document.getElementById('which').value,['B','T','all']);
  if(data.choose)report('occasion',{occasion:safe(data.choose,['birthday','party','wedding'])});
  if(data.page==='prices')report('prices');
  if(data.request!==undefined||data.form)report('open_request',{venue,kind:document.querySelector('[data-form="visit"]').getAttribute('aria-pressed')==='true'?'visit':'quote'});
  const channel=a.id==='tg'?'telegram':a.id==='wa'?'whatsapp':a.href?.startsWith('tel:')?'phone':({'t.me':'telegram','wa.me':'whatsapp','vk.ru':'vk','vk.me':'vk'})[a.hostname];
  if(channel)report('contact_click',{channel,venue:a.closest('#ask')?venue:undefined});
 });
})();

;
/* Обложка панели запроса соответствует выбранной площадке. */
(()=>{
 const panel=document.getElementById('ask'),choice=document.getElementById('which');
 const host=panel.querySelector('.panelArt'),cfg=document.getElementById('data')._sd;
 function sync(){
  if(!panel.open)return;
  const name=choice.value==='T'?'T02':'B03';
  for(const image of host.querySelectorAll('img')){
   const show=choice.value==='all'||image.parentNode.dataset.panel===name;
   image.parentNode.hidden=!show;
   if(show&&cfg.offline&&!image.getAttribute('src'))image.src=cfg.photos[image.parentNode.dataset.panel];
  }
 }
 new MutationObserver(sync).observe(panel,{attributes:true,attributeFilter:['open']});
 panel.addEventListener('change',sync);
 panel.addEventListener('input',()=>queueMicrotask(sync));
 sync();
})();
/* Снимок и маркеры общие для всех экранов. В паре доступны разные точки съёмки. */
document.querySelectorAll('.tour').forEach(tour=>{
 const tabs=[...tour.querySelectorAll('[data-zone]')];
 const views=[...tour.querySelectorAll('.roomView')];
 const isActive=b=>b.getAttribute('aria-pressed')==='true';
 const current=()=>tabs.findIndex(isActive);
 function choose(view,i){
  const toggles=[...view.querySelectorAll('[data-angle]')];
  toggles.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  for(const name of ['.angle','.angleText']){
   view.querySelectorAll(name).forEach((el,j)=>{el.hidden=i!==j});
  }
  const hasDetail=!!view.querySelector('.angle:not([hidden]) .point');
  tour.querySelector('.tourHint').hidden=!hasDetail;
 }
 function zone(n){
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(n===i)));
  views.forEach((view,i)=>{view.hidden=n!==i});
  choose(views[n],Number(views[n].querySelector('[data-angle][aria-pressed=true]').dataset.angle));
 }
 function bind(buttons,activate){
  buttons.forEach((b,i)=>{
   b.addEventListener('click',()=>activate(i));
   b.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    let n=(i+(e.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length;
    if(e.key==='Home')n=0;
    if(e.key==='End')n=buttons.length-1;
    activate(n);buttons[n].focus({preventScroll:true});
   });
  });
 }
 bind(tabs,n=>SDMotion.changeTour(tour,()=>zone(n)));
 views.forEach(view=>{
  const buttons=[...view.querySelectorAll('[data-angle]')];
  bind(buttons,i=>SDMotion.changeTour(tour,()=>choose(view,i)));
  const roll=view.querySelector('.roll');
  let origin=null;
  roll.addEventListener('touchstart',e=>{
   const t=e.touches[0];
   origin=e.touches.length===1?[t.clientX,t.clientY]:null;
  },{passive:true});
  roll.addEventListener('touchcancel',()=>origin=null);
  roll.addEventListener('touchend',e=>{
   if(!origin)return;
   const t=e.changedTouches[0],dx=t.clientX-origin[0],dy=t.clientY-origin[1];
   origin=null;
   if(Math.abs(dx)<48||Math.abs(dx)<Math.abs(dy)*1.6)return;
   const len=2*tabs.length;
   const step=(2*current()+buttons.findIndex(isActive)+(dx<0?1:-1)+len)%len;
   SDMotion.changeTour(tour,()=>{zone(Math.floor(step/2));choose(views[current()],step%2)});
  },{passive:true});
 });
 zone(current());
});

;
/* Слова гостей. Ручное листание сохраняет время на чтение. */
(()=>{
 'use strict';
 for(const host of document.querySelectorAll('.guestbook')){
  const quotes=[...host.querySelectorAll('figure')];
  let page=0,origin;
  const show=delta=>{
   page=(page+delta+quotes.length)%quotes.length;
   quotes.forEach((el,i)=>el.hidden=i!==page);
   host.querySelector('.guestArrows b').textContent=String(page+1).padStart(2,'0');
  };
  host.querySelectorAll('[data-quote]').forEach(button=>button.onclick=()=>show(+button.dataset.quote));
  host.addEventListener('keydown',e=>{
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();show(e.key==='ArrowRight'?1:-1)}
  });
  const windowEl=host.querySelector('.guestWords');
  windowEl.addEventListener('touchstart',e=>origin=e.touches.length===1?e.touches[0]:null,{passive:true});
  windowEl.addEventListener('touchend',e=>{
   if(!origin)return;
   const point=e.changedTouches[0],distance=origin.clientX-point.clientX;
   if(Math.abs(distance)>50&&Math.abs(distance)>1.5*Math.abs(origin.clientY-point.clientY))show(distance>0?1:-1);
   origin=null;
  },{passive:true});
 }
 const cfg=document.getElementById('data')._sd,film=document.getElementById('film');
 const video=film.querySelector('video'),message=film.querySelector('.filmError');
 let objectUrl=null,room=null,attempts=[];
 function release(){
  if(objectUrl)URL.revokeObjectURL(objectUrl);
  objectUrl=null;
 }
 function stop(){
  room=null;attempts=[];video.onerror=null;
  video.pause();video.removeAttribute('src');video.load();release();
 }
 function attach(){
  if(!room||!film.open)return;
  release();
  if(!attempts.length){message.hidden=false;video.hidden=true;return}
  const format=attempts.shift();
  let src=cfg.base+'films/'+room+'.'+format;
  if(cfg.offline){
   const b64=document.getElementById('clip-'+room+'-'+format).textContent;
   const b=atob(b64),a=new Uint8Array(b.length);
   for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);
   objectUrl=src=URL.createObjectURL(new Blob([a],{type:'video/'+format}));
  }
  video.src=src;video.muted=true;
  video.onerror=()=>{if(film.open&&video.getAttribute('src')===src)attach()};
  video.play().catch(()=>{}); // Если браузеру нужно дополнительное касание, доступны штатные кнопки.
 }
 document.querySelectorAll('[data-film]').forEach(link=>{
  link.addEventListener('click',()=>{
   if(film.open)return;
   room=link.dataset.film;
   document.getElementById('filmName').textContent=cfg.rooms[room].name+'  /  Видеообзор';
   message.hidden=true;video.hidden=false;
   attempts=video.canPlayType('video/mp4; codecs="avc1.64001f, mp4a.40.2"')?['mp4']:['mp4'];
   film.showModal();attach();
  });
 });
 film.addEventListener('close',()=>{if(!film.open)stop()});
 for(const type of ['pagehide','hashchange'])window.addEventListener(type,()=>{if(film.open){film.close();stop()}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&film.open)video.pause()});
})();
/* Без JS все ответы остаются доступны. */
document.querySelectorAll('.helpBox').forEach(section=>{
 const buttons=[...section.querySelectorAll('[data-help]')],panels=section.querySelectorAll('[data-answers]');
 const select=index=>{
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
  panels.forEach((panel,i)=>panel.hidden=i!==index);
 };
 buttons.forEach((b,i)=>{
  b.addEventListener('click',()=>select(i));
  b.addEventListener('keydown',evt=>{
   const dir=({ArrowLeft:-1,ArrowRight:1})[evt.key];
   if(!dir)return;
   evt.preventDefault();const n=(i+dir+buttons.length)%buttons.length;
   select(n);buttons[n].focus();
  });
 });
 select(0);section.querySelector('.helpNav').hidden=false;
});

