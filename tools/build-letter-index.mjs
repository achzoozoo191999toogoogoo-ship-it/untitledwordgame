// Run from the Pages root with Node 22+ after updating Geography or Chemistry.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync,gunzipSync,inflateRawSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {windowFor} from '../letter-rank.js'

const limit=256
function build(name){
 const bytes=gunzipSync(readFileSync(name+'.gz'))
 const manifest=JSON.parse(bytes)
 const letters=Array.from('abcdefghijklmnopqrstuvwxyz',ch=>({ch,long:windowFor(limit,-1),short:windowFor(limit,1)}))
 const freq=new Uint16Array(26)
 let count=0
 function add(block){
  for(const word of block.toString().split('\n')){
   if(!word)continue
   count++
   freq.fill(0)
   for(let j=0;j<word.length;j++){
    const index=word.charCodeAt(j)-97
    if(index>=0&&index<26)freq[index]++
   }
   for(let j=0;j<26;j++){
    if(!freq[j])continue
    letters[j].long.offer(word,freq[j])
    letters[j].short.offer(word,freq[j])
   }
  }
 }
 if(name==='chem10'){
  for(const part of manifest.parts){
   const data=readFileSync(part.file)
   for(const [,,start,length] of part.blocks)add(inflateRawSync(data.subarray(start,start+length)))
  }
 }else{
  for(const block of manifest.blocks)add(gunzipSync(readFileSync(block.name+'.gz')))
 }
 const words={}
 for(const {ch,long,short} of letters){
  words[ch]=[long,short].map(set=>set.rows.map(row=>row.word))
 }
 console.log(name,count)
 return {hash:createHash('SHA-256').update(bytes).digest('hex'),count,words}
}
const index={Chemistry:build('chem10'),Geography:build('geography')}
writeFileSync('letter-index.gz',gzipSync(JSON.stringify(index),{level:9}))
