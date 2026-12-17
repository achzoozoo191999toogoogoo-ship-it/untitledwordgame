import {signAnnouncement} from './admin.js'

const endpoint='https://uwg-rankings.russet-sugar-9640.chatgpt.site/announcement'
const live=location.origin==='https://achzoozoo191999toogoogoo-ship-it.github.io'
const key='uwgHiddenNotice'
let current={version:0,message:''}
let banner
export const isHidden=()=>!!current.message&&banner.hidden
function render(){
 banner.querySelector('span').textContent=current.message
 banner.hidden=!current.message||sessionStorage.getItem(key)===String(current.version)
}
export function restore(){
 sessionStorage.removeItem(key)
 render()
}
async function request(packet){
 const response=await fetch(endpoint,{
  method:packet?'POST':'GET',body:packet?JSON.stringify(packet):undefined,
  cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(9000)
 })
 if(response.status===409)throw Error('The announcement changed. Reopen Announcements to see it.')
 if(!response.ok)throw Error('Announcement service unavailable.')
 const item=await response.json()
 if(item.version>current.version){
  current=item
  render()
 }
 return current
}
export function startAnnouncements(icon){
 banner=document.querySelector('#ribbon')
 banner.insertAdjacentHTML('beforeend',icon('X'))
 banner.onclick=()=>{
  sessionStorage.setItem(key,String(current.version))
  render()
 }
 new ResizeObserver(()=>document.body.style.setProperty('--ribbon',banner.offsetHeight+'px')).observe(banner)
 if(!live)return
 const refresh=()=>{if(!document.hidden)request().catch(()=>{})}
 refresh()
 document.addEventListener('visibilitychange',refresh)
 setInterval(refresh,30000)
}

export async function announcementEditor(container){
 container.innerHTML='<form id="announcementForm"><label>Site announcement<textarea name="message" rows="3" maxlength="160" required disabled></textarea></label>'+
  '<div class="adminNav"><button class="green" type="submit" disabled>Post announcement</button><button type="button" disabled>Clear for everyone</button></div>'+
  '<div role="status"></div></form>'
 const form=container.querySelector('form'),box=form.elements.message
 const [post,clear]=form.querySelectorAll('button'),status=form.querySelector('[role=status]')
 if(!live){status.textContent='Announcements are available on the live game.';return}
 status.textContent='Loading announcement...'
 let item
 try{item=await request()}catch{status.textContent='Could not load the announcement.';return}
 box.value=item.message
 box.disabled=false
 status.textContent=item.message?'Visible to all players.':'No active announcement.'
 const update=()=>{
  post.disabled=!box.value.trim()
  clear.disabled=!item.message
 }
 box.oninput=update
 update()
 async function publish(message){
  post.disabled=clear.disabled=box.disabled=true
  status.textContent='Saving...'
  try{
   item=await request(await signAnnouncement(message,item.version+1))
   box.value=item.message
   status.textContent=message?'Announcement posted.':'Announcement cleared.'
  }catch(err){status.textContent=err.message}
  finally{box.disabled=false;update()}
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const message=box.value.replace(/\s+/g,' ').trim()
  if(message)publish(message)
 }
 clear.onclick=()=>{if(confirm('Clear this announcement for everyone?'))publish('')}
}
