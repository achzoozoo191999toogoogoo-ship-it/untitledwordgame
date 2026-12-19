// Run from the UWG root. Usage and data credits: Geometry-Dash-sources.txt
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {addTerms} from './geometry-dash-terms.mjs'

const input=name=>JSON.parse(readFileSync(join(process.argv[2],name+'.json'),'utf8'))
const tables=page=>input('wiki-'+page).tables
const numbers='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const tens='zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
function spell(s){
 if(s.length>2||/^0./.test(s))return Array.from(s,n=>numbers[n]).join(' ')
 return numbers[+s]||tens[s[0]]+(s[1]==='0'?'':' '+numbers[s[1]])
}
function key(title){
 return title.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
  .replace(/['’]/g,'').replace(/&/g,' and ').replace(/\d+/g,n=>' '+spell(n)+' ')
  .replace(/[^a-z]+/g,' ').trim()
}
const entries=new Map(),counts={}
function add(title,note,source){
 const word=key(title)
 if(!word||word.length>150||/^(?:n a|unavailable|levelname|tbd|untitled level)$/.test(word))return
 if(!entries.has(word))entries.set(word,{notes:new Set(),levels:new Map()})
 if(note)entries.get(word).notes.add(note)
 counts[source]=(counts[source]||0)+1
 return entries.get(word)
}
addTerms((titles,note)=>{
 for(const title of titles.split('|'))add(title,note,'terms')
})
const titleOf=s=>s.replace(/^\d+\.\s*/,'').replace(/ \(\d+ secret coin lock\)$/,'')
const main=tables('Geometry_Dash')
for(const [i,table] of main.slice(0,2).entries()){
 for(const {cols:[name,difficulty,,stars,,artist]} of table.slice(1)){
  const title=titleOf(name)
  add(title,(i?'The Tower':'Main level')+' #'+parseInt(name)+' in Geometry Dash. '+difficulty+', '+stars+' '+(i?'moons':'star'+(+stars===1?'':'s'))+'. Music by '+(i?'Kevin MacLeod and Cyberwave Orchestra':artist)+'.','official')
  if(!i)add(artist,'Artist on the Geometry Dash main soundtrack.','music')
 }
}
for(const edition of ['Meltdown','World','SubZero']){
 for(const table of tables('Geometry_Dash_'+edition).slice(0,edition==='World'?2:1)){
  for(const {cols} of table.slice(1)){
   const artist=cols.at(-2)
   add(titleOf(cols[0]),'Geometry Dash '+edition+' level '+parseInt(cols[0])+'. Music by '+artist+'.','spinOff')
   add(artist,'Artist on a Geometry Dash soundtrack.','music')
  }
 }
}
const {gauntlets,tables:gauntletTables}=input('wiki-Gauntlets')
assert.equal(gauntlets.length,gauntletTables.length)
for(const [i,table] of gauntletTables.entries()){
 const name=gauntlets[i]+' Gauntlet'
 const levels=table.slice(1).map(r=>titleOf(r.cols[0]))
 assert.equal(levels.length,5)
 add(name,'Geometry Dash gauntlet containing '+levels.join(', ')+'.','gauntlets')
 levels.forEach((nameOfLevel,j)=>{
  add(nameOfLevel,'Level '+(j+1)+' of the '+name+' in Geometry Dash.','gauntletLevels')
 })
}
for(const table of tables('Map_Packs').slice(1)){
 let pack
 for(const {cols} of table.slice(1)){
  assert.ok([7,9].includes(cols.length))
  if(cols.length===9){
   pack=cols[0]
   add(pack,'Geometry Dash map pack. Completing all three levels awards '+cols[1]+' stars.','packs')
  }
  add(cols.at(-7),'Part of the Geometry Dash map pack '+pack+'.','packLevels')
 }
}
for(const table of tables('Achievements')){
 assert.equal(table[0].cols[0],'Name')
 for(const {cols:[name]} of table.slice(1)){
  add(name.replace(/\s*\((?:Steam Exclusive|removed|unlisted)\)$/i,''),'Achievement name in the Geometry Dash series.','achievements')
 }
}

// Keep same-name levels distinct by ID; never transfer ratings between them.
function level(name,id,source,rating=''){
 const title=name.replace(/(?:\s*\[[^\]]+\])+$/,'').trim()
 if(!title||/[<>]|\d{9,}|https?:|\b(?:placeholder|levelname|fuck(?:ed|ing)?|shit)\b/i.test(title))return
 const entry=add(title,'',source)
 if(!entry)return
 const number=/^[1-9]\d{0,9}$/.test(id)?String(id):''
 const k=number||source
 if(!entry.levels.has(k))entry.levels.set(k,{title,id:number,lists:new Set()})
 const record=entry.levels.get(k)
 if(rating)record.rating=rating
 else record.lists.add(source)
}
for(const file of ['pointercrate','ILL','SLL','aredl','arepl']){
 for(const [name,id] of input(file)){
  const title=file.startsWith('are')?name.replace(/ \([^()]*\)$/,''):name
  level(title,id,file==='pointercrate'?'Pointercrate':file.toUpperCase())
 }
}
for(const file of ['ppll','tpll','pill','altpill','till','tillArchive','milbll']){
 const lines=input(file)
 for(const [i,line] of lines.entries()){
  const m=line.match(/^\d+\.\s*(.+?)\s+by\s+(.+)$/i)
  if(!m||m[1].length>40||/^(?:LevelName|all levels|this means|the difficulty|levels are judged)/i.test(m[1]))continue
  const details=file==='milbll'?lines[i+1]:m[2]
  const id=details?.match(/(?:\|\||id:)\s*(\d{4,10})\b/i)?.[1]
  level(m[1],id,file.replace(/^alt|Archive$/g,'').toUpperCase())
 }
}
// Transcribed public VILL snapshot, July 31, 2026. Omit its unavailable slot.
const vill=["h e l l b o r n","Idk what to name ts","VILLLife","Efn6767ToThe3rdPower","Devourer of All","Scatter","bossofbrainrotbday 2","efn6767REBORN","collab voidless 2","trashleveldontplayts","worsethanlvlabove","epsilon gaming","Unnamed 777","Unavoided","THRTTWB OVERFLOW","aryans attempt","f010t001","I said blackorbufospam","VCWISSHYWC","10 out of 10 lvl","efn6767","bruh","Worlds hardest ship","Jonny should play ts"]
for(const name of vill)level(name,null,'VILL')
for(const name of ['Tower of Wifty','pI','pI but better'])level(name,null,'ICLL showcase')
level('2016 Toyota Prius',null,'QLL submission')
for(const [name,id,stars,platformer] of input('rated')){
 if(!stars)continue
 const unit=platformer?'moon':'star'
 level(name,id,'rated',stars+' '+unit+(stars===1?'':'s'))
}

function describe({notes,levels}){
 const pieces=[...notes]
 // List matches precede the general rated catalogue, even for very common titles.
 const records=[...levels.values()]
 for(const {title,id,lists,rating} of records.slice(0,4)){
  const values=[...lists,rating,id?'ID '+id:''].filter(Boolean)
  pieces.push('GD level '+title+' ('+values.join(', ')+').')
 }
 if(records.length>4)pieces.push('Also '+(records.length-4)+' other level records.')
 return pieces.join(' ')
}
const words=[...entries.keys()].sort(),data=Object.fromEntries(words.map(w=>[w,describe(entries.get(w))]))
assert.ok(words.length>40000)
for(const w of words){
 assert.match(w,/^[a-z]+(?: [a-z]+)*$/)
 assert.ok(data[w]&&!/[<>\r\n]/.test(data[w]),w+' '+data[w])
}
for(const w of ['geometry dash','stereo madness','theory of everything two','the secret hollow','fire gauntlet','deadlocked','robtop','grief','tidal wave','open window','ton six one eight','fluorine acid','ac fatum','empty child','villlife','insufferablelife','tower of wifty','qll','cll','spider orb','area move trigger'])assert.ok(data[w],w)
assert.match(data['tidal wave'],/Pointercrate/)
assert.equal(counts.official,26)
assert.equal(counts.MILBLL,8)
assert.equal(counts.packLevels,195)
writeFileSync('geometry-dash.gz',gzipSync(JSON.stringify(data),{level:9}))
if(process.argv[3])writeFileSync(process.argv[3],words.join('\n')+'\n',{flag:'wx'})
console.log(counts,words.length+' unique terms')
