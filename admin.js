import {lex,norm,has,hasStandard} from './dictionary.js'
import {restoreBiology,installBiology} from './biology.js'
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

const storageKey='uwgSignedWords1'
const maxSize=300000
let version=0,latest=null,loaded=false,onChange
let custom=new Map()
export const entries=()=>Array.from(custom.values())
export const snapshot=()=>latest
const lists=new Map()
function append(list,word){
 if(!lists.has(list))lists.set(list,list.length)
 list.push(word)
}
const validWord=word=>word.length<=1500&&/^[a-z0-9]+(?: [a-z0-9]+)*$/.test(word)
function validate(rows,restoring=false){
 const next=new Map()
 for(const {word,topic,definition} of rows){
  if(typeof word!=='string'||norm(word)!==word||!validWord(word))throw Error('Use English letters, numbers and spaces only (up to 1,500 characters).')
  if(typeof topic!=='string'||!topic.trim()||topic.length>48||/[<>\u0000-\u001f]/.test(topic)||Object.hasOwn(Object.prototype,topic))throw Error('Invalid topic.')
  if(typeof definition!=='string'||definition.length>500)throw Error('Definition is too long.')
  if(!custom.has(word)&&has(word)){
   if(restoring)continue
   throw Error(word+' is already in the built-in dictionary.')
  }
  next.set(word,{word,topic:norm(topic)==='plants'?'Biology':topic,definition})
 }
 return next
}
// Only remove the tails we appended; never rebuild the large bundled indexes.
function install(next){
 for(const [list,length] of lists)list.length=length
 lists.clear()
 for(const {word,topic,definition} of custom.values()){
  if(norm(topic)==='extra words')lex.base.delete(word)
  lex.tags.delete(word)
  if(definition)delete lex.defs[word]
  if(!lex.topics[topic]?.length)delete lex.topics[topic]
 }
 custom=next
 for(const {word,topic,definition} of custom.values()){
  append(lex.keys,word)
  const main=norm(topic)==='extra words'
  if(main)lex.base.add(word)
  else{
   append(lex.topics[topic]??=[],word)
   lex.tags.set(word,[topic])
  }
  if(definition)lex.defs[word]=[definition]
  if(word.includes(' '))continue
  const first=word[0],index=lex.index[main?0:1]
  append(index[first]??=[],word)
  append(index['-'+word.at(-1)]??=[],word)
  if(/^[a-z]+$/.test(word))append(lex.roundWords[word.length]??=[],word)
  if(/^[a-z]{3,12}$/.test(word))append(lex.targets[first]??=[],word)
 }
}
function apply(packet,data,next,editing){
 if(data.version<=version)return false
 try{localStorage.setItem(storageKey,JSON.stringify(packet))}
 catch{if(editing)throw Error('Browser storage is full.')}
 latest=packet
 version=data.version
 if(loaded)install(next)
 onChange?.()
 return true
}
export async function importWords(file,topic,progress){
 if(!unlocked())throw Error('Admin access required.')
 if(!loaded)throw Error('Dictionary is still loading.')
 if(!/\.uwgdxe$/i.test(file.name))throw Error('Choose a .uwgdxe file.')
 if(file.size>2*1024*1024){
  if(norm(topic)!=='biology')throw Error('For a large Biology pack, choose the Biology topic.')
  return {...await installBiology(file,hasStandard,progress),invalid:0,local:true}
 }
 let content
 try{content=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())}
 catch{throw Error('Cannot read file. Use UTF-8 plain text.')}
 const words=new Set()
 let duplicates=0,invalid=0,firstInvalid=0,line=0
 for(const raw of content.split(/\r\n?|\n/)){
  line++
  const word=norm(raw)
  if(!word)continue
  if(!validWord(word)){invalid++;firstInvalid||=line;continue}
  if(words.has(word)||has(word)){duplicates++;continue}
  words.add(word)
 }
 if(!words.size&&!duplicates&&!invalid)throw Error('The file contains no words.')
 // Sign and install once, so a rejected upload never leaves a partial dictionary.
 if(words.size)await editWords([...words],topic,'')
 return {added:words.size,duplicates,invalid,firstInvalid}
}
export async function editWords(words,topic,definition,remove=false){
 if(!loaded)throw Error('Dictionary is still loading.')
 const next=new Map(custom)
 if(!words.length)throw Error('Enter at least one word.')
 for(const word of words){
  if(remove)next.delete(word)
  else next.set(word,{word,topic,definition})
 }
 const data={kind:'dictionary',version:Math.max(Date.now(),version+1),rows:Array.from(next.values())}
 if(JSON.stringify(data).length>maxSize)throw Error('Custom dictionary is full.')
 const checked=validate(data.rows)
 const packet=await sign(data)
 if(!apply(packet,data,checked,true))throw Error('Dictionary changed. Please retry.')
}
export async function acceptWords(packet){
 if(!packet||packet.signature===latest?.signature)return
 const data=await verify(packet,maxSize)
 if(data?.kind!=='dictionary'||!Number.isSafeInteger(data.version)||data.version<=version||!Array.isArray(data.rows))return
 let next
 try{if(loaded)next=validate(data.rows,true)}catch{return}
 apply(packet,data,next,false)
}
export async function startWords(change){
 loaded=true
 if(latest)install(validate(JSON.parse(latest.payload).rows,true))
 onChange=change
 addEventListener('storage',e=>{
  if(e.key===storageKey&&e.newValue){
   try{acceptWords(JSON.parse(e.newValue))}catch{}
  }
 })
 try{await acceptWords(JSON.parse(localStorage.getItem(storageKey)))}catch{}
 try{await restoreBiology()}catch(err){console.warn('Biology pack unavailable',err)}
 change()
 fetch('uwg-words.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(acceptWords).catch(()=>{})
}
