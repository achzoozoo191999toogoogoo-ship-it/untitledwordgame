import {lex,norm} from './dictionary.js'
import {esc} from './effects.js'
import {announcementEditor} from './announcements.js'
import {unlocked,unlock,lock,entries,editWords,importWords,snapshot} from './admin.js'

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
  show('<label>Private admin key<input type="file" accept=".uwgkey" id="ownerFile"></label>')
  $('#ownerFile').onchange=async e=>{
   const file=e.target.files[0]
   if(!file)return
   try{
    await unlock(file)
    authChanged()
    open(section)
   }catch(err){note(err.message);e.target.value=''}
  }
  return
 }
 if(!s&&section==='room')section='words'
 show('<div class="adminNav">'+action('words','Words')+action('announcements','Announcements')+(s?action('room','Room & players'):'')+tool('signOut',icon('Lock'),'Lock admin')+'</div><div id="adminBody"></div>')
 $('[data-tool="'+section+'"]').setAttribute('aria-pressed','true')
 $('[data-tool="signOut"]').onclick=()=>{lock();authChanged();document.querySelector('dialog').close()}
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
  '<label>Words (one per line)<textarea name="words" rows="3" required maxlength="100000" spellcheck="false"></textarea></label>'+
  '<label>Topic<input name="topic" required list="wordTopics" maxlength="48" value="Custom" autocomplete="off"><datalist id="wordTopics">'+topics+'</datalist></label>'+
  '<label>Definition (optional)<input name="definition" maxlength="500"></label>'+
  '<div class="adminNav"><button class="green" type="submit">Save words</button>'+action('cancel','Cancel')+
  '<button type="button" id="importWords">'+icon('Upload')+'Import .uwgdxe</button><input hidden type="file" id="wordFile" accept=".uwgdxe">'+
  '<a href="example.uwgdxe" download>Template</a></div></form>'+
  '<div class="adminNav"><strong id="customCount"></strong>'+tool('export',icon('Download'),'Export uwg-words.json')+
  '<a target="_blank" rel="noopener noreferrer" href="https://github.com/achzoozoo191999toogoogoo-ship-it/untitledwordgame/upload/main" title="Publish uwg-words.json">GitHub upload</a></div>'+
  '<input id="wordSearch" type="search" aria-label="Search custom words" placeholder="Search custom words"><div id="customList"></div>'
 const form=$('#wordEditor'),f=form.elements,cancel=$('[data-tool="cancel"]')
 const upload=$('#importWords'),fileInput=$('#wordFile')
 form.after($('#adminNote'))
 function selectedTopic(){
  const topic=f.topic.value.trim()
  return Object.keys(lex.topics).find(t=>norm(t)===norm(topic))||topic
 }
 function clear(){
  f.words.value='';f.definition.value='';f.words.readOnly=false
  upload.hidden=false
  cancel.hidden=true
 }
 function list(){
  const all=entries(),q=norm($('#wordSearch').value)
  $('#customCount').textContent=all.length.toLocaleString('en-US')+' custom words'
  $('[data-tool="export"]').disabled=!snapshot()
  const rows=all.filter(x=>x.word.includes(q)).sort((a,b)=>a.word.localeCompare(b.word)).slice(0,40)
  $('#customList').innerHTML=rows.map((r,i)=>'<div class="row"><strong title="'+esc(r.word)+'">'+esc(r.word)+'<small>'+esc(r.topic)+'</small></strong>'+
   tool('edit:'+i,icon('Pencil'),'Edit '+r.word)+tool('delete:'+i,icon('Trash2'),'Delete '+r.word)+'</div>').join('')
  $('#customList').onclick=async e=>{
   const key=e.target.closest('[data-tool]')?.dataset.tool
   if(!key)return
   const [op,i]=key.split(':'),r=rows[i]
   if(op==='edit'){
    f.words.value=r.word;f.words.readOnly=true;f.topic.value=r.topic;f.definition.value=r.definition
    cancel.hidden=false;upload.hidden=true;f.topic.focus()
   }else if(confirm('Delete '+r.word+' from the custom dictionary?')){
    try{await editWords([r.word],'','',true);clear();list();note('Deleted '+r.word+'.')}
    catch(err){note(err.message)}
   }
  }
 }
 cancel.onclick=clear
 upload.onclick=()=>{if(f.topic.reportValidity())fileInput.click()}
 fileInput.onchange=async()=>{
  const file=fileInput.files[0]
  fileInput.value=''
  if(!file)return
  const topic=selectedTopic()
  upload.disabled=true
  try{
   const {added,duplicates,invalid,firstInvalid}=await importWords(file,topic)
   if(!form.isConnected)return
   $('#wordSearch').value=''
   list()
   note('Added '+added+' to '+topic+'. Duplicates: '+duplicates+'. Invalid lines: '+invalid+'.'+
    (invalid?' First invalid line: '+firstInvalid+'. Use English letters, numbers and spaces only (up to 1,500 characters).':''))
  }catch(err){if(form.isConnected)note(err.message)}
  finally{upload.disabled=false}
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  const words=[...new Set(f.words.value.split(/\r?\n/).map(norm).filter(Boolean))]
  const submit=form.querySelector('button[type=submit]')
  submit.disabled=true
  try{
   await editWords(words,selectedTopic(),f.definition.value.trim())
   clear();list();note('Saved '+words.length+(words.length===1?' word.':' words.'))
  }catch(err){note(err.message)}
  finally{submit.disabled=false}
 }
 $('#wordSearch').oninput=list
 $('[data-tool="export"]').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(snapshot())],{type:'application/json'}))
  a.download='uwg-words.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 clear();list()
}

export function renderRoom(s,self,issue,icon){
 if(!document.querySelector('dialog[open] #admin [data-tool="room"][aria-pressed=true]'))return
 const target=$('#adminBody')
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
