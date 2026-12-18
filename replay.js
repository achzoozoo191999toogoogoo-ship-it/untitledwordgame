import {localData} from './storage.js'
import {modes} from './game.js'
import {esc} from './effects.js'

const format='UWG-Replay/1'
const stateKeys='phase round mission turn artist topic prompt req letter example letters chain end pauseUntil turnRemaining turnBegan turnLen turnLeft deadline hold'.split(' ')
const playerKeys='id name bot spec gm xp color points lost wpm done tiles hp req problem team'.split(' ')
const eventKeys='type id w t no score left sec mission'.split(' ')
const cfgKeys='title mode time rounds mission multi fixed double capacity'.split(' ')
const validMission=m=>text(m,64)||(Array.isArray(m)&&m.length===3&&m.every(t=>text(t,64)&&t.length))
const select=(obj,keys)=>Object.fromEntries(keys.filter(k=>obj[k]!=null).map(k=>[k,obj[k]]))
let tape,previous,latest
const restored=localData('latestReplay').then(file=>{if(!latest&&file?.format===format)latest=file}).catch(()=>{})

export function discard(){tape=null;previous=null}
export function record(s,e,time,viewer,pictures={}){
 if(e.type==='GameStart'){
  tape={format,start:time,viewer,pictures:{...pictures},cfg:select(s.cfg,cfgKeys),header:s.header,events:[]}
  previous=new Map()
 }
 if(!tape||e.type==='chat')return
 if(e.type==='stopped'||s.phase==='waiting')return discard()
 // Keep only changes to visible gameplay, not room credentials, chat, keys or solution tables.
 const delta={}
 const set=(k,v)=>{
  const json=JSON.stringify(v??null)
  if(previous.get(k)===json)return
  previous.set(k,json)
  delta[k]=JSON.parse(json)
 }
 for(const key of stateKeys)set(key,s[key])
 set('players',s.players.map(p=>({...select(p,playerKeys),rain:p.rain||[],last:p.last?{w:p.last.w}:null})))
 set('board',s.phase==='start'?null:s.board)
 const at=Math.max(time-tape.start,tape.events.at(-1)?.[0]||0)
 tape.events.push([at,select(e,eventKeys),delta])
 if(e.type==='results'){
  latest=tape
  discard()
  localData('latestReplay',latest).catch(()=>{})
 }
}
export function recordStroke(line,time){
 if(tape)tape.events.push([Math.max(time-tape.start,tape.events.at(-1)?.[0]||0),{type:'line'},line])
}
export const hasReplay=()=>!!latest
export const duration=file=>file.events.at(-1)[0]
export function elapsed(ms){
 const seconds=Math.max(0,Math.floor(ms/1000))
 return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
}
export function download(file=latest){
 if(!file)return
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}))
 a.download='UWG-'+file.cfg.mode+'-'+new Date(file.start).toISOString().replace(/[:.]/g,'-')+'.uwgreplay'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}

const text=(v,n=1500)=>typeof v==='string'&&v.length<=n
const number=v=>Number.isFinite(v)&&v>=0&&v<=Number.MAX_SAFE_INTEGER
const color=c=>typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c)
const check=test=>{if(!test)throw Error('Invalid or incomplete UWG replay.')}
function checkBoard(mode,b){
 if(b==null)return
 if(mode==='panel_flip'){
  check(Array.isArray(b)&&b.length===50&&b.every(c=>text(c.w)&&(!c.color||color(c.color))))
 }else if(mode==='calculation_crossword'){
  check(Array.isArray(b.grid)&&b.grid.length===64&&b.grid.every(x=>text(x,2)))
  check(Array.isArray(b.clues)&&b.clues.length<=128&&b.clues.every(c=>['Across','Down'].includes(c.dir)&&text(c.text,100)&&Array.isArray(c.cells)&&c.cells.every(Number.isInteger)))
 }else check(false)
}
const kinds=['GameStart','RoundStart','play','Fail','Timeout','word','turn','hint','rain','over','results','settings','line']
export function validate(file){
 check(file?.format===format&&number(file.start)&&file.start<8e15&&text(file.viewer,60))
 const c=file.cfg
 check(text(c.mode,50)&&Object.hasOwn(modes,c.mode)&&text(c.title,60)&&Number.isInteger(c.time)&&c.time>0&&c.time<=300)
 check(Number.isInteger(c.capacity)&&c.capacity>=2&&c.capacity<=10)
 check(Number.isSafeInteger(c.rounds)&&c.rounds>0)
 check(file.header===''||(text(file.header,1500)&&/^[a-z]+$/.test(file.header)&&c.rounds===file.header.length))
 check(Array.isArray(file.events)&&file.events.length>2&&file.events.length<=500000)
 check(file.events[0][0]===0&&file.events[0][1].type==='GameStart'&&file.events.at(-1)[1].type==='results')
 let last=0,phase,board,strokes=0
 const state={}
 for(const [at,e,d] of file.events){
  check(number(at)&&at>=last&&kinds.includes(e.type))
  last=at
  if(e.type==='line'){
   check(c.mode==='drawing_quiz'&&phase==='play')
   if(d==null)strokes=0
   else check(++strokes<=9000&&Array.isArray(d)&&d.length===6&&d.slice(0,4).every(Number.isFinite)&&color(d[4])&&number(d[5])&&d[5]<=25)
   continue
  }
  if(e.mission!=null)check(validMission(e.mission))
  if(e.type==='Fail'||e.type==='word')check(text(e.w)&&text(e.id,60))
  if(e.type==='word')check(number(e.t)&&number(e.no)&&number(e.score)&&number(e.left)&&number(e.sec)&&e.sec>0&&e.sec<=15)
  check(d&&typeof d==='object'&&!Array.isArray(d))
  for(const [k,v] of Object.entries(d)){
   if(k==='board'){checkBoard(c.mode,v);board=v;continue}
   if(k==='players'){
    check(Array.isArray(v)&&v.length&&v.length<=10)
    for(const p of v){
     check(p.team==null||['Solo','A','B','C','D'].includes(p.team))
     check(text(p.id,60)&&/^[a-z0-9-]+$/i.test(p.id)&&text(p.name,30)&&color(p.color))
     check(number(p.xp)&&number(p.points)&&number(p.wpm)&&number(p.done))
     for(const x of [p.hp,p.tiles,p.bot])check(x==null||number(x))
     for(const x of [p.req,p.problem,p.last?.w])check(x==null||text(x))
     check(Array.isArray(p.rain)&&p.rain.length<=100&&p.rain.every(r=>text(r.w)&&[r.id,r.x,r.t,r.end].every(number)))
    }
    continue
   }
   check(stateKeys.includes(k))
   state[k]=v
   if(k==='mission'){check(v==null||validMission(v));continue}
   if(v!=null)check(['turn','artist','topic','prompt','req','letter','example','letters','phase'].includes(k)?text(v):number(v))
  }
  if(e.type==='GameStart')check(d.players&&d.phase==='start')
  if(e.type==='RoundStart')strokes=0
  phase=state.phase
  check(['start','intro','play','over','results'].includes(phase))
  if(phase==='play'){
   check(Number.isInteger(state.round)&&state.round>=1&&state.round<=c.rounds)
   check(file.header?state.letter===file.header[state.round-1]:text(state.letter,1)&&/^[a-z]$/.test(state.letter))
   check(text(state.req)&&text(state.prompt)&&text(state.letters))
  }
  if(phase==='play'&&['calculation_crossword','panel_flip'].includes(c.mode))check(board)
 }
 check(phase==='results'&&last>0)
 return file
}

// A replay only drives the renderer. It never constructs a Match or joins a room.
export function timeline(file){
 const player={file,time:0,index:0,paused:false,speed:1,stamp:performance.now()}
 const rewind=()=>{
  player.index=0
  player.state={cfg:file.cfg,header:file.header,game:'replay',history:[],strokes:[],chat:[]}
  player.effect=null;player.introAt=0
 }
 rewind()
 player.advance=(ms,render)=>{
  player.time=Math.min(duration(file),Math.max(0,ms))
  while(player.index<file.events.length){
   const [at,e,delta]=file.events[player.index]
   if(at>player.time)break
   player.index++
   const s=player.state
   if(e.type==='line'){
    if(delta)s.strokes.push(delta);else s.strokes=[]
   }else{
    Object.assign(s,delta)
    if(e.type==='GameStart'||e.type==='RoundStart')player.introAt=at
    if(e.type==='RoundStart'){s.history=[];s.strokes=[];s.last=null;player.effect=null}
    if(e.type==='word'){
     s.last=e;s.history.unshift(e);s.history.length=Math.min(50,s.history.length)
    }
    if(e.type==='word'||e.type==='Fail'||e.type==='RoundStart'||e.type==='Timeout'){
     const who=s.players.find(p=>p.id===e.id)
     const text=e.type==='word'?e.w+' (+'+e.score+' XP)':e.type==='Fail'?'Invalid: '+e.w:e.type==='Timeout'?'Time out':'Round '+s.round
     s.chat.push({at:file.start+at,name:who?.name||'Replay',text,system:e.type!=='word'})
     if(s.chat.length>50)s.chat.shift()
    }
    if(e.type==='word'||e.type==='Fail')player.effect={at,e}
    if(e.type==='over')player.effect=null
   }
   if(render)render(e,at)
  }
  if(player.time===duration(file))player.paused=true
 }
 player.seek=ms=>{rewind();player.advance(ms);player.stamp=performance.now()}
 return player
}
export async function library({popup,icon},play){
 await restored
 const detail=latest?'<article><strong>'+esc(latest.cfg.title)+'</strong><small>'+esc(modes[latest.cfg.mode])+' · '+new Date(latest.start).toLocaleString('en-US')+' · '+elapsed(duration(latest))+'</small><div><button class="green" id="playLast">'+icon('Play')+'Watch</button><button id="saveLast">'+icon('Download')+'Download</button></div></article>':'<p>No completed games on this device.</p>'
 popup('Replay','<section id="library">'+detail+'<input hidden id="replayFile" type="file" accept=".uwgreplay,.json"><button class="blue" id="openReplay">'+icon('Upload')+'Open replay file</button><button data-act="history">'+icon('History')+'Game history</button><p role="alert"></p></section>')
 const root=document.querySelector('#library'),input=root.querySelector('input')
 if(latest){
  root.querySelector('#playLast').onclick=()=>play(latest)
  root.querySelector('#saveLast').onclick=()=>download()
 }
 root.querySelector('#openReplay').onclick=()=>input.click()
 input.onchange=async()=>{
  const file=input.files[0]
  if(!file)return
  try{
   check(file.size<=64*1024*1024)
   const match=validate(JSON.parse(await file.text()))
   if(root.isConnected&&root.closest('dialog').open)play(match)
  }catch{root.querySelector('[role=alert]').textContent='Cannot open this replay. Choose a complete UWG replay file (up to 64 MB).'}
  input.value=''
 }
}
