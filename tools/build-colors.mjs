// Run at the Pages root. See Colors-sources.txt for the pinned input versions.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const dir=process.argv[2]
const read=file=>JSON.parse(readFileSync(join(dir,file),'utf8'))
const palettes=name=>read('color-name-lists/lib/colors/'+name+'.json')
const names=new Map()
function spelling(name){
 return name.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'')
  .replaceAll('ß','ss').replaceAll('œ','oe').replaceAll('ı','i').replaceAll('ł','l')
  .replace(/[’'.!?]/g,'').replaceAll('&',' and ').replace(/[-\s]+/g,' ').trim()
}
function add(name,hex,source){
 const word=spelling(name)
 // Do not invent new names by deleting numbers or unsupported characters.
 if(!/^[a-z]+(?: [a-z]+)*$/.test(word)||Object.hasOwn(Object.prototype,word))return
 assert.match(hex,/^#[a-f\d]{6}$/i)
 if(!names.has(word))names.set(word,new Map())
 const swatches=names.get(word)
 if(!swatches.has(hex.toUpperCase()))swatches.set(hex.toUpperCase(),source)
}
for(const {name,hex} of palettes('html'))add(name,hex,'CSS')
for(const {name,hex} of read('wikipedia-color-names/colors.json'))add(name,hex,'Wikipedia')
for(const {name,hex} of palettes('nbs-iscc')){
 add(name.split(',')[0].replace(/ see #\d+$/,''),hex,'ISCC–NBS')
}
for(const {name,hex} of palettes('werner'))add(name,hex,'Werner')
for(const {name,hex} of read('color-standards-and-color-nomenclature/dist/colornames.json')){
 add(name.replace(' (True)','').split(' (')[0],hex,'Ridgway')
 if(name==='Pale Blue (Ethyl Blue)')add('ethyl blue',hex,'Ridgway')
}
for(const {name,hex} of palettes('sanzo-wada-I')){
 for(const term of name.split(' / '))add(term.split(' | ')[0],hex,'Sanzo Wada')
}
for(const row of palettes('japanese-traditional')){
 const english=row['english translation'].split(' (')[0].replace(/\[.*?\]/g,'')
 if(!english.includes('/'))add(english.replaceAll('"',''),row.hex,'Traditional Japanese')
}
for(const {name,hex} of palettes('thesaurus'))add(name,hex,'Color Thesaurus')
for(const {name,hex} of palettes('xkcd')){
 if(/\b(shit|piss|poo|poop|vomit|puke|crap|booger)\b/i.test(name))continue
 add(name,hex,'xkcd survey')
}
for(const {name,hex} of read('color-name-list/dist/colornames.json')){
 if(name==='Level !')continue
 add(name,hex,'Color Names')
}
for(const [hex,source] of names.get('international klein blue'))add('klein blue',hex,source)

// A decorative namesake in a palette is not an RGB approximation of a percept.
const special=new Map()
function describe(words,text){
 for(const word of words.split('|')){
  assert.ok(!special.has(word),word)
  special.set(word,text)
 }
}
describe('self luminous red','A chimerical red afterimage that can appear to glow brighter than the white around it.')
describe('stygian blue','A chimerical blue that appears intensely colored yet as dark as its black background.')
describe('hyperbolic orange','An orange afterimage superimposed on orange can appear more saturated than an ordinary orange stimulus.')
describe('reddish green|greenish red','A proposed simultaneous sensation of red and green, not the brown of mixed pigments. Whether it is a distinct percept is disputed.')
describe('bluish yellow|yellowish blue','A disputed opponent hue described as both blue and yellow at once, rather than their usual mixture.')
describe('olo','An unusually saturated blue green reported in a selective cone stimulation experiment. An ordinary display cannot reproduce it exactly.')
describe('transparent|transparent black','The CSS keyword transparent denotes black with zero opacity.')
describe('infrared','Radiation beyond the red end of human vision. A visible swatch with this name is a convention.')
describe('ultraviolet','Radiation beyond the violet end of ordinary human vision. No visible swatch reproduces it.')
for(const hue of ['red','green','yellow']){
 describe('ultraviolet '+hue+'|uv '+hue,'A nonspectral combination of ultraviolet and '+hue+' light distinguished in studies of hummingbird vision.')
}
describe('eigengrau|eigenlicht|brain gray|brain grey|dark light','The dark gray visual background perceived in the absence of light.')
describe('ulfire|jale','An imaginary primary color in David Lindsay’s novel A Voyage to Arcturus.')
describe('octarine','The fictional eighth color of magic in the Discworld novels.')
describe('rej','A fictional color in Philip K. Dick’s novel Galactic Pot-Healer.')
describe('flicts','The color at the center of Ziraldo’s book Flicts.')
describe('alpha plaid','A fictional color name in Vernor Vinge’s novel A Deepness in the Sky.')

// The following are explicitly theoretical examples, not measured swatches.
for(const hue of ['red','orange','yellow','green','cyan','blue','violet','magenta']){
 for(const [prefix,description] of [
  ['self luminous','appearing to emit light against a white background'],
  ['stygian','appearing saturated but as dark as black'],
  ['hyperbolic','appearing more saturated than an ordinary stimulus']
 ]){
  const word=prefix+' '+hue
  if(!special.has(word))describe(word,'A theoretical chimerical hue. Imagine '+hue+' '+description+'.')
 }
}

const words=[...new Set([...names.keys(),...special.keys()])].sort()
const colors=Object.fromEntries(words.map(word=>{
 assert.match(word,/^[a-z]+(?: [a-z]+)*$/)
 const gloss=special.get(word)||[...names.get(word)].map(([hex,source])=>source+' '+hex).join(' · ')
 assert.ok(gloss&&gloss.length<=500,word)
 return [word,gloss]
}))
assert.ok(words.length>31000)
assert.match(colors.green,/CSS #008000/)
assert.match(colors.green,/Wikipedia #00FF00/)
for(const w of ['self luminous red','stygian blue','hyperbolic orange','olo','reddish green','bluish yellow']){
 assert.ok(colors[w]&&!colors[w].includes('#'),w)
}
for(const word of ['red','blue','purple','turquoise','burnt sienna','alice blue','aliceblue','robins egg blue'])assert.ok(colors[word],word)
writeFileSync('colors.gz',gzipSync(JSON.stringify(colors),{level:9}))
if(process.argv[3])writeFileSync(process.argv[3],words.join('\n')+'\n',{flag:'wx'})
console.log(words.length,'distinct color names,',words.filter(w=>!w.includes(' ')).length,'single words,',special.size,'non-swatch definitions')
