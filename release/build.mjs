import fs from 'node:fs'
import {createHash} from 'node:crypto'
import QR from './vendor/QRCode/index.js'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const base=new URL(process.env.SD_ORIGIN||process.env.URL||'http://127.0.0.1:4173')
if(base.pathname!=='/'||base.username||base.password||base.search||base.hash||!(base.protocol==='https:'||base.hostname==='127.0.0.1'&&base.protocol==='http:'))throw Error('Нужен адрес корня сайта с HTTPS.')
const root=base.origin
const release=process.env.CONTEXT==='production'||process.env.SD_RELEASE==='yes'
if(release&&(base.protocol!=='https:'||base.hostname.endsWith('.invalid')||base.hostname.endsWith('.github.io')))throw Error('Проверьте адрес хостинга')
const paths=['home','tekstil','bogdanka','prices','faq','svadba','formats']
const read=p=>fs.readFileSync(p,'utf8'), write=(p,s)=>fs.writeFileSync('www/'+p,s)
if(fs.existsSync('www')&&!fs.existsSync('www/robots.txt'))throw Error('Сборка остановлена. Проверьте каталог www.')
fs.rmSync('www',{recursive:true,force:true})
fs.mkdirSync('www')
write('robots.txt',release?'User-agent: *\nAllow: /\nSitemap: '+root+'/sitemap.xml\n':'User-agent: *\nDisallow: /\n')
for(const d of ['assets','media','films','favicon.svg'])fs.cpSync('template/'+d,'www/'+d,{recursive:true})
const data=JSON.parse(read('template/home.html').match(/<script id="data".*?>(.*?)<\/script>/s)[1])
const matrices={}
function qr(url){
 const code=new QR(0,0)
 code.addData(url)
 code.make()
 const n=code.getModuleCount(),bytes=Buffer.alloc(Math.ceil(n*n/8))
 for(let i=0;i<n*n;i++)if(code.isDark(Math.floor(i/n),i%n))bytes[i>>3]|=128>>(i&7)
 return [n,bytes.toString('base64')]
}
for(const k of ['B','T']){
 for(const key of ['gis','yandex'])matrices[k+'_'+key]=qr(data.contacts[k][key])
 matrices[k+'_page']=qr(root+'/'+data.rooms[k].slug+'/')
}
write('assets/plan.js',read('template/assets/plan.js').replace(/const matrices = .*?;/,'const matrices = '+JSON.stringify(matrices)+';'))
const assets=new Map()
const urls=[]
for(const key of paths){
 const path=key==='home'?'':key+'/'
 const url=root+'/'+path
 urls.push(url)
 const h=read('template/'+key+'.html').replaceAll('__ROOT__',root)
  .replace('index,follow,max-image-preview:large',release?'index,follow,max-image-preview:large':'noindex,nofollow')
  .replace(/(src|href)="(\/assets\/[\w.-]+\.(?:js|css))"/g,(match,attr,file)=>{
   if(!assets.has(file))assets.set(file,createHash('sha256').update(read('www'+file)).digest('hex').slice(0,12))
   return attr+'="'+file+'?v='+assets.get(file)+'"'
  })
 if(!h.includes('rel="canonical" href="'+url+'"'))throw Error('Адрес '+url)
 fs.mkdirSync('www/'+path,{recursive:true})
 write(path+'index.html',h)
}
write('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(url=>'<url><loc>'+url+'</loc></url>').join('\n')+'\n</urlset>')
write('404.html','<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>SD LOFT · Страница не найдена</title><body style="margin:12vh 9vw;background:#f8f5ef;color:#143d33;font:1.35rem system-ui">SD LOFT<h1 style="font:normal clamp(2rem,6vw,5rem) Georgia">Страница не найдена</h1><a style="color:inherit" href="/">Выбрать лофт</a> · <a style="color:inherit" href="/prices/">Уточнить стоимость</a></body></html>')
write('_headers','/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Content-Security-Policy: frame-ancestors \'none\'; object-src \'none\'; base-uri \'none\'\n'+(release?'':'  X-Robots-Tag: noindex, nofollow\n')+'/assets/*\n  Cache-Control: public, max-age=0, must-revalidate\n/media/*\n  Cache-Control: public, max-age=86400\n')
console.log('SD LOFT',root,paths.length,'страниц',release?'выпуск':'проверка без индексации')

