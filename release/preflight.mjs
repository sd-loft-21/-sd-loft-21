import fs from 'node:fs'
import {getAvailability,calendar} from './netlify/functions/calendar.mjs'
import {pathToFileURL} from 'node:url'
export const businessDay=now=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
export function inspect(source,baseline,now){
 const today=businessDay(now),live=calendar(source,now)
 if(!source)return {ready:false,reason:'Нет ответа с проверенными данными журнала'}
 if(!live)return {ready:false,reason:'Выгрузка не соответствует формату или старше пяти минут'}
 const missing=[]
 for(const [month,rooms] of Object.entries(baseline.months)){
  for(const [key,days] of Object.entries(rooms)){
   const slug=key==='T'?'tekstil':'bogdanka'
   for(const day of days){
    const d=month+'-'+String(day).padStart(2,'0')
    if(d>=today&&!live.blocked[slug].includes(d))missing.push(key+' '+d)
   }
  }
 }
 if(missing.length)return {ready:false,reason:'Не подтверждены контрольные даты',missing}
 if(!live.mainCoverage.includes(today.slice(0,7)))return {ready:false,reason:'Нет подтверждения полного месяца'}
 return {ready:true,months:live.mainCoverage,updatedAt:live.updatedAt}
}
if(pathToFileURL(process.argv[1]).href===import.meta.url){
 const html=fs.readFileSync('template/home.html','utf8')
 const {schedule}=JSON.parse(html.match(/<script id="data".*?>(.*?)<\/script>/s)[1])
 const live=await getAvailability(reason=>console.error(reason))
 const report=inspect(live,schedule,Date.now())
 console.log(report)
 if(!report.ready)process.exitCode=1
}
