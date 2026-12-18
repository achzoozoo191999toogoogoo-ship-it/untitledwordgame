import {test} from 'node:test'
import assert from 'node:assert/strict'
import {rankLetter} from '../letter-rank.js'

const empty=()=>({longest:[],shortest:[]})
const names=rows=>rows.map(r=>r.word)
test('frequency before length, then alphabetical for both orders',async()=>{
 const words=['cat','aba','bananas','baa','cacao','papaya','aardvark','empty']
 const result=await rankLetter(words,'a',40,empty(),()=>true)
 assert.deepEqual(names(result.longest),['aardvark','bananas','papaya','cacao','aba','baa','cat'])
 assert.deepEqual(names(result.shortest),['papaya','bananas','aardvark','aba','baa','cacao','cat'])
 assert.deepEqual(result.longest.map(r=>r.count),[3,3,3,2,2,2,1])
 assert.equal(result.total,7)
})
test('bounded pages preserve all ties without skipping or repeating a word',async()=>{
 const words=Array.from({length:503},(_,i)=>'a'.repeat(i%4+1)+i).reverse()
 const pages=empty()
 for(let i=0;i<words.length;i+=40){
  const next=await rankLetter(words,'a',40,pages,()=>true)
  pages.longest.push(...next.longest)
  pages.shortest.push(...next.shortest)
 }
 for(const order of ['longest','shortest']){
  const sign=order==='longest'?-1:1
  const expected=words.slice().sort((a,b)=>b.split('a').length-a.split('a').length||
   sign*(a.length-b.length)||(a<b?-1:a>b?1:0))
  assert.deepEqual(names(pages[order]),expected)
 }
})
