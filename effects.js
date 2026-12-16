import {display} from './dictionary.js'
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
import {cue,segment} from './audio.js'
const advances={a:11,b:11,c:10,d:11,e:11,f:6,g:11,h:11,i:4,j:4,k:10,l:4,m:16,n:11,o:12,p:11,q:11,r:7,s:10,t:7,u:11,v:10,w:14,x:10,y:10,z:10,' ':6,'.':6,'-':7}
export function fit(w,available=486){
 let width=0,end=0
 for(const [i,c] of [...w].entries()){
  width+=advances[c]||11
  if(width<=438)end=i+1
  if(width>456){w=w.slice(0,end)+'...';break}
 }
 // Keep the desktop cutoffs. On narrower panels, trim the prefix, not the glyphs.
 if(measure.measureText(w).width<=available)return w
 const letters=Array.from(w.replace(/\.{3}$/,''))
 let low=0,high=letters.length
 while(low<high){
  const mid=Math.ceil((low+high)/2)
  if(measure.measureText(letters.slice(0,mid).join('')+'...').width<=available)low=mid
  else high=mid-1
 }
 return letters.slice(0,low).join('')+'...'
}
const beats=[[],[0],[0,4],[0,3,6],[0,3,4,6],[0,1,3,4,6],[0,1,3,4,5,6],[0,1,3,4,5,6,7],[0,1,2,3,4,5,6,7],[0,1,2,3,4,5,6,7,8]]
const measure=document.createElement('canvas').getContext('2d')
measure.font='400 20px Arimo, Arial'
let fx,shake,rejected
export function reset(){fx=shake=rejected=null;document.querySelector('main').style.transform=''}
export function fail(w){rejected={t:performance.now(),w:display(w)};cue('Fail')}
export function reveal(e,s,show){
 const word=display(e.w),n=word.length,ms=e.sec*1000/96,slots=beats[n]
 const end=slots?slots.at(-1)*ms:(n-1)*8*ms/n
 const t=performance.now(),num=segment(e.left)
 fx={t,word,n,ms,slots,end,num,show,cursor:0,beat:false,delay:n>=10?0:Math.max(7,250-27*Math.max(0,num-1)),mission:s.mission}
 if(n>10&&show&&localStorage.uwgCalm!=='1'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)shake={n,t}
 rejected=null
}
// The short-word layout reserves every 20px slot before the first letter lands.
function shortWord(label,f,count,pulse){
 if(label._fx!==f){
  label._fx=f;label._text=null
  label.innerHTML=[...f.word].map(c=>'<span class="glyph'+(c===f.mission?' hitMission':'')+'">'+esc(c)+'</span>').join('')
  label.style.left='50%';label.style.transformOrigin='center'
 }
 for(let i=0;i<count;i++){
  const glyph=label.children[i]
  if(!glyph.classList.contains('shown'))glyph.classList.add('shown')
 }
 label.style.transform='translateX(-50%) scale('+(1+.05*pulse)+')'
}
export function drawText(label,raw,mission='',scale=1,count=Infinity){
 const available=label.parentNode.clientWidth||486
 if(label._raw!==raw||label._available!==available){
  label._raw=raw;label._available=available
  label._word=display(raw)
  label._fit=fit(label._word,available)
 }
 const clipped=label._fit!==label._word&&count>label._fit.length-3
 const short=clipped?label._fit:label._word.slice(0,count)
 const text=mission&&short.includes(mission)?short.split(mission).map(esc).join('<mark>'+esc(mission)+'</mark>'):esc(short)
 if(label._text!==text){label._fx=null;label.innerHTML=text;label._text=text}
 label.style.transformOrigin=clipped?'left center':'center'
 label.style.left='50%'
 label.style.transform='translateX(-50%) scale('+scale+')'
}
export function frame(now,label,prompt,s){
 if(shake){
  const step=Math.floor((now-shake.t)/125)
  let y=Math.min(120,shake.n*1.25)*.7**step
  if(y<1){shake=null;y=0}
  document.querySelector('main').style.transform='translateY('+((now-(shake?.t||0))%125<75?-y:0)+'px)'
 }
 let visible=false
 if(fx){
  const f=fx,a=now-f.t
  const count=f.slots?f.slots.filter(x=>x*f.ms<=a).length:Math.min(f.n,1+Math.floor(a*f.n/(8*f.ms)))
  if(f.cursor<count){
   const piece=f.word.slice(f.cursor,count)
   cue(f.n>=10?'Al':'As'+f.num)
   if(f.mission&&piece.includes(f.mission))cue('Mission')
   f.cursor=count
  }
  if(!f.beat&&a>=f.end+f.delay){cue('K'+f.num);f.beat=true}
  if(label&&f.show&&a<16*f.ms&&s.phase==='play'){
   const pulseAge=a/f.ms-8,local=pulseAge%2
   const pulse=pulseAge>=0&&pulseAge<6&&local<1?(1+Math.cos(Math.floor(local*6)*Math.PI/5))/2:0
   if(f.slots)shortWord(label,f,count,pulse)
   else drawText(label,f.word,s.mission,1+.05*pulse,count)
   visible=true
  }
  if(a>=16*f.ms&&f.beat)fx=null
 }
 if(!label)return
 const bad=rejected&&now-rejected.t<2000&&s.phase==='play'
 label.className=bad?'wrong'+(Math.floor((now-rejected.t)/250)%2?'':' strike'):s.phase==='over'&&s.example?'example':''
 if(bad)drawText(label,(s.cfg.mode.startsWith('calculation')?'Incorrect: ':'Invalid: ')+rejected.w)
 else if(!visible)drawText(label,prompt)
}
