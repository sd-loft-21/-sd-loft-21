import {test} from 'node:test'
import assert from 'node:assert/strict'
import {inspect,businessDay} from './preflight.mjs'
import {readFileSync as read} from 'node:fs'
import {runInNewContext} from 'node:vm'
const html=read('www/index.html','utf8')
const cfg=JSON.parse(html.match(/<script id="data".*?>(.*?)<\/script>/s)[1])
const now=Date.parse('2027-01-02T00:00:00+03:00')
const data={ok:true,updatedAt:new Date(now).toISOString(),mainCoverage:['2027-01'],blocked:{bogdanka:[],tekstil:[]},bookedHours:{bogdanka:{},tekstil:{}},cleaningBufferHours:2}
for(const [m,rows] of Object.entries(cfg.schedule.months))for(const [room,days] of Object.entries(rows))for(const d of days)data.blocked[room==='B'?'bogdanka':'tekstil'].push(m+'-'+String(d).padStart(2,'0'))
const ready=(d,t=now)=>inspect(d,cfg.schedule,t).ready
test('Все ограничения и полный месяц',()=>assert.ok(ready(data)))
test('Нет ответа, месяц не подтверждён или данные устарели',()=>{
 for(const bad of [null,{...data,mainCoverage:undefined},{...data,mainCoverage:[]},{...data,mainCoverage:['2026-12']}])assert.equal(ready(bad),false)
 assert.equal(ready(data,now+300001),false)
})
test('Каждая контрольная дата защищена отдельно',()=>{
 let n=0
 for(const [room,days] of Object.entries(data.blocked))for(const day of days){
  if(day<'2027-01-02')continue
  const copy=structuredClone(data)
  copy.blocked[room]=days.filter(d=>d!==day)
  assert.equal(ready(copy),false);n++
 }
 assert.equal(n,19)
})
test('Переход суток в Чебоксарах',()=>{
 assert.equal(businessDay(now-1),'2027-01-01')
 assert.equal(businessDay(now),'2027-01-02')
 assert.equal(ready(data,now-1),false)
})
const js=read('www/assets/site.js','utf8')
const ctx={window:{},document:{getElementById:()=>({textContent:JSON.stringify(cfg)})}}
runInNewContext(js.slice(0,js.indexOf('window.LoftSchedule=')),ctx)
const price=(venue,date,guests=20,why='birthday')=>ctx.window.LoftQuote.calculate({venue,date,guests,mode:'evening',today:'2027-01-02',why})
for(const venue of ['B','T'])test('Тарифы и особые форматы '+venue,()=>{
 for(const [day,rub] of [['22',12500],['24',12500],['30',15000],['28',9000]])assert.equal(price(venue,'2027-01-'+day).total,rub)
 assert.equal(price(venue,'2027-01-28',25,'wedding').weddingFrom,30000)
})
test('Ссылки на отправку и отсутствие кабинета в выпуске',()=>{
 assert.match(js,/contacts\.telegram\+'\?text='/)
 assert.match(js,/contacts\.whatsapp\+'\?text='/)
 assert.doesNotMatch(js,/\/api\/(lead|stage|slots|desk)/)
 assert.doesNotMatch(read('www/assets/lux.js','utf8'),/fetch\(|\/api\/|\/desk|тестовую заявку/)
})
