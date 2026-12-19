// Run from the Pages root with a Phonarium JSON export. See IPA-sources.txt.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {glossary} from './ipa-terms.mjs'

const {entries,formatVersion}=JSON.parse(readFileSync(process.argv[2],'utf8'))
assert.equal(formatVersion,1)
const byId=new Map(entries.map(e=>[e.id,e]))
const symbols=new Map()
const key=s=>s.normalize('NFD').replace(/[͜͡]/gu,'')
const sources=new Set(['IPA','extIPA','PHOIBLE','CLTS','Historical','Specialist','Practice','VoQS','Unicode'])
for(const e of entries){
 if(!sources.has(e.system)||e.name.includes('['))continue
 if(!symbols.has(key(e.symbol)))symbols.set(key(e.symbol),e.name)
}
for(const [symbol,name] of [
 ['ʟ̥ʼ','voiceless velar lateral ejective'],['r̠͓','retracted fricated alveolar trill'],
 ['r̠̥','voiceless retracted alveolar trill'],['ɹ̠̥','voiceless retracted alveolar approximant']
])symbols.set(key(symbol),name)

// Convert the notation to typeable names, never just delete a non-ASCII target.
function segmentName(part){
 const tail=[]
 const base=part.replace(/\bwith (?:[a-z-]+ (?:tone|release)|friction)\b/g,match=>{
  tail.push(match.slice(5))
  return ''
 }).replace(/\s+/g,' ').trim()
 return base+(tail.length?' with '+tail.join(' and '):'')
}
function label(e){
 let name=e.name.toLowerCase().replace(/\[([^\]]+)\]/gu,(_,symbol)=>{
  const term=symbols.get(key(symbol))
  assert.ok(term,'Missing name for '+symbol)
  return term.toLowerCase()
 })
 if(e.path){
  const n=e.kind==='Diphthong'?2:3
  const targets=name.split(': ')[1].split(' to ')
  assert.equal(targets.length,n)
  assert.ok(targets.every(t=>t.endsWith(' vowel')))
  assert.equal(e.targets.map(id=>byId.get(id).symbol).join(''),e.symbol)
  return e.kind.toLowerCase()+' '+targets.join(' to ')
 }
 if(name.includes(' · ')){
  const [tone,levels]=name.split(' · ')
  return tone+' '+levels.split('–').join(' to ')
 }
 if(e.system==='CLTS'){
  const prefix=e.kind==='Cluster'?'cluster ':''
  name=prefix+name.replace(/^cluster: /,'').split(' to ').map(segmentName).join(' to ')
  name=name.replace(/\bpre-(?=nasalized|glottalized|aspirated|labialized)/g,'pre')
   .replace(/\bdevoiced voiceless\b/g,'devoiced').replace(/\brevoiced voiced\b/g,'revoiced')
 }
 return name.replace(/\b(breathy|postalveolar)[ –]\1\b/g,'$1')
}
const words=new Map()
const digits='zero one two three four five six seven eight nine'.split(' ')
function put(label,description,sign=''){
 const word=label.toLowerCase().replace(/[0-9]/g,n=>' '+digits[n]+' ').replace(/:/g,'').replace(/[-–]/g,' ').replace(/\s+/g,' ').trim()
 assert.match(word,/^[a-z]+(?: [a-z]+)*$/)
 assert.ok(word.length<=1500,word)
 if(!words.has(word))words.set(word,{description,signs:new Set()})
 if(sign)words.get(word).signs.add(sign)
}
for(const e of entries){
 // Non-IPA codes are alternate spellings of existing entries, not new English terms.
 if(!sources.has(e.system))continue
 const word=label(e)
 const sign=e.system+' '+(e.path||e.symbol)
 let definition=e.description
 if(e.path)definition=e.system==='Practice'?'A practice glide between these vowel targets.':'Move through these vowel targets in one syllable.'
 else if(e.system==='CLTS'&&e.type==='Consonant')definition=e.steps.join(' ')
 else if(e.system==='Unicode')definition='A character in '+e.character.block+'.'
 put(word,definition,sign)
 if(['IPA','extIPA'].includes(e.system)&&e.type==='Consonant'&&/^voice(d|less) /.test(word)){
  const family=word.replace(/^voice(d|less) /,'')
  put(family,'A consonant class named for its articulation. Voicing is not specified.',sign)
  if(family.endsWith(' plosive'))put(family.replace(/ plosive$/,' stop'),'A stop described by its place of articulation.',sign)
 }
 if(['s','z','ʃ','ʒ','ɕ','ʑ','ʂ','ʐ'].includes(e.symbol)&&word.endsWith(' fricative')){
  put(word.replace(/ fricative$/,' sibilant fricative'),definition,sign)
 }
 if(e.system==='IPA'&&word.endsWith(' plosive'))put(word.replace(/ plosive$/,' stop'),definition,sign)
 if(e.character?.block==='IPA Extensions')put(e.character.name,e.description,sign)
}
for(const [terms,definition] of glossary){
 for(const word of terms.split('|'))put(word,definition)
}
const sorted=[...words.keys()].sort()
const data=Object.fromEntries(sorted.map(word=>{
 const {description,signs}=words.get(word)
 const text=([...signs].join(' / ')+(signs.size?' · ':'')+description).replace(/:\s+/g,' ')
 assert.ok(text.length<=4000&&!/undefined|\n/.test(text),word)
 return [word,text]
}))
assert.ok(data['diphthong open front unrounded vowel to close mid back rounded vowel'].includes('[a] → [o]'))
assert.ok(sorted.length>9000)
writeFileSync('ipa.gz',gzipSync(JSON.stringify(data),{level:9}))
if(process.argv[3])writeFileSync(process.argv[3],sorted.join('\n')+'\n',{flag:'wx'})
console.log(sorted.length,'distinct words;',sorted.filter(w=>w.startsWith('diphthong ')).length,'diphthongs;',sorted.filter(w=>w.startsWith('triphthong ')).length,'triphthongs')
