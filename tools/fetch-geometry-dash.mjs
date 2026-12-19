// Public metadata only. Keep the input cache outside the Pages root.
import {writeFileSync,existsSync,mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {join,resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

const cache=resolve(process.argv[2])
assert.ok(!cache.startsWith(resolve('.')+'/')&&!cache.startsWith(resolve('.')+'\\')&&cache!==resolve('.'))
mkdirSync(cache,{recursive:true})
async function get(url){
 for(let attempt=0;attempt<3;attempt++){
  const res=await fetch(url,{signal:AbortSignal.timeout(90000)})
  if(res.ok)return res.text()
  if(res.status<500||attempt===2)throw Error(url+' '+res.status)
  await delay(1800)
 }
}
async function save(file,fn){
 const path=join(cache,file+'.json')
 if(existsSync(path))return
 const data=await fn()
 assert.ok(data.length,file)
 writeFileSync(path,JSON.stringify(data))
 console.log(file,data.length)
}
const docs={
  "milbll": "1WUP57a72J9YsgsPcMVe0gH6b3BalJtjbC2mqOj5oZa8",
  "tillArchive": "1Z9Rpwnu-GM-4--sCCkWzWdhiERr2q72r7UUm4YNUbxM",
  "ppll": "1RZ524Gsou0w4djb3I13vvYV6Q9pp77UjlJkS_Et8b28",
  "tpll": "1aywNImW5MrDB8XZcqfYH71pyGGy7ZplA6kyaRGQQHWU",
  "pill": "1IMhpyQvOBcDovqXNXUcCXQ1yolbP-UHruV5kx1OzZ00",
  "till": "1Lelz4d9ZiynRoeL-R23Cug2BqouVKxdE",
  "altpill": "1aXE2lMXo-APKFfv78hFfaIz0kVVgle8KBsQRDn5Ucz8"
}
for(const [name,id] of Object.entries(docs)){
 await save(name,async()=>{
  const text=await get('https://docs.google.com/document/d/'+id+'/export?format=txt')
  assert.ok(!text.trim().startsWith('<'))
  return text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 })
}
await save('rated',async()=>{
 const data=await get('https://huggingface.co/datasets/yusp48/geometry-dash-levels/resolve/e85bb2c726853700104b912b1c46db92cdd365f8/2026_50k_rated_nodata/2026_50k_rated_nodata.jsonl')
 return data.trim().split('\n').map(line=>{
  const {level_id,name,stars,length}=JSON.parse(line)
  return [name,level_id,+stars,+length===5]
 })
})
for(const list of ['aredl','arepl']){
 await save(list,async()=>{
  const data=JSON.parse(await get('https://api.aredl.net/v2/api/'+list+'/levels'))
  return data.filter(e=>e.status==='MainList').map(e=>[e.name,e.level_id])
 })
}
await save('pointercrate',async()=>{
 const result=[]
 let after=0
 while(true){
  const rows=JSON.parse(await get('https://pointercrate.com/api/v2/demons/listed/?limit=100&after='+after))
  if(!rows.length)break
  assert.ok(rows[0].position>after)
  for(const e of rows)result.push([e.name,e.level_id,e.position])
  if(rows.length<100)break
  after=rows.at(-1).position
  await delay(400)
 }
 return result
})
for(const list of ['ILL','SLL']){
 await save(list,async()=>{
  const result=[]
  for(let page=1;;page++){
   const data=JSON.parse(await get('https://api.impossiblelevels.com/api/Levels/details?showHidden=false&page='+page+'&pageSize=100&searchMode=name&sortBy=rank&sortDirection=asc&listType='+list))
   assert.equal(data.page,page)
   for(const {level} of data.data){
    if(level.visible!==false)result.push([level.name,level.levelId,level.rank])
   }
   if(page>=data.totalPages)break
   await delay(350)
  }
  return result
 })
}

const {load}=createRequire(join(cache,'package.json'))('cheerio')
const pages=['Geometry_Dash','Gauntlets','Map_Packs','Achievements','Geometry_Dash_Meltdown','Geometry_Dash_World','Geometry_Dash_SubZero']
for(const page of pages){
 const file='wiki-'+page
 if(existsSync(join(cache,file+'.json')))continue
 await delay(5100)
 const response=await fetch('https://geometrydash.wiki.gg/wiki/'+page)
 if(!response.ok)throw Error('Wiki '+page+' '+response.status)
 const $=load(await response.text())
 const elements=$('.mw-parser-output table.wikitable').toArray()
 const tables=elements.map(table=>
  $(table).find('tr').toArray().map(row=>({
   cols:$(row).children('td,th').toArray().map(c=>$(c).text().replace(/\s+/g,' ').trim().slice(0,95))
  })))
 const gauntlets=page==='Gauntlets'?elements.map(t=>$(t).closest('article').attr('id').replace(/-\d+$/,'').replaceAll('_',' ')):undefined
 assert.ok(tables.length,page)
 writeFileSync(join(cache,file+'.json'),JSON.stringify({tables,gauntlets}))
 console.log(page,tables.length)
}
