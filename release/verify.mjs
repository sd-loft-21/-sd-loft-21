import fs from 'node:fs'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
import handle,{calendar} from './netlify/functions/calendar.mjs'
const read=p=>fs.readFileSync('www/'+p,'utf8')
let resources=0
const check=p=>{
 p=p.split('?')[0].split('#')[0]
 if(!p||!p.startsWith('/'))return
 assert.ok(!p.includes('..')&&fs.existsSync('www'+p+(p.endsWith('/')?'index.html':'')),p)
 resources++
}
const paths=['','prices/','formats/','bogdanka/','tekstil/','svadba/','faq/']
const urls=read('sitemap.xml').match(/<loc>[^<]+/g).map(s=>s.slice(5))
assert.equal(urls.length,7)
const root=new URL(urls[0]).origin
for(const p of paths){
 const html=read(p+'index.html')
 assert.ok(urls.includes(root+'/'+p))
 assert.equal(html.match(/<h1\b/g).length,1)
 assert.ok(html.includes('rel="canonical" href="'+root+'/'+p+'"'))
 assert.doesNotMatch(html,/__ROOT__|github\.io|Закрытый тест|id="(?:lead|inquiry)"|\/desk|chatgpt\.site|тестовую заявку/)
 const data=JSON.parse(html.match(/<script id="data".*?>(.*?)<\/script>/s)[1])
 for(const json of html.matchAll(/<script type="application\/ld\+json">(.+?)<\/script>/gs))JSON.parse(json[1])
 for(const m of html.matchAll(/\b(src|href|poster|srcset)="([^"]+)"/g))for(const u of m[2].split(','))check(u.trim().split(' ')[0])
 for(const tag of ['tg','wa','menu','ask','alternatives','draft','message','vkChat'])assert.ok(html.includes('id="'+tag+'"'),p+' '+tag)
 assert.equal(data.contacts.tel,'tel:+79871261203')
 assert.equal(data.contacts.telegram,'https://t.me/bracho21')
 assert.equal(data.contacts.whatsapp,'https://wa.me/79871261203')
 assert.equal(data.contacts.T.yandex,'https://yandex.ru/maps/-/CXx~Z2Pa')
 assert.equal(data.contacts.B.yandex,'https://yandex.ru/maps/-/CXtDyVNQ')
 assert.equal(data.tariffs.capacity.T,50);assert.equal(data.tariffs.capacity.B,40)
 assert.equal(data.tariffs.weddingFrom,30000)
 for(const [k,days] of Object.entries({B:[2,3,4,5,6,9,16,23],T:[2,3,4,6,8,13,15,16,17,23]})){
  for(const d of days)assert.ok(data.schedule.months['2027-01'][k].includes(d))
  for(const code of data.rooms[k].album)check('/media/'+data.rooms[k].slug+'/'+code.toLowerCase()+'-1280.webp')
  check('/films/'+k+'.mp4')
 }
}
for(const f of fs.readdirSync('www/assets')){
 if(f.endsWith('.js')){
  const js=read('assets/'+f)
  new Script(js)
  assert.doesNotMatch(js,/\/desk|\/api\/slots|trialStamp|lead\.|\/api\/lead|\/api\/event|\.onsubmit=(?!e=>e\.preventDefault\(\))|github\.io/)
 }
}
assert.ok(!fs.existsSync('www/desk')&&!fs.existsSync('www/assets/desk.js'))
const instant=Date.parse('2027-01-02T03:00:00.000Z')
const sample={updatedAt:new Date(instant).toISOString(),ok:true,mainCoverage:['2027-01'],blocked:{bogdanka:[],tekstil:['2027-01-06']},bookedHours:{bogdanka:{},tekstil:{}},cleaningBufferHours:2,customer:'не передавать'}
assert.equal(calendar(sample,instant).customer,undefined)
assert.equal(calendar(sample,instant+300001),null)
assert.equal(calendar({...sample,cleaningBufferHours:0},instant),null)
assert.deepEqual(calendar({...sample,mainCoverage:undefined},instant).mainCoverage,[])
assert.equal((await handle(new Request('https://example.invalid/api/calendar',{method:'POST'}))).status,405)
console.log('Проверены 7 маршрутов, ресурсы и ссылки с повторами',resources,'Календарь принимает только чтение.')

