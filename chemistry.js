import {inflateSync} from './inflate.js'

// The index stays resident; only recently used blocks expand into word lists.
let blocks=[],total=0,min=0,max=0
const recent=new Map(),decoder=new TextDecoder()
export const chemistryCount=()=>total

async function readPart(part,cache){
 const {file,bytes,hash}=part
 const read=async res=>{
  if(!res?.ok)return
  const data=new Uint8Array(await res.arrayBuffer())
  if(data.length!==bytes)return
  if(globalThis.crypto?.subtle){
   const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
   if(Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')!==hash)return
  }
  return data
 }
 // Content-hashed filenames can be reused across game updates.
 if(cache){
  const saved=await cache.match(file).then(read).catch(()=>null)
  if(saved)return saved
 }
 const data=await read(await fetch(file))
 if(!data)throw Error('Incomplete Chemistry data: '+file)
 if(cache)cache.put(file,new Response(data)).catch(()=>{})
 return data
}

export async function loadChemistry(index){
 let cache
 try{cache=await caches.open('uwg-chemistry-v1')}catch{}
 const data=await Promise.all(index.parts.map(part=>readPart(part,cache)))
 const next=[]
 let count=0
 for(const [i,part] of index.parts.entries()){
  for(const [first,last,start,bytes,n] of part.blocks){
   count+=n
   next.push({first,last,end:count,data:data[i].subarray(start,start+bytes)})
  }
 }
 if(count!==index.count)throw Error('Incomplete Chemistry index')
 blocks=next;total=count;min=index.min;max=index.max;recent.clear()
}

function words(i){
 let list=recent.get(i)
 if(!list){
  list=decoder.decode(inflateSync(blocks[i].data)).slice(0,-1).split('\n')
  if(recent.size>=12)recent.delete(recent.keys().next().value)
 }
 recent.delete(i)
 recent.set(i,list)
 return list
}
function findBlock(key){
 let lo=0,hi=blocks.length
 while(lo<hi){
  const mid=(lo+hi)>>>1
  if(blocks[mid].last<key)lo=mid+1
  else hi=mid
 }
 return lo
}
export function inChemistry(w){
 if(!total||!w||w.length<min||w.length>max||!/^[a-z]+$/.test(w))return false
 const i=findBlock(w)
 return i<blocks.length&&blocks[i].first<=w&&words(i).includes(w)
}
export function* chemistryWords(prefix='',after=''){
 for(let i=findBlock(after>prefix?after:prefix);i<blocks.length;i++){
  for(const word of words(i)){
   if(word<=after||word<prefix)continue
   if(!word.startsWith(prefix))return
   yield word
  }
 }
}
export function chemistrySample(){
 if(!total)return ''
 const pos=Math.floor(Math.random()*total)
 let lo=0,hi=blocks.length
 while(lo<hi){
  const mid=(lo+hi)>>>1
  if(blocks[mid].end<=pos)lo=mid+1
  else hi=mid
 }
 return words(lo)[pos-(blocks[lo-1]?.end||0)]
}
