import {display} from './dictionary.js'
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
import {cue} from './audio.js'
import {segment} from './game.js'
// Each slot represents one of the first eight ticks of a 96-tick turn.
const beats=[[],[0],[0,4],[0,3,6],[0,3,4,6],[0,1,3,4,6],[0,1,3,4,5,6],[0,1,3,4,5,6,7],[0,1,2,3,4,5,6,7]]
let fx,shake,rejected
export function reset(){fx=shake=rejected=null;document.querySelector('main').style.transform=''}
export function fail(w){rejected={t:performance.now(),w:display(w)};cue('Fail')}
export function reveal(e,s,show){
 const word=display(e.w),n=word.length,ms=e.sec*1000/96,slots=beats[n]
 const beatAt=8*ms
 const t=performance.now(),num=segment(e.left)
 fx={t,word,n,ms,slots,beatAt,num,show,cursor:0,beat:false,mission:s.mission}
 if(n>=10&&show&&localStorage.uwgCalm!=='1'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)shake={n,t}
 rejected=null
}
// Only the first eight word lengths have fixed-width letter slots.
function shortWord(label,f,count){
 if(label._fx!==f){
  label._fx=f;label._text=null
  label.innerHTML=[...f.word].map(c=>'<span class="glyph'+(c===f.mission?' hitMission':'')+'">'+esc(c)+'</span>').join('')
 }
 for(let i=0;i<count;i++)label.children[i].classList.add('shown')
}
export function drawText(label,raw,mission='',size=20,count=Infinity){
 // Keep the whole typed prefix in the DOM. Native ellipsis is recalculated at each beat size.
 const word=display(raw).slice(0,count)
 const text=mission&&word.includes(mission)?word.split(mission).map(esc).join('<mark>'+esc(mission)+'</mark>'):esc(word)
 if(label._text!==text){label._fx=null;label.innerHTML=text;label._text=text}
 label.style.fontSize=size+'px'
}
export function frame(now,label,prompt,s){
 if(shake){
  const elapsed=Math.max(0,now-shake.t)
  const y=shake.n*.7**Math.floor(elapsed/100)
  if(y<1)shake=null
  document.querySelector('main').style.transform=shake&&elapsed%100<50?'translateY('+Math.min(y,innerHeight*.2)+'px)':''
 }
 let visible=false
 if(fx){
  const f=fx,a=now-f.t
  const count=f.slots?f.slots.filter(x=>x*f.ms<=a).length:Math.min(f.n,1+Math.floor(a*f.n/f.beatAt))
  if(f.cursor<count){
   const piece=f.word.slice(f.cursor,count)
   cue(f.n>=10?'Al':'As'+f.num)
   if(f.mission&&piece.includes(f.mission))cue('Mission')
   f.cursor=count
  }
  if(!f.beat&&a>=f.beatAt){cue('K'+f.num);f.beat=true}
  if(label&&f.show&&a<16*f.ms&&s.phase==='play'){
   const pulseAge=(a-f.beatAt)/f.ms,local=pulseAge%2
   const size=pulseAge>=0&&pulseAge<6&&local<1?20+(1+Math.cos(local*Math.PI))/2:20
   if(f.slots){
    shortWord(label,f,count)
    label.style.fontSize=size+'px'
   }else drawText(label,f.word,s.mission,size,count)
   visible=true
  }
  if(a>=16*f.ms&&f.beat)fx=null
 }
 if(!label)return
 const bad=rejected&&now-rejected.t<2000&&s.phase==='play'
 label.className=bad?'wrong'+(Math.floor((now-rejected.t)/250)%2?'':' strike'):s.phase==='over'&&s.example?'example':visible&&fx?.slots&&!fx.beat?'beforeBeat':''
 if(bad)drawText(label,(s.cfg.mode.startsWith('calculation')?'Incorrect: ':'Invalid: ')+rejected.w)
 else if(!visible)drawText(label,prompt)
}
