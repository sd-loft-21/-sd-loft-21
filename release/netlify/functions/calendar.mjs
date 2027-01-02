const feed="https://script.google.com/macros/s/AKfycbzcjj6n8GQu1A-wesgBQo8sun9awCExKdY8upWxDjhCUr0NkNGVpU1Wpv67rUC0mNiu/exec"
const zone='Europe/Moscow'
const stamp=t=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(t)
const valid=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
const addDay=d=>new Date(Date.parse(d)+86400000).toISOString().slice(0,10)
const monthLimit=d=>new Date(Date.UTC(+d.slice(0,4),+d.slice(5,7)+10,1)).toISOString().slice(0,7)
const rooms={T:'tekstil',B:'bogdanka'}
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)
export function calendar(raw,now){
 if(!obj(raw)||raw.ok!==true||raw.cleaningBufferHours!==2||typeof raw.updatedAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(raw.updatedAt))return null
 const t=Date.parse(raw.updatedAt)
 if(!Number.isFinite(t)||t-now>60000||now-t>300000||stamp(t)!==stamp(now))return null
 const clean={ok:true,updatedAt:raw.updatedAt,cleaningBufferHours:2,blocked:{},bookedHours:{},mainCoverage:raw.mainCoverage??[]}
 if(!Array.isArray(clean.mainCoverage)||clean.mainCoverage.length>26||!clean.mainCoverage.every(m=>typeof m==='string'&&valid(m+'-01'))||new Set(clean.mainCoverage).size!==clean.mainCoverage.length)return null
 for(const slug of Object.values(rooms)){
  const days=raw.blocked?.[slug],hours=raw.bookedHours?.[slug]
  if(!Array.isArray(days)||!obj(hours)||days.length+Object.keys(hours).length>10000||!days.every(valid))return null
  for(const [d,hs] of Object.entries(hours)){
   if(!valid(d)||!Array.isArray(hs)||!hs.length||hs.length>24||new Set(hs).size!==hs.length||hs.some(x=>!Number.isInteger(x)||x<0||x>23))return null
  }
  clean.blocked[slug]=days;clean.bookedHours[slug]=hours
 }
 return clean
}
export async function getAvailability(log=()=>{}){
 const fail=reason=>{log(reason);return null}
 try{
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),5500)
  try{
   let r=await fetch(feed,{method:'GET',redirect:'manual',signal:ac.signal,headers:{'Cache-Control':'no-cache'}})
   if(r.status>=300&&r.status<400){
    const u=new URL(r.headers.get('location'))
    if(u.origin!=='https://script.googleusercontent.com'||u.pathname!=='/macros/echo')return fail('Неожиданный адрес ответа журнала.')
    r=await fetch(u,{redirect:'error',signal:ac.signal})
   }
   if(!r.ok)return fail('Сервер журнала вернул код '+r.status+'.')
   if(!r.headers.get('content-type')?.includes('application/json'))return fail('Журнал не вернул данные календаря.')
   const txt=await r.text()
   if(txt.length>1048576)return fail('Слишком большая выгрузка.')
   return calendar(JSON.parse(txt),Date.now())||fail('Проверьте время обновления и формат журнала.')
  }finally{clearTimeout(timer)}
 }catch(e){return fail(e.name==='AbortError'?'Журнал не ответил вовремя.':e.name==='SyntaxError'?'Неверный формат журнала.':'Нет соединения с журналом.')}
}
export const config={path:'/api/calendar'}
export default async function handle(request){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
 if(request.method!=='GET')return new Response(null,{status:405,headers:{...headers,Allow:'GET'}})
 const data=await getAvailability()
 return Response.json(data||{ok:false},{status:data?200:503,headers})
}
