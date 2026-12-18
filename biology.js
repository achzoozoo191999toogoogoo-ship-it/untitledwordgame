import {localData} from './storage.js'
import {chemistryWords} from './chemistry.js'

// Both large dictionaries use a small index over sorted text instead of one object per word.
const storageKey='uwg-biology-pack-v1'
let blocks=[],count=0,busy=false
const places=[]
let placeCount=0
export const packCount=()=>count
export const geographyCount=()=>placeCount
export function addPlaces(text,n){
 let start=0
 while(start<text.length){
  const boundary=text.indexOf('\n',start+4096)
  const end=boundary===-1?text.length:boundary+1
  places.push({first:text.slice(start,text.indexOf('\n',start)),text:'\n'+text.slice(start,end)})
  start=end
 }
 placeCount+=n
}
function blockIndex(blocks,word){
 let lo=0,hi=blocks.length
 while(lo<hi){
  const mid=(lo+hi)>>>1
  if(blocks[mid].first<=word)lo=mid+1
  else hi=mid
 }
 return lo-1
}
function contains(blocks,word){
 if(!blocks.length||!word||word.includes('\n'))return false
 return blocks[blockIndex(blocks,word)]?.text.includes('\n'+word+'\n')??false
}
export const inBiology=word=>contains(blocks,word)
export const inGeography=word=>contains(places,word)
// Seek into the block index without materializing millions of names.
function* words(blocks,prefix,after){
 const start=after>prefix?after:prefix
 for(let i=Math.max(0,blockIndex(blocks,start));i<blocks.length;i++){
  for(const word of blocks[i].text.split('\n')){
   if(!word||word<=after||word<prefix)continue
   if(!word.startsWith(prefix))return
   yield word
  }
 }
}
export function* packWords(topic,prefix,after){
 const sources=[]
 if(!topic||topic==='Biology')sources.push(words(blocks,prefix,after))
 if(!topic||topic==='Geography')sources.push(words(places,prefix,after))
 if(!topic||topic==='Chemistry')sources.push(chemistryWords(prefix,after))
 if(sources.length===1){yield* sources[0];return}
 const next=sources.map(s=>s.next().value)
 while(true){
  let first
  for(const word of next)if(word&&(!first||word<first))first=word
  if(!first)return
  yield first
  for(let i=0;i<next.length;i++)if(next[i]===first)next[i]=sources[i].next().value
 }
}
export function packSample(topic){
 const pool=topic==='Geography'?places:blocks
 if(!pool.length)return ''
 const {text}=pool[Math.floor(Math.random()*pool.length)]
 const pos=1+Math.floor(Math.random()*(text.length-1))
 const start=text.lastIndexOf('\n',pos-1)+1
 return text.slice(start,text.indexOf('\n',pos))
}
async function parse(blob,existing,progress){
 const result=[]
 let added=0,duplicates=0,tail='',prev='',pending=[],size=0,yieldAt=performance.now()+25
 const flush=()=>{
  if(!pending.length)return
  result.push({first:pending[0],text:'\n'+pending.join('\n')+'\n'})
  pending=[];size=0
 }
 const reader=blob.stream().pipeThrough(new TextDecoderStream('utf-8',{fatal:true})).getReader()
 try{
  while(true){
   const {done,value}=await reader.read()
   const lines=(tail+(value||'')).split('\n')
   tail=done?'':lines.pop()
   if(tail.length>1501)throw Error('Biology pack line is too long.')
   for(let word of lines){
    if(!word)continue
    if(existing){
     word=word.trim().toLowerCase()
     if(!word)continue
     if(word.length>1500||!/^[a-z0-9]+(?: [a-z0-9]+)*$/.test(word))throw Error('Invalid Biology pack line: '+(added+duplicates+1))
     if(word<prev)throw Error('Large Biology files must be sorted alphabetically (ASCII).')
     if(word===prev||existing(word)){prev=word;duplicates++;continue}
     prev=word
    }
    pending.push(word)
    added++
    size+=word.length+1
    if(size>=4096)flush()
   }
   if(done)break
   if(performance.now()>=yieldAt){
    progress?.(added)
    await new Promise(resolve=>setTimeout(resolve,0))
    yieldAt=performance.now()+25
   }
  }
 }finally{await reader.cancel().catch(()=>{})}
 flush()
 return {result,added,duplicates}
}
export async function restoreBiology(){
 busy=true
 try{
  const blob=await localData(storageKey)
  if(blob){
   const pack=await parse(blob)
   blocks=pack.result;count=pack.added
  }
 }finally{busy=false}
}
export async function installBiology(file,existing,progress){
 if(busy)throw Error('Biology is still loading.')
 if(file?.size>256*1024*1024)throw Error('Biology packs are limited to 256 MB.')
 busy=true
 try{
  const {result,added,duplicates}=file?await parse(file,existing,progress):{result:[],added:0,duplicates:0}
  if(file&&!added)throw Error('No new Biology entries.')
  // Save the compact, validated data before switching the active index.
  await localData(storageKey,file?new Blob(result.map(b=>b.text.slice(1))):null)
  blocks=result;count=added
  return {added,duplicates}
 }finally{busy=false}
}
