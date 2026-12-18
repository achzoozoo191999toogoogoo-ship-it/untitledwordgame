import {lex,norm,has,hasStandard} from './dictionary.js'
import {restoreBiology} from './biology.js'
import {localData} from './storage.js'

const publicKey='MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEBuSXyBZuCslFLaCBnwRR+7XCuIPFLO3RSdXPPL5Tj5p6PXjJMXJw0iO3YwnKml9z4pgq/5mo3sOGq0SM6q34Iw=='
const curve={name:'ECDSA',namedCurve:'P-256'}
const algorithm={name:'ECDSA',hash:'SHA-256'}
const bytes=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
const encode=s=>new TextEncoder().encode(s)
const verifier=crypto.subtle.importKey('spki',bytes(publicKey),curve,false,['verify'])
const accessKey='uwg-admin-access-v1'
let signer,sequence=0,revision=0
export const unlocked=()=>!!signer
export async function lock(){
 signer=null
 revision++
 try{await localData(accessKey,null)}finally{
  try{localStorage.setItem('uwgAdminLock',crypto.randomUUID())}catch{}
 }
}
export function onRemoteLock(refresh){
 addEventListener('storage',event=>{
  if(event.key!=='uwgAdminLock'&&event.key!==null)return
  revision++
  if(!signer)return
  signer=null
  refresh()
 })
}

// Challenge both newly imported and restored keys. A saved flag cannot unlock Admin.
async function checkedSigner(key){
 if(key.type!=='private'||key.extractable)throw Error()
 const challenge=crypto.getRandomValues(new Uint8Array(32))
 const proof=await crypto.subtle.sign(algorithm,key,challenge)
 if(!await crypto.subtle.verify(algorithm,await verifier,proof,challenge))throw Error()
 return key
}
export async function restoreAccess(profile){
 const attempt=++revision
 signer=null
 try{
  const saved=await localData(accessKey)
  if(!saved||saved.profile!==profile)return
  const key=await checkedSigner(saved.key)
  if(attempt===revision)signer=key
 }catch{} // Storage unavailable, malformed record, or the owner key changed.
}
async function readKey(file){
 if(!file||file.size>1024)throw Error('Invalid admin key.')
 try{
  const key=await crypto.subtle.importKey('pkcs8',await file.arrayBuffer(),curve,false,['sign'])
  return await checkedSigner(key)
 }catch{throw Error('Invalid admin key.')}
}
export async function unlock(file,remember,profile){
 if(!/\.uwgkey$/i.test(file?.name||''))throw Error('Choose a .uwgkey file.')
 const attempt=++revision
 const key=await readKey(file)
 if(attempt!==revision)throw Error('Admin access changed. Try again.')
 let saved=false
 try{
  await localData(accessKey,remember?{profile,key}:null)
  saved=remember
 }catch{} // Still allow this tab to use a verified key in private browsing.
 if(attempt!==revision)throw Error('Admin access changed. Try again.')
 signer=key
 if(loaded&&pendingLegacy.size)refreshWords().catch(()=>{})
 return saved
}
export async function ownerCertificate(identity,file){
 return sign({kind:'uwg-gm-v1',identity},signer||await readKey(file))
}
async function sign(data,key=signer){
 if(!key)throw Error('Admin access required.')
 const payload=JSON.stringify(data)
 const proof=await crypto.subtle.sign(algorithm,key,encode(payload))
 return {payload,signature:btoa(String.fromCharCode(...new Uint8Array(proof)))}
}
async function verify(packet,limit){
 if(typeof packet?.payload!=='string'||packet.payload.length>limit||typeof packet.signature!=='string'||packet.signature.length!==88)return
 try{
  if(await crypto.subtle.verify(algorithm,await verifier,bytes(packet.signature),encode(packet.payload)))return JSON.parse(packet.payload)
 }catch{return}
}

// Bind every command to one connection in one particular room, never a display name.
export function command(room,actor,action,target){
 return sign({kind:'room',room,actor,action,target,seq:++sequence})
}
export function signAnnouncement(message,version){
 return sign({kind:'uwg-announcement-v1',message,version})
}
const received=new WeakMap()
export async function checkCommand(packet,room,player){
 const cmd=await verify(packet,1024)
 if(cmd?.kind!=='room'||cmd.room!==room||cmd.actor!==player.id||!Number.isSafeInteger(cmd.seq)||cmd.seq<=(received.get(player)||0))return
 received.set(player,cmd.seq)
 return cmd
}

const endpoint='https://uwg-rankings.russet-sugar-9640.chatgpt.site/dictionary'
const live=location.origin==='https://fleroxatin.github.io'
const cachePrefix='uwg-dictionary-v2:'
const additions=new Map(),pendingLegacy=new Map(),tails=new Map()
let version=0,loaded=false,queue=Promise.resolve(),notify
export const entries=()=>Array.from(additions.values())
export const wordVersion=()=>version
export const pendingWords=()=>pendingLegacy.size
const validWord=w=>typeof w==='string'&&w.length<=1500&&/^[a-z0-9]+(?: [a-z0-9]+)*$/.test(w)
function rowFor(word,topic,definition){
 if(!validWord(word))throw Error('Use English letters, numbers and spaces only (up to 1,500 characters).')
 if(typeof topic!=='string'||topic.length>48||/[<>\u0000-\u001f]/.test(topic)||Object.hasOwn(Object.prototype,topic))throw Error('Invalid topic.')
 if(typeof definition!=='string'||definition.length>500)throw Error('Definition is too long.')
 const tag=norm(topic)
 return [word,['','custom','extra words'].includes(tag)?'':tag==='plants'?'Biology':topic.trim(),definition]
}
function append(list,w){
 if(!tails.has(list))tails.set(list,list.length)
 list.push(w)
}
// All published words enter the same main indexes, even when they also have a topic.
function indexWord({word:w,topic,definition}){
 lex.base.add(w)
 append(lex.keys,w)
 if(topic){
  append(lex.topics[topic]??=[],w)
  lex.tags.set(w,[topic])
 }
 if(definition)lex.defs[w]=[definition]
 if(w.includes(' '))return
 const first=w[0],last='-'+w.at(-1),index=lex.index[0]
 append(index[first]??=[],w)
 append(index[last]??=[],w)
 if(/^[a-z]+$/.test(w)){
  append(lex.roundWords[w.length]??=[],w)
  if(w.length>=3&&w.length<=12)append(lex.targets[first]??=[],w)
 }
}
function merge(rows){
 // Pure inserts append in place. Only an edit or deletion rebuilds the added tails.
 const rebuild=rows.some(([w])=>additions.has(w))
 if(rebuild){
  for(const [list,length] of tails)list.length=length
  tails.clear()
  for(const {word,topic,definition} of additions.values()){
   lex.base.delete(word)
   lex.tags.delete(word)
   if(definition)delete lex.defs[word]
   if(topic&&!lex.topics[topic]?.length)delete lex.topics[topic]
  }
 }
 for(const [word,topic,definition] of rows){
  pendingLegacy.delete(word)
  if(hasStandard(word))continue
  if(topic===undefined){additions.delete(word);continue}
  const entry={word,topic,definition}
  additions.set(word,entry)
  if(!rebuild)indexWord(entry)
 }
 if(rebuild)for(const entry of additions.values())indexWord(entry)
}
function serial(task){
 const run=queue.then(task)
 queue=run.catch(()=>{})
 return run
}
async function applyPacket(packet,cache){
 const data=await verify(packet,131072)
 if(data?.kind!=='uwg-dictionary-v2'||data.version!==version+1||!Array.isArray(data.rows))throw Error('Invalid dictionary update.')
 const rows=data.rows.map(row=>row.length===1&&validWord(row[0])?row:rowFor(...row))
 merge(rows)
 version=data.version
 if(cache)await localData(cachePrefix+version,packet).catch(()=>{})
}
async function request(packet){
 const res=await fetch(endpoint+(packet?'':'?after='+version),{
  method:packet?'POST':'GET',body:packet?JSON.stringify(packet):undefined,
  cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)
 })
 if(res.status===409)throw Error('Dictionary changed. Refresh and retry.')
 if(!res.ok)throw Error('Dictionary service unavailable. Please retry.')
 return res.json()
}
async function pull(){
 if(!live)return
 let more
 do{
  const page=await request()
  for(const packet of page.packets)await applyPacket(packet,true)
  more=page.more&&page.packets.length
 }while(more)
}
// Bound each signed transfer, not the size of the dictionary.
async function publish(rows,progress){
 let batch=[],size=0,added=0
 async function flush(){
  if(!batch.length)return
  const packet=await sign({kind:'uwg-dictionary-v2',version:version+1,rows:batch})
  if(live){
   const result=await request(packet)
   if(result.version!==version+1)throw Error('Unexpected dictionary revision.')
  }
  await applyPacket(packet,true)
  added+=batch.length
  progress?.(added)
  batch=[];size=0
 }
 try{
  for(const row of rows){
   const len=JSON.stringify(row).length+1
   if(size+len>125000)await flush()
   batch.push(row);size+=len
  }
  await flush()
 }catch(err){
  if(added)throw Error(added.toLocaleString('en-US')+' saved before the interruption. Retry to continue. '+err.message)
  throw err
 }
}
async function updateWords(task){
 return serial(async()=>{
  const old=version
  try{
   await pull()
   if(unlocked()&&pendingLegacy.size)await publish(pendingLegacy.values())
   if(task)return await task()
  }finally{if(version!==old)notify?.(version)}
 })
}
export function refreshWords(){
 if(!loaded)return Promise.resolve()
 return updateWords()
}
export async function editWords(words,topic,definition,remove=false){
 if(!unlocked())throw Error('Admin access required.')
 if(!loaded)throw Error('Dictionary is still loading.')
 if(!words.length)throw Error('Enter at least one word.')
 return updateWords(async()=>{
  const rows=[...new Set(words)].map(word=>{
   if(!additions.has(word)&&(remove||has(word)))throw Error(word+' is already in the original dictionary.')
   return remove?[word]:rowFor(word,topic,definition)
  })
  await publish(rows)
 })
}
export async function importWords(file,topic,progress){
 if(!unlocked())throw Error('Admin access required.')
 if(!loaded)throw Error('Dictionary is still loading.')
 if(!/\.uwgdxe$/i.test(file.name))throw Error('Choose a .uwgdxe file.')
 return updateWords(async()=>{
  const seen=new Set()
  let added=0,duplicates=0,invalid=0,firstInvalid=0,line=0,tail=''
  function* rows(){for(const w of seen)yield rowFor(w,topic,'')}
  const reader=file.stream().pipeThrough(new TextDecoderStream('utf-8',{fatal:true})).getReader()
  try{
   while(true){
    const {done,value}=await reader.read()
    const lines=(tail+(value||'')).split('\n')
    if(!done)tail=lines.pop()
    for(const raw of lines){
     line++
     const word=norm(raw)
     if(!word)continue
     if(!validWord(word)){invalid++;firstInvalid||=line;continue}
     if(seen.has(word)||hasStandard(word)){duplicates++;continue}
     seen.add(word)
    }
    if(seen.size&&(done||seen.size>=10000)){
     await publish(rows(),n=>progress?.(added+n))
     added+=seen.size
     seen.clear()
    }
    if(done)break
   }
  }catch(err){
   if(added)throw Error('Earlier batches were saved. Reimport to skip duplicates. '+err.message)
   throw err
  }finally{await reader.cancel().catch(()=>{})}
  if(!added&&!duplicates&&!invalid)throw Error('The file contains no words.')
  return {added,duplicates,invalid,firstInvalid}
 })
}
export async function startWords(change){
 notify=change
 // Read the old signed snapshots without deleting the user's original backup.
 let local
 try{local=JSON.parse(localStorage.uwgSignedWords1)}catch{}
 const legacy=await verify(local,Infinity)
 if(legacy?.kind==='dictionary'&&Array.isArray(legacy.rows)){
  const rows=legacy.rows.filter(r=>!hasStandard(r.word)).map(r=>rowFor(r.word,r.topic,r.definition))
  merge(rows)
  for(const item of additions.values())pendingLegacy.set(item.word,[item.word,item.topic,item.definition])
 }
 try{
  while(true){
   const packet=await localData(cachePrefix+(version+1))
   if(!packet)break
   await applyPacket(packet,false)
  }
 }catch{} // Re-fetch missing or invalid cache entries from the verified feed.
 try{await updateWords()}catch(err){console.warn('Dictionary update pending:',err.message)}
 try{await restoreBiology()}catch(err){console.warn('Biology pack unavailable',err)}
 loaded=true
 const refresh=()=>{if(!document.hidden)refreshWords().catch(()=>{})}
 addEventListener('online',refresh)
 document.addEventListener('visibilitychange',refresh)
 if(live)setInterval(refresh,60000)
}
