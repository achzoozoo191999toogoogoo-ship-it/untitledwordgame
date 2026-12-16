let db
export async function localData(key,value,create=false){
 db??=new Promise((resolve,reject)=>{
  const open=indexedDB.open('uwg-data',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('data')
  open.onsuccess=()=>resolve(open.result)
  open.onerror=()=>reject(open.error)
 })
 const conn=await db
 return new Promise((resolve,reject)=>{
  const txn=conn.transaction('data',value===undefined?'readonly':'readwrite'),data=txn.objectStore('data')
  let result=value
  if(value===undefined||create){
   const req=data.get(key)
   req.onsuccess=()=>{
    if(req.result!==undefined)result=req.result
    else if(create)data.put(value,key)
   }
  }else data.put(value,key)
  txn.oncomplete=()=>resolve(result)
  txn.onabort=()=>reject(txn.error)
 })
}
