import {checkBadge} from './account.js'
const uid=()=>crypto.randomUUID().slice(0,8)
const prefix='uwg26-'
const peers=new Map()
let peer,client,timer,roomKey,listener,roomPublic=false
export const selfID=uid()
export const channel=new BroadcastChannel('uwg-lobby-1')
export const people=new Map(),rooms=new Map()
export const net={
 start(getMe,receive,refresh,closed){
  const sendPresence=()=>channel.postMessage({from:selfID,type:'present',user:getMe(),room:this.listing})
  this.announce=sendPresence
  this.receive=receive
  this.refresh=refresh
  this.closed=closed
  this.getMe=getMe
  this.local=new Set()
  channel.onmessage=({data:d})=>{
   if(!d||d.from===selfID||d.to&&d.to!==selfID)return
   if(d.type==='present'){
    if(!people.has(d.from))sendPresence()
    const old=people.get(d.from)
    const person={...d.user,id:d.from,time:Date.now(),gm:false}
    people.set(d.from,person)
    if(person.owner){
     const cached=old?.name===person.name&&old.badge
     person.badge=cached||checkBadge(d.from,person.name)
     person.gm=!!cached&&old.gm
     if(!cached)person.badge.then(ok=>{
      const current=people.get(d.from)
      if(current?.badge===person.badge&&ok){current.gm=true;refresh()}
     })
    }
    if(d.room)rooms.set(d.from,d.room);else rooms.delete(d.from)
    refresh()
   }else if(d.type==='bye'){
    people.delete(d.from);rooms.delete(d.from)
    this.disconnect(d.from);refresh()
   }else if(d.type==='lobby')receive(d.from,d)
   else if(d.to===selfID){
    if(d.type==='join'&&roomPublic)this.local.add(d.from)
    if(this.local.has(d.from)||d.from===this.host)receive(d.from,d)
   }
  }
  sendPresence()
  setInterval(()=>{
   for(const [id,p] of people)if(Date.now()-p.time>8500){
    people.delete(id);rooms.delete(id);this.disconnect(id)
   }
   sendPresence()
  },2500)
  addEventListener('pagehide',()=>channel.postMessage({from:selfID,type:'bye'}))
 },
 disconnect(id){
  this.local.delete(id);peers.delete(id)
  if(this.host===id||roomPublic)this.closed(id)
 },
 open(listing){
  this.host=null;client=null
  roomKey=selfID;roomPublic=true
  this.listing=listing;this.announce()
 },
 send(id,data){
  if(id===selfID)return this.receive(id,data)
  if(client?.open&&id===this.host)return client.send(data)
  if(peers.get(id)?.open)return peers.get(id).send(data)
  channel.postMessage({...data,from:selfID,to:id})
 },
 lobby(text){
  channel.postMessage({type:'lobby',from:selfID,text})
 },
 async invite(){
  if(!roomPublic)throw Error('Room closed')
  await this.listen()
  return location.href.split('#')[0]+'#room='+roomKey
 },
 get online(){return !!peer?.open},
 async listen(){
  if(!peer?.open)await this.setup(selfID)
  if(listener!==peer){
   listener=peer
   peer.on('connection',c=>{
    const id=c.peer.slice(prefix.length)
    if(!roomPublic||!c.peer.startsWith(prefix)||!/^[a-f0-9]{8}$/.test(id)||id===selfID||peers.size>=12||peers.has(id)){c.close();return}
    peers.set(id,c)
    c.on('data',d=>{if(peers.get(id)===c&&d&&typeof d==='object')this.receive(id,d)})
    const drop=()=>{if(peers.get(id)===c)this.disconnect(id)}
    c.on('close',drop)
    c.on('error',drop)
   })
  }
 },
 setup(id){
  if(!window.Peer)return Promise.reject(Error('Online invites unavailable'))
  if(peer&&!peer.destroyed)peer.destroy()
  return new Promise((resolve,reject)=>{
   peer=new window.Peer(prefix+id,{debug:0})
   const timeout=setTimeout(()=>reject(Error('Signaling timed out')),9000)
   peer.on('open',()=>{clearTimeout(timeout);resolve()})
   peer.on('error',err=>{clearTimeout(timeout);reject(Error('Connection failed: '+err.type))})
  })
 },
 async move(id,ticket){
  roomPublic=false
  this.listing=null;this.local.clear();peers.clear()
  const previous=client
  client=null;previous?.close()
  this.announce()
  return this.join(id,null,null,ticket)
 },
 async join(id,password,picture,ticket){
  if(!/^[a-f0-9]{8}$/.test(id)||id===selfID)throw Error('Invalid room code')
  this.host=id
  if(!people.has(id)){
   if(!peer?.open)await this.setup(selfID)
   await new Promise((resolve,reject)=>{
    const c=client=peer.connect(prefix+id,{reliable:true})
    timer=setTimeout(()=>reject(Error('Could not reach the room owner')),12000)
    c.on('open',()=>{clearTimeout(timer);resolve()})
    c.on('data',d=>{if(client===c&&d&&typeof d==='object')this.receive(id,d)})
    c.on('error',()=>reject(Error('Connection failed')))
    c.on('close',()=>{if(client===c)this.disconnect(id)})
   })
  }
  this.send(id,{type:'join',user:this.getMe(),password,picture,ticket})
 },
 close(){
  roomPublic=false
  clearTimeout(timer)
  this.listing=null;this.host=null;client=null
  peers.clear();this.local.clear()
  peer?.destroy();peer=listener=null
  this.announce()
 }
}
