export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
import {cue} from './audio.js'
import {segment,missions} from './game.js'
// Each slot represents one of the first eight ticks of a 96-tick turn.
const beats=[[],[0],[0,4],[0,3,6],[0,3,4,6],[0,1,3,4,6],[0,1,3,4,5,6],[0,1,3,4,5,6,7],[0,1,2,3,4,5,6,7]]
beats[9]=Array.from({length:9},(_,i)=>i*8/9)
let fx,shake,rejected
function setShake(px){
 const shell=document.querySelector('#shell')
 if(px)shell.style.setProperty('--shake-y',px+'px')
 else shell.style.removeProperty('--shake-y')
}
export function reset(){fx=shake=rejected=null;setShake(0)}
export function fail(w,t=performance.now()){rejected={t,w};cue('Fail')}
function missionMarks(word,mission){
 const marks=new Uint8Array(word.length)
 for(const m of missions(mission)){
  if(!m||typeof m!=='string')continue
  for(let i=word.indexOf(m);i>=0;i=word.indexOf(m,i+m.length)){
   for(let j=i;j<i+m.length;j++)marks[j]|=1
   marks[i+m.length-1]|=2
  }
 }
 return marks
}
export function reveal(e,s,show,t=performance.now()){
 const word=e.w,n=word.length,ms=e.sec*1000/96,slots=beats[n]
 const beatAt=8*ms
 const num=segment(e.left)
 fx={t,word,n,ms,slots,beatAt,num,show,cursor:0,beat:false,mission:missionMarks(word,e.mission??s.mission)}
 if(n>=10&&show&&localStorage.uwgCalm!=='1'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)shake={n,t}
 rejected=null
}
// Short words keep separate letter slots through the beat.
function shortWord(label,f,count,age){
 if(label._fx!==f){
  label._fx=f;label._text=null
  label.innerHTML=[...f.word].map((c,i)=>'<span class="glyph'+(f.mission[i]?' hitMission':'')+'">'+esc(c)+'</span>').join('')
 }
 for(let i=0;i<count;i++){
  const glyph=label.children[i]
  if(glyph.classList.contains('shown'))continue
  glyph.style.animationDelay=-Math.min(100,age-f.slots[i]*f.ms)+'ms'
  glyph.classList.add('shown')
 }
}
export function drawText(label,raw,mission='',size=20,count=Infinity){
 // Keep the whole typed prefix in the DOM. Native ellipsis is recalculated at each beat size.
 const word=raw.slice(0,count)
 let text=''
 if(!mission)text=esc(word)
 else{
  const marks=mission instanceof Uint8Array?mission:missionMarks(word,mission)
  for(let i=0;i<word.length;){
   const hit=!!marks[i],start=i++
   while(i<word.length&&!!marks[i]===hit)i++
   const run=esc(word.slice(start,i))
   text+=hit?'<mark>'+run+'</mark>':run
  }
 }
 if(label._text!==text){label._fx=null;label.innerHTML=text;label._text=text}
 label.style.fontSize=size+'px'
}
export function frame(now,label,prompt,s){
 if(shake){
  const elapsed=Math.max(0,now-shake.t)
  const y=shake.n*.7**Math.floor(elapsed/100)
  if(y<1)shake=null
  setShake(shake&&elapsed%100<50?Math.min(y,innerHeight*.2):0)
 }
 let visible=false
 if(fx){
  const f=fx,a=now-f.t
  const count=f.slots?f.slots.filter(x=>x*f.ms<=a).length:Math.min(f.n,1+Math.floor(a*f.n/f.beatAt))
  if(f.cursor<count){
   cue(f.n>=10?'Al':'As'+f.num)
   for(let i=f.cursor;i<count;i++)if(f.mission[i]&2)cue('Mission')
   f.cursor=count
  }
  if(!f.beat&&a>=f.beatAt){cue('K'+f.num);f.beat=true}
  if(label&&f.show&&a<16*f.ms&&s.phase==='play'){
   const pulseAge=(a-f.beatAt)/f.ms,local=pulseAge%2
   const size=pulseAge>=0&&pulseAge<6&&local<1?20+(1+Math.cos(local*Math.PI))/2:20
   if(f.slots){
    shortWord(label,f,count,a)
    label.style.fontSize=size+'px'
   }else{
    // Only words that fit at rest can pulse into the 5px side padding.
    if(f.beat&&f.fits==null){
     drawText(label,f.word,f.mission)
     f.fits=label.scrollWidth<=label.clientWidth
    }
    drawText(label,f.word,f.mission,size,count)
   }
   visible=true
  }
  if(a>=16*f.ms&&f.beat)fx=null
 }
 if(!label)return
 const bad=rejected&&now-rejected.t<2000&&s.phase==='play'
 let state=''
 if(bad)state='wrong'+(Math.floor((now-rejected.t)/250)%2?'':' strike')
 else if(s.phase==='over'&&s.example)state='example'
 else if(visible&&fx.slots&&!fx.beat)state='beforeBeat'
 else if(visible&&fx.fits)state='fullBeat'
 label.className=state
 if(bad)drawText(label,(s.cfg.mode.startsWith('calculation')?'Incorrect: ':'Invalid: ')+rejected.w)
 else if(!visible)drawText(label,prompt)
}
