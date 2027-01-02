(()=>{
'use strict'
const root=document.documentElement
const motion=matchMedia('(prefers-reduced-motion:no-preference)')
const ease='cubic-bezier(.36,0,.24,1)'
const latest=new WeakMap()
const leaving=new WeakMap()
const key='sd-arrival-v1'
const native='onpagereveal' in window && 'onpageswap' in window
let navigating=false
// Preserve browser navigation, history and modified clicks. Only the fallback
// needs a short fade-out in the source document, including embedded previews.
try{
 const marker=JSON.parse(sessionStorage.getItem(key))
 sessionStorage.removeItem(key)
 if(motion.matches && marker?.url===location.pathname && Date.now()-marker.ts<12000)
   root.classList.add('sd-arrive')
}catch{}
addEventListener('pagereveal',event=>{
 if(!event.viewTransition)return
 root.classList.remove('sd-arrive')
 if(!motion.matches){event.viewTransition.skipTransition();return}
 event.viewTransition.ready.catch(()=>{if(motion.matches&&!document.hidden)root.classList.add('sd-arrive')})
})
function reset(){
 navigating=false
 root.classList.remove('sd-exit','sd-arrive')
 const menu=document.querySelector('#menu[open]')
 if(menu)menu.close()
}
addEventListener('pageshow',e=>{if(e.persisted)reset()})
document.addEventListener('animationend',e=>{
 if(e.animationName==='sdArrive')root.classList.remove('sd-arrive')
})
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href]')
 if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||a.target||a.hasAttribute('download')||!motion.matches)return
 const url=new URL(a.href,location.href)
 if(url.origin!==location.origin||url.pathname===location.pathname||!/^\/(prices|tekstil|bogdanka|svadba|formats|faq)?\/?$/.test(url.pathname))return
 function mark(){try{sessionStorage.setItem(key,JSON.stringify({url:url.pathname,ts:Date.now()}))}catch{}}
 if(native){mark();return}
 if(!root.animate)return
 e.preventDefault()
 if(navigating)return
 navigating=true
 root.classList.add('sd-exit')
 const timer=setTimeout(()=>{if(!document.hidden)reset()},4500)
 addEventListener('pagehide',()=>clearTimeout(timer),{once:true})
 const go=()=>{mark();location.assign(url.href)}
 const fade=root.getAnimations().find(a=>a.animationName==='sdExit')
 if(fade)fade.finished.then(go,go)
 else go()
})
function dismiss(d){
 if(!d.open)return Promise.resolve()
 if(leaving.has(d))return leaving.get(d)
 if(!motion.matches||!d.animate){d.close();return Promise.resolve()}
 const style=getComputedStyle(d)
 const exit=d.animate([{opacity:style.opacity,transform:style.transform},{opacity:0,transform:d.id==='menu'?'none':'translateY(9px)'}],
    {duration:320,easing:'cubic-bezier(.4,0,.5,1)',fill:'forwards'})
 d.setAttribute('data-leaving','')
 const done=exit.finished.catch(()=>{}).then(()=>{
   if(d.open)d.close()
   d.removeAttribute('data-leaving')
   exit.cancel()
   leaving.delete(d)
 })
 leaving.set(d,done)
 return done
}
document.addEventListener('cancel',e=>{
 if(e.target instanceof HTMLDialogElement&&e.cancelable){e.preventDefault();dismiss(e.target)}
},true)
document.addEventListener('click',e=>{
 if(e.target.closest('dialog[data-leaving]')){e.preventDefault();e.stopImmediatePropagation()}
},true)
function ready(img){
 img.loading='eager'
 if(img.decode)return img.decode().catch(()=>{if(!img.naturalWidth)throw Error('Image unavailable')})
 if(img.complete)return img.naturalWidth?Promise.resolve():Promise.reject()
 return new Promise((ok,fail)=>{img.onload=ok;img.onerror=fail})
}
function invalidate(node){latest.delete(node)}
function veil(host,prev){
 const old=new Image()
 old.src=prev
 old.alt=''
 old.className='afterimage'
 old.setAttribute('aria-hidden','true')
 host.after(old)
 return ()=>{
  const fade=old.animate([{opacity:1},{opacity:0}],{duration:610,easing:ease})
  fade.finished.then(()=>old.remove(),()=>old.remove())
 }
}
function changeTour(tour,change){
 const current=()=>tour.querySelector('.roomView:not([hidden]) .angle:not([hidden]) img')
 const prev=current()
 change()
 const next=current()
 if(!prev||prev===next||!next||!motion.matches||!prev.naturalWidth||!prev.animate)return
 const release=veil(next.closest('.angle'),prev.currentSrc)
 // The outgoing shot lives above the next angle until its image is decoded.
 ready(next).then(release,release)
}
async function swap(img,url,alt,commit,failed){
 const token=Symbol()
 latest.set(img,token)
 const temp=new Image()
 temp.src=url
 try{await ready(temp)}catch{if(latest.get(img)===token)failed?.();return}
 if(latest.get(img)!==token)return
 const prev=img.currentSrc
 const host=img.closest('picture')||img
 if(prev!==temp.src&&prev&&img.naturalWidth&&motion.matches&&img.animate){
   veil(host,prev)()
 }
 if(host!==img)host.querySelectorAll('source').forEach(el=>el.remove())
 img.removeAttribute('srcset')
 img.src=temp.src
 img.alt=alt
 commit?.()
}
async function slide(frames,index,commit,failed){
 const target=frames[index], token=Symbol()
 latest.set(frames,token)
 if(target.getAttribute('aria-hidden')==='false'){
  frames.forEach(f=>f.classList.remove('sd-under'))
 }else{
  try{await ready(target.querySelector('img'))}catch{if(latest.get(frames)===token)failed();return}
  if(latest.get(frames)!==token)return
  const last=frames.find(f=>f.getAttribute('aria-hidden')==='false')
  frames.forEach(f=>{
    f.classList.toggle('sd-under',f===last)
    f.setAttribute('aria-hidden',String(f!==target))
  })
  if(last){
   const cleanup=Symbol()
   latest.set(last,cleanup)
   const clear=()=>{if(latest.get(last)===cleanup)last.classList.remove('sd-under')}
   if(motion.matches)setTimeout(clear,760)
   else clear()
  }
 }
 commit()
}
window.SDMotion={dismiss,swap,slide,invalidate,changeTour}
})()
