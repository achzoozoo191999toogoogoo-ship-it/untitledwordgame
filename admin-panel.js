import {lex,norm,hasStandard} from './dictionary.js'
import {esc} from './effects.js'
import {missions} from './game.js'
import {packCount,installBiology} from './biology.js'
import {announcementEditor} from './announcements.js'
import {profileKey} from './account.js'
import {unlocked,unlock,lock,entries,editWords,importWords,pendingWords,refreshWords} from './admin.js'

const $=sel=>document.querySelector('#admin '+sel)
const tool=(key,icon,title)=>'<button type="button" class="plain" data-tool="'+key+'" title="'+esc(title)+'" aria-label="'+esc(title)+'">'+icon+'</button>'
const action=(key,text)=>'<button type="button" data-tool="'+key+'">'+text+'</button>'
const note=text=>{if($('#adminNote'))$('#adminNote').textContent=text}

export function panel({popup,icon,room,self,authChanged,issue},section='words'){
 const s=room()
 const open=tab=>panel({popup,icon,room,self,authChanged,issue},tab)
 function show(content){
  popup('Admin'+(unlocked()?'':' access'),'<section id="admin">'+content+'<div id="adminNote" role="status"></div></section>')
 }
 if(!unlocked()){
  show('<label>Private admin key<input type="file" accept=".uwgkey" id="ownerFile"></label>'+
   '<label class="rememberAdmin"><input type="checkbox" id="rememberAdmin" checked>Remember Admin in this browser</label>')
  $('#ownerFile').onchange=async e=>{
   const file=e.target.files[0]
   if(!file)return
   try{
    const remember=$('#rememberAdmin').checked
    e.target.disabled=true
    const saved=await unlock(file,remember,profileKey('admin'))
    authChanged()
    open(section)
    if(remember&&!saved)note('Browser storage unavailable. Admin is unlocked for this tab only.')
   }catch(err){note(err.message);e.target.value=''}
   finally{e.target.disabled=false}
  }
  return
 }
 if(!s&&section==='room')section='words'
 show('<div class="adminNav">'+action('words','Words')+action('announcements','Announcements')+(s?action('room','Room & players'):'')+tool('signOut',icon('Lock'),'Lock admin')+'</div><div id="adminBody"></div>')
 $('[data-tool="'+section+'"]').setAttribute('aria-pressed','true')
 $('[data-tool="signOut"]').onclick=async()=>{
  try{await lock()}
  catch{alert('Could not clear saved Admin access. Clear site data before sharing this browser.')}
  authChanged()
  document.querySelector('dialog').close()
 }
 $('[data-tool="words"]').onclick=()=>open('words')
 $('[data-tool="announcements"]').onclick=()=>open('announcements')
 if(s)$('[data-tool="room"]').onclick=()=>open('room')
 if(section==='announcements')return announcementEditor($('#adminBody'))
 if(section==='room'){
  renderRoom(s,self,issue,icon)
  return
 }
 const topics=Object.keys(lex.topics).sort().map(t=>'<option value="'+esc(t)+'"></option>').join('')
 $('#adminBody').innerHTML='<form id="wordEditor">'+
  '<label>Words (one per line)<textarea name="words" rows="3" required spellcheck="false"></textarea></label>'+
  '<label>Topic (optional)<input name="topic" list="wordTopics" maxlength="48" placeholder="Main dictionary" autocomplete="off"><datalist id="wordTopics">'+topics+'</datalist></label>'+
  '<label>Definition (optional)<input name="definition" maxlength="500"></label>'+
  '<div class="adminNav"><button class="green" type="submit">Publish words</button>'+action('cancel','Cancel')+
  '<button type="button" id="importWords">'+icon('Upload')+'Import .uwgdxe</button><input hidden type="file" id="wordFile" accept=".uwgdxe">'+
  '<a href="example.uwgdxe" download>Template</a></div></form>'+
  '<div class="adminNav"><strong id="customCount"></strong>'+tool('refresh',icon('RefreshCw'),'Sync dictionary')+tool('export',icon('Download'),'Export additions')+'</div>'+
  '<div class="adminNav">'+action('addPack','Local Biology pack')+'<input type="file" hidden id="packFile" accept=".uwgdxe"></div>'+
  '<div id="biologyPack" class="adminNav" hidden><span></span>'+action('removePack','Remove pack')+'</div>'+
  '<input id="wordSearch" type="search" aria-label="Search dictionary additions" placeholder="Search dictionary additions"><div id="customList"></div>'
 const form=$('#wordEditor'),f=form.elements,cancel=$('[data-tool="cancel"]')
 const upload=$('#importWords'),fileInput=$('#wordFile')
 form.after($('#adminNote'))
 function selectedTopic(){
  const topic=f.topic.value.trim()
  if(norm(topic)==='plants')return 'Biology'
  return Object.keys(lex.topics).find(t=>norm(t)===norm(topic))||topic
 }
 function clear(){
  f.words.value='';f.definition.value='';f.words.readOnly=false
  upload.hidden=false
  cancel.hidden=true
 }
 function list(){
  $('#biologyPack').hidden=!packCount()
  $('#biologyPack span').textContent='Biology (this browser): '+packCount().toLocaleString('en-US')
  const all=entries(),q=norm($('#wordSearch').value)
  $('#customCount').textContent=(all.length-pendingWords()).toLocaleString('en-US')+' published additions'+(pendingWords()?' ('+pendingWords()+' pending)':'')
  $('[data-tool="export"]').disabled=!all.length
  const rows=[]
  for(const entry of all){
   if(entry.word===q){rows.unshift(entry);break}
   if(rows.length<40&&entry.word.includes(q))rows.push(entry)
   if(!q&&rows.length===40)break
  }
  $('#customList').innerHTML=rows.map((r,i)=>'<div class="row"><strong title="'+esc(r.word)+'">'+esc(r.word)+'<small>'+esc(r.topic)+'</small></strong>'+
   tool('edit:'+i,icon('Pencil'),'Edit '+r.word)+tool('delete:'+i,icon('Trash2'),'Delete '+r.word)+'</div>').join('')
  $('#customList').onclick=async e=>{
   const key=e.target.closest('[data-tool]')?.dataset.tool
   if(!key)return
   const [op,i]=key.split(':'),r=rows[i]
   if(op==='edit'){
    f.words.value=r.word;f.words.readOnly=true;f.topic.value=r.topic;f.definition.value=r.definition
    cancel.hidden=false;upload.hidden=true;f.topic.focus()
   }else if(confirm('Remove '+r.word+' from the dictionary for everyone?')){
    try{await editWords([r.word],'','',true);clear();list();note('Deleted '+r.word+'.')}
    catch(err){note(err.message)}
   }
  }
 }
 cancel.onclick=clear
 $('[data-tool="removePack"]').onclick=async()=>{
  if(!unlocked()||!confirm('Remove the Biology pack from this browser?'))return
  try{await installBiology(null);list();note('Biology pack removed.')}catch(err){note(err.message)}
 }
 const packInput=$('#packFile')
 $('[data-tool="addPack"]').onclick=()=>packInput.click()
 packInput.onchange=async()=>{
  const file=packInput.files[0]
  packInput.value=''
  if(!file||!unlocked()||packCount()&&!confirm('Replace the Biology pack in this browser?'))return
  try{
   const {added}=await installBiology(file,hasStandard,n=>note('Indexing Biology: '+n.toLocaleString('en-US')))
   if(form.isConnected){list();note('Installed '+added.toLocaleString('en-US')+' Biology words in this browser.')}
  }catch(err){if(form.isConnected)note(err.message)}
 }
 upload.onclick=()=>{if(f.topic.reportValidity())fileInput.click()}
 fileInput.onchange=async()=>{
  const file=fileInput.files[0]
  fileInput.value=''
  if(!file)return
  if(/^biology\.uwgdxe$/i.test(file.name))f.topic.value='Biology'
  const topic=selectedTopic()
  if(!confirm('Publish '+file.name+' to the main dictionary for everyone?'+(file.size>20000000?' This large import will increase loading time for every player.':'')))return
  upload.disabled=true
  try{
   const {added,duplicates,invalid,firstInvalid}=await importWords(file,topic,n=>{if(form.isConnected)note('Published '+n.toLocaleString('en-US')+' words…')})
   if(!form.isConnected)return
   $('#wordSearch').value=''
   list()
   note('Published '+added+' to the main dictionary. Duplicates: '+duplicates+'. Invalid lines: '+invalid+'.'+
    (invalid?' First invalid line: '+firstInvalid+'. Use English letters, numbers and spaces only (up to 1,500 characters).':''))
  }catch(err){if(form.isConnected){list();note(err.message)}}
  finally{upload.disabled=false}
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  const words=[...new Set(f.words.value.split(/\r?\n/).map(norm).filter(Boolean))]
  const submit=form.querySelector('button[type=submit]')
  submit.disabled=true
  try{
   await editWords(words,selectedTopic(),f.definition.value.trim())
   clear();list();note('Published '+words.length+(words.length===1?' word':' words')+' to the main dictionary.')
  }catch(err){note(err.message)}
  finally{submit.disabled=false}
 }
 $('#wordSearch').oninput=list
 const refresh=async()=>{
  try{await refreshWords();if(form.isConnected)list()}
  catch(err){if(form.isConnected)note('Sync pending. '+err.message)}
 }
 $('[data-tool="refresh"]').onclick=refresh
 $('[data-tool="export"]').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(entries())],{type:'application/json'}))
  a.download='uwg-words.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 clear();list();refresh()
}

export function renderRoom(s,self,issue,icon){
 if(!document.querySelector('dialog[open] #admin [data-tool="room"][aria-pressed=true]'))return
 const target=$('#adminBody')
 // Keep the editor outside the frequently redrawn player list.
 let form=$('#setMission')
 if(s.phase!=='play'||form?.dataset.round!==String(s.round)){
  form?.remove()
  form=null
 }
 if(s.phase==='play'){
  if(!form){
   target.insertAdjacentHTML('beforebegin','<form id="setMission"><select name="slot" aria-label="Mission slot"></select><input name="value" aria-label="New mission" placeholder="New mission" required maxlength="64" autocomplete="off"><button type="submit" class="green">Set mission</button></form>')
   form=$('#setMission')
   form.dataset.round=s.round
   const {round,game}=s
   form.onsubmit=async e=>{
    e.preventDefault()
    const slot=Number(form.elements.slot.value),value=norm(form.elements.value.value)
    if(!value||value.length>64)return note('Enter a mission of up to 64 characters.')
    if([...form.elements.slot.options].some(o=>Number(o.value)!==slot&&o.dataset.mission===value))return note('That mission is already active.')
    try{
     await issue('mission',{slot,value,game,round})
     form.elements.value.value=''
     note('')
    }catch(err){note(err.message)}
   }
  }
  const select=form.elements.slot,values=missions(s.mission)
  const options=values.length?values:['Off']
  options.forEach((v,i)=>{
   const option=select.options[i]||select.appendChild(new Option('',String(i)))
   option.textContent=(i+1)+': '+v
   option.dataset.mission=v
  })
  select.length=options.length
 }
 const controls=(s.phase==='play'?action('endRound','End round'):'')+
  (['start','intro','play','over'].includes(s.phase)?action('stop','Stop game'):'')+
  action('clearChat','Clear chat')+action('closeRoom','Close room')
 const rows=[...s.players.entries()].sort(([,a],[,b])=>Number(!!b.gm)-Number(!!a.gm))
 target.innerHTML='<div class="adminNav">'+controls+'</div>'+rows.map(([i,p])=>
  '<div class="row"><strong>'+esc(p.name)+'</strong>'+(i===0?'<small>Host</small>':'')+
  (p.id===self?'<small>You</small>':
   (p.bot==null?action('mute:'+i,p.muted?'Unmute':'Mute'):'')+
   (i?tool('kick:'+i,icon('UserRoundX'),'Kick '+p.name):''))+'</div>').join('')
 target.onclick=e=>{
  const cmd=e.target.closest('[data-tool]')?.dataset.tool
  if(!cmd)return
  const [op,i]=cmd.split(':'),p=s.players[i]
  const prompt={closeRoom:'Close this room for everyone?',stop:'Stop this game without awarding XP?',endRound:'End this round?',kick:'Kick '+p?.name+'?',clearChat:'Clear room chat for everyone?'}[op]
  if(prompt&&!confirm(prompt))return
  issue(op,p?.id).catch(err=>note(err.message))
 }
}
