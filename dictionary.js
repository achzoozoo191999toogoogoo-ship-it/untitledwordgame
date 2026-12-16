export const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\u00ad/g,'').trim().replace(/\s+/g,' ')
export const choice=a=>a[Math.floor(Math.random()*a.length)]
export const range=n=>Array.from({length:n},(_,i)=>i)
export const random=(a,b)=>a+Math.floor(Math.random()*(b-a+1))
export const shuffle=a=>{for(let i=a.length-1;i>0;i--){let j=random(0,i);[a[i],a[j]]=[a[j],a[i]]}return a}
export const lex={base:new Set(),tags:new Map(),topics:{},defs:{},keys:[],targets:{},index:[{},{}]}
export const common=('apple arrow angel apron ant attic axe bear bridge boat brush bed ball book bell bird bottle bread '+
'cloud clock candle crown cheese cat car chair cake door desk dog duck drum diamond dragon dress egg eagle elephant earth eye engine envelope fish flower fork flag fire foot farm fruit glass guitar gift gold grape glove gate house heart hill hammer hat horse hand honey ice island iron igloo insect ink jam jacket jet jelly jar juice kite knife key king kettle lemon light leaf lake ladder lamp letter moon mouse money mirror mountain milk mask mushroom nose night nail nest needle net notebook orange ocean onion owl octopus oven pencil piano pizza paper pear planet pearl plate queen quilt quail question rabbit ring robot rocket rain rose river rainbow snake sun star stone snow shoe spoon ship sock tree train turtle tiger table tooth tomato truck umbrella uniform unicorn violin vase volcano village wind water whale window wheel watch xylophone yacht yarn zebra zoo zipper').split(' ')
async function compressed(name){
 const res=await fetch(name+'.gz')
 if(!res.ok)throw Error(name+' unavailable')
 const b=new Uint8Array(await res.arrayBuffer())
 const body=b[0]===31?new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')):b
 return new Response(body).json()
}
export async function load(progress){
 const {base,topics}=await compressed('words')
 lex.topics=topics
 progress('Indexing words…')
 for(const [name,words] of Object.entries(topics)){
  for(const w of words)lex.tags.set(w,lex.tags.has(w)?lex.tags.get(w).concat(name):[name])
 }
 lex.base=new Set(base)
 for(const [i,list] of [base,lex.tags.keys()].entries()){
  const index=lex.index[i]
  for(const w of list){
   if(i&&lex.base.has(w))continue
   lex.keys.push(w)
   if(!/^[a-z0-9]+$/.test(w))continue
   const first=w[0],end='-'+w.at(-1)
   ;(index[first]??=[]).push(w)
   ;(index[end]??=[]).push(w)
   if(!i&&w.length>=3&&w.length<=12&&/^[a-z]+$/.test(w)){
    ;(lex.targets[first]??=[]).push(w)
   }
   if(lex.keys.length%90000===0)await new Promise(r=>setTimeout(r,0))
  }
 }
 lex.ready=true
 progress('Loading definitions…')
 lex.defs=await compressed('definitions')
}
export const has=w=>lex.base.has(w)||lex.tags.has(w)
export const safe=w=>!/(?:fuck|shit|bitch|cunt|nigg[ae]|faggot|porn|asshole|pussy|dickhead|cock[s ]?uck|slut|whore|motherfucker)/i.test(w)
export const display=w=>safe(w)?w:'#'.repeat(Math.min(w.length,50))
export function target(letter,length=0,exclude=new Set(),long=false,short=false){
 const allowed=w=>!exclude.has(w)&&(!length||w.length===length)&&(!long||w.length>=10)&&(!short||w.length<=9)&&safe(w)
 const pool=lex.targets[letter]||[]
 const good=common.filter(w=>w.startsWith(letter)&&allowed(w))
 if(good.length&&Math.random()<.65)return choice(good)
 for(let i=0;i<100&&pool.length;i++){
  const w=choice(pool)
  if(allowed(w)&&lex.defs[w])return w
 }
 return choice(good)||pool.find(allowed)
}
export function candidate({required='',reverse=false,topic='',used,allow,cap,skill=0}){
 const order=Math.random()<.25?[1,0]:[0,1]
 const pools=topic?[lex.topics[topic]||[]]:order.map(i=>required?lex.index[i][(reverse?'-':'')+(reverse?required.at(-1):required[0]) ]||[]:i?lex.topics[choice(Object.keys(lex.topics))]:lex.keys)
 const valid=w=>w&&w.length<=cap&&!used.has(w)&&safe(w)&&allow(w)
 if(skill===0&&!topic){
  const easy=common.filter(valid)
  if(easy.length)return choice(easy)
 }
 for(const list of pools){
  let best='',tries=0,score=-1
  for(let i=0;i<120;i++){
   const w=choice(list)
   if(!valid(w))continue
   const rank=(skill<2?12-Math.abs((skill?7:5)-w.length):w.length)*(1+Math.random()*.4)
   if(rank>score){best=w;score=rank}
   if(++tries>=6+skill*3)break
  }
  if(best)return best
  if(list.length){
   let start=random(0,list.length-1)
   for(let i=0;i<list.length;i++){
    const w=list[(start+i)%list.length]
    if(valid(w))return w
   }
  }
 }
}
