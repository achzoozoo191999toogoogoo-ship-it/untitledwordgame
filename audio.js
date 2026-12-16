import {turns,segment,roundLeft} from './game.js'

const AudioEngine=window.AudioContext||window.webkitAudioContext
let muted=localStorage.uwgMute==='1',ctx,unlocked=false
const playing=new Map(),samples=new Map(),loading=new Map(),pending=new Map()
const manifest=fetch('audio.json').then(r=>r.json())
let nextMusic='',musicTag=''
let rate=1
export function audioRate(value){
 rate=value
 for(const voice of playing.values())voice.playbackRate.value=value||1
 if(!value)stopAll()
}
export const isMuted=()=>muted
export const introDurations=()=>({game:Math.ceil(1000*(samples.get('GameStart')?.duration||2.532)),round:Math.ceil(1000*(samples.get('RoundStart')?.duration||2.428))})

function sample(key){
 if(!loading.has(key)){
  const task=manifest.then(async files=>{
   const res=await fetch(files[key])
   if(!res.ok)throw Error(files[key]+' '+res.status)
   const data=await res.arrayBuffer()
   const buffer=await ctx.decodeAudioData(data)
   samples.set(key,buffer)
   return buffer
  }).catch(err=>{loading.delete(key);console.warn('Sound unavailable:',key,err.message)})
  loading.set(key,task)
 }
 return loading.get(key)
}
async function prepare(){
 if(!AudioEngine)return
 ctx=new AudioEngine()
 const queue=Object.keys(await manifest)
 const worker=async()=>{while(queue.length)await sample(queue.shift())}
 await Promise.all(Array.from({length:5},worker))
}
prepare().catch(err=>console.warn('Audio preload failed:',err.message))

function stop(slot){
 pending.delete(slot)
 const voice=playing.get(slot)
 if(!voice)return
 playing.delete(slot)
 voice.stop()
 voice.disconnect()
}
export function stopAll(){
 for(const slot of [...playing.keys(),...pending.keys()])stop(slot)
 musicTag='';nextMusic=''
}
export function toggle(){
 muted=!muted;localStorage.uwgMute=muted?'1':'0'
 if(muted)stopAll()
}
function unlock(){
 if(!ctx)return
 unlocked=true
 if(ctx.state==='suspended')ctx.resume().catch(()=>{})
}
addEventListener('pointerdown',unlock)
addEventListener('keydown',unlock)
addEventListener('click',e=>{if(e.target.closest('button'))cue('k')},true)

// Reuse each decoded recording, not its one-shot AudioBufferSourceNode.
function start(slot,key,buffer,loop,elapsed){
 const offset=loop?elapsed%buffer.duration:elapsed
 if(offset>=buffer.duration)return
 const voice=ctx.createBufferSource(),gain=ctx.createGain()
 voice.buffer=buffer;voice.loop=loop;voice.playbackRate.value=rate||1
 gain.gain.value=loop?.23:slot==='music'?.48:.58
 voice.connect(gain).connect(ctx.destination)
 playing.set(slot,voice)
 voice.onended=()=>{if(playing.get(slot)===voice)playing.delete(slot);gain.disconnect()}
 voice.start(0,offset)
}
export function cue(key,slot=key,loop=false,elapsed=0){
 if(!ctx||muted||!unlocked||(!rate&&key!=='k'))return
 stop(slot)
 if(samples.has(key))return start(slot,key,samples.get(key),loop,elapsed)
 const token={at:performance.now()}
 pending.set(slot,token)
 sample(key).then(buf=>{
  if(pending.get(slot)!==token)return
  pending.delete(slot)
  if(!buf||muted)return
  const late=(performance.now()-token.at)/1000
  if(slot!=='music'&&slot!=='intro'&&late>.25)return
  start(slot,key,buf,loop,elapsed+(slot==='music'||slot==='intro'?late:0))
 })
}
export function syncMusic(s,now){
 if(!ctx||muted||!unlocked)return
 let track='',tag='',loop=false,elapsed=0
 if(!s||s.phase==='waiting'){
  track='Lobby';tag='Lobby';loop=true
 }else if(s.phase==='play'&&!s.hold){
  if(turns.includes(s.cfg.mode)){
   track='T'+segment(s.turnRemaining??s.cfg.time)
   tag=s.game+'/'+s.round+'/'+s.turn+'/'+s.deadline
   elapsed=Math.max(0,(now-s.turnBegan)/1000)||0
  }else{
   track=roundLeft(s,now)<=10?'QuizFast':'Quiz'
   tag=s.game+'/'+s.round+'/'+track;loop=true
  }
 }
 if(musicTag===tag&&nextMusic===track)return
 stop('music')
 musicTag=tag;nextMusic=track
 if(track)cue(track,'music',loop,elapsed)
}
