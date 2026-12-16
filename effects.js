import {display} from './dictionary.js'
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const segment=t=>t>60?0:Math.min(10,1+Math.floor((60-Math.max(0,t))/6))
let ctx, soundMap={}, muted=localStorage.uwgMute==='1',music='',nextNote=0,notes=0
const playing=new Map()
fetch('audio.json').then(r=>r.json()).then(a=>soundMap=a).catch(()=>{})
export const isMuted=()=>muted
export function toggle(){
 muted=!muted;localStorage.uwgMute=muted?'1':'0'
 if(muted)for(const part of playing.values())part.disconnect()
}
function unlock(){
 if(!window.AudioContext)return
 ctx??=new AudioContext()
 if(ctx.state==='suspended')ctx.resume().catch(()=>{})
}
addEventListener('pointerdown',unlock)
addEventListener('keydown',unlock)
addEventListener('click',e=>{if(e.target.closest('button'))cue('k')},true)
export function cue(key){
 if(!ctx||muted)return
 playing.get(key)?.disconnect()
 const bus=ctx.createGain(),t=ctx.currentTime
 bus.gain.value=soundMap[key]?.[1]??.5
 bus.connect(ctx.destination);playing.set(key,bus)
 const tone=(f,d=.07,lag=0,type='sine',vol=.18,fall=1)=>{
  const osc=ctx.createOscillator(),g=ctx.createGain(),a=t+lag
  osc.type=type;osc.frequency.value=f;osc.frequency.exponentialRampToValueAtTime(f*fall,a+d)
  g.gain.setValueAtTime(0,a);g.gain.linearRampToValueAtTime(vol,a+.004);g.gain.exponentialRampToValueAtTime(.0001,a+d)
  osc.connect(g);g.connect(bus);osc.start(a);osc.stop(a+d)
 }
 const n=Number(key.match(/\d+/)?.[0]||0)
 if(key==='k')tone(850,.06,0,'sine',.2,.5)
 else if(key[0]==='T'&&key!=='Timeout')tone([262,330,392,523,392,330,294,330][notes++%8]*(1+n*.026),.17,0,'triangle',.10)
 else if(key==='Al'||key.startsWith('As'))tone(key==='Al'?1175:680+n*55,.095,0,'triangle',.34,.38)
 else if(key[0]==='K'){tone(320+n*24,.18,0,'triangle',.38,.4);tone(780+n*25,.11,.01)}
 else if(key==='Fail')tone(240,.28,0,'sawtooth',.12,.32)
 else {
  const tune={Mission:[1050,1568],Timeout:[440,370,294,196],RoundStart:[523,523,523,1046],GameStart:[392,523,659,784,1046]}[key]||[]
  tune.forEach((f,i)=>tone(f,.26,i*(key==='RoundStart'?.32:key==='Mission'?.05:.16),'triangle',.24))
 }
}
export function turnMusic(on,t,key){
 const name=on?'T'+segment(t):''
 if(music!==key+name){music=key+name;nextNote=0;notes=0}
 if(on&&performance.now()>nextNote){cue(name);nextNote=performance.now()+380-22*segment(t)}
}
const advances={a:11,b:11,c:10,d:11,e:11,f:6,g:11,h:11,i:4,j:4,k:10,l:4,m:16,n:11,o:12,p:11,q:11,r:7,s:10,t:7,u:11,v:10,w:14,x:10,y:10,z:10,' ':6,'.':6,'-':7}
export function fit(w){
 let width=0,end=0
 for(const [i,c] of [...w].entries()){
  width+=advances[c]||11
  if(width<=438)end=i+1
  if(width>456)return w.slice(0,end)+'...'
 }
 return w
}
const beats=[[],[0],[0,4],[0,3,6],[0,3,4,6],[0,1,3,4,6],[0,1,3,4,5,6],[0,1,3,4,5,6,7],[0,1,2,3,4,5,6,7],[0,1,2,3,4,5,6,7,8]]
const measure=document.createElement('canvas').getContext('2d')
measure.font='25px Arimo, Arial'
let fx,shake,rejected
export function reset(){fx=shake=rejected=null;document.querySelector('main').style.transform=''}
export function fail(w){rejected={t:performance.now(),w:display(w)};cue('Fail')}
export function reveal(e,s,show){
 const word=display(e.w),n=word.length,ms=e.sec*1000/96,slots=beats[n]
 const full=fit(word),trunc=full!==word
 const width=measure.measureText(full).width
 const end=slots?slots.at(-1)*ms:(n-1)*8*ms/n
 const t=performance.now(),num=segment(e.left)
 fx={t,word,n,ms,slots,end,full,trunc,width,num,show,cursor:0,beat:false,delay:n>=10?0:Math.max(7,250-27*Math.max(0,num-1)),mission:s.mission}
 if(n>10&&show&&localStorage.uwgCalm!=='1'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)shake={n,t}
 rejected=null
}
export function drawText(label,raw,mission='',scale=1,origin=false,width=0){
 const w=display(raw),short=fit(w)
 const text=mission&&short.includes(mission)?short.split(mission).map(esc).join('<mark>'+esc(mission)+'</mark>'):esc(short)
 if(label._text!==text){label.innerHTML=text;label._text=text}
 const available=label.parentNode.clientWidth||486
 const base=Math.min(1,available/(width||measure.measureText(short).width||1))
 label.style.transformOrigin=origin?'left center':'center'
 label.style.transform=(origin?'':'translateX(-50%) ')+'scaleX('+base+') scale('+scale+')'
 label.style.position='absolute'
 label.style.left=origin?'calc(50% - '+(Math.min(width,available)/2)+'px)':'50%'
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
   const pulseAge=(a-f.end)/f.ms,local=pulseAge%2
   const pulse=pulseAge>=0&&pulseAge<6&&local<1?(1+Math.cos(Math.floor(local*6)*Math.PI/5))/2:0
   // The well clips overshoot only during the pulse; never shrink the pulse to fit.
   const max=f.width>422&&!f.trunc?Math.max(.05,486/f.width-1):.05
   const partial=f.trunc&&count>f.full.length-3?f.full:f.word.slice(0,count)
   drawText(label,partial,s.mission,1+max*pulse,f.trunc&&count===f.n,count===f.n?f.width:0)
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
