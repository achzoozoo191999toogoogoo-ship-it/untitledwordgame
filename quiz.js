export const elements=[["H","hydrogen"],["He","helium"],["Li","lithium"],["Be","beryllium"],["B","boron"],["C","carbon"],["N","nitrogen"],["O","oxygen"],["F","fluorine"],["Ne","neon"],["Na","sodium"],["Mg","magnesium"],["Al","aluminium"],["Si","silicon"],["P","phosphorus"],["S","sulfur"],["Cl","chlorine"],["Ar","argon"],["K","potassium"],["Ca","calcium"],["Sc","scandium"],["Ti","titanium"],["V","vanadium"],["Cr","chromium"],["Mn","manganese"],["Fe","iron"],["Co","cobalt"],["Ni","nickel"],["Cu","copper"],["Zn","zinc"],["Ga","gallium"],["Ge","germanium"],["As","arsenic"],["Se","selenium"],["Br","bromine"],["Kr","krypton"],["Rb","rubidium"],["Sr","strontium"],["Y","yttrium"],["Zr","zirconium"],["Nb","niobium"],["Mo","molybdenum"],["Tc","technetium"],["Ru","ruthenium"],["Rh","rhodium"],["Pd","palladium"],["Ag","silver"],["Cd","cadmium"],["In","indium"],["Sn","tin"],["Sb","antimony"],["Te","tellurium"],["I","iodine"],["Xe","xenon"],["Cs","caesium"],["Ba","barium"],["La","lanthanum"],["Ce","cerium"],["Pr","praseodymium"],["Nd","neodymium"],["Pm","promethium"],["Sm","samarium"],["Eu","europium"],["Gd","gadolinium"],["Tb","terbium"],["Dy","dysprosium"],["Ho","holmium"],["Er","erbium"],["Tm","thulium"],["Yb","ytterbium"],["Lu","lutetium"],["Hf","hafnium"],["Ta","tantalum"],["W","tungsten"],["Re","rhenium"],["Os","osmium"],["Ir","iridium"],["Pt","platinum"],["Au","gold"],["Hg","mercury"],["Tl","thallium"],["Pb","lead"],["Bi","bismuth"],["Po","polonium"],["At","astatine"],["Rn","radon"],["Fr","francium"],["Ra","radium"],["Ac","actinium"],["Th","thorium"],["Pa","protactinium"],["U","uranium"],["Np","neptunium"],["Pu","plutonium"],["Am","americium"],["Cm","curium"],["Bk","berkelium"],["Cf","californium"],["Es","einsteinium"],["Fm","fermium"],["Md","mendelevium"],["No","nobelium"],["Lr","lawrencium"],["Rf","rutherfordium"],["Db","dubnium"],["Sg","seaborgium"],["Bh","bohrium"],["Hs","hassium"],["Mt","meitnerium"],["Ds","darmstadtium"],["Rg","roentgenium"],["Cn","copernicium"],["Nh","nihonium"],["Fl","flerovium"],["Mc","moscovium"],["Lv","livermorium"],["Ts","tennessine"],["Og","oganesson"]]
export function problem(rand){
 let a=rand(2,20),b=rand(2,12)
 return [[a+' + '+b,a+b],[Math.max(a,b)+' − '+Math.min(a,b),Math.abs(a-b)],[a+' × '+b,a*b],[a*b+' ÷ '+b,a]][rand(0,3)]
}
export function roman(n){
 let out=''
 for(let [k,s] of [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']])while(n>=k){out+=s;n-=k}
 return out
}
export function crossword(rand){
 const mask='1000111011011011011100011101101110001110110110110111000111011011'
 const nums=[...mask].map(c=>c==='1'?rand(1,9):0)
 const clues=[]
 for(const step of [1,8])nums.forEach((n,i)=>{
  if(!n||((step===8||i%8)&&nums[i-step]))return
  const cells=[i]
  for(let j=i+step;nums[j]&&(step===8||j%8);j+=step)cells.push(j)
  if(cells.length<2)return
  const ans=Number(cells.map(j=>nums[j]).join('')),b=rand(2,9)
  const text=[[ans-b,'+',b],[ans+b,'−',b],[ans*b,'÷',b]][rand(0,2)].join(' ')
  clues.push({cells,text,dir:step===1?'Across':'Down',ans:String(ans)})
 })
 return {grid:nums.map(n=>n?'':'#'),clues}
}
