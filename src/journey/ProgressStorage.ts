export type ProgressStorage=Pick<Storage,'getItem'|'setItem'>;
export const journalKey='adriatic.journal.v1';
export const workshopKey='adriatic.workshop.v1';
const writers=new WeakMap<ProgressStorage,(updates:Record<string,string>)=>void>();
const saveKey='adriatic.progress.v1';

export function desktopProgressStorage(disk:ProgressStorage,legacy:Pick<Storage,'getItem'>):ProgressStorage{
 const records=()=>{
  const raw=disk.getItem(saveKey);
  if(raw){try{return JSON.parse(raw)??{} as Record<string,string>;}catch{/* Recover from a damaged snapshot. */}}
  const saved:Record<string,string>={};
  for(const key of [journalKey,workshopKey]){
   const value=disk.getItem(key)??legacy.getItem(key);
   if(value!==null)saved[key]=value;
  }
  if(Object.keys(saved).length)disk.setItem(saveKey,JSON.stringify(saved));
  return saved;
 };
 const write=(updates:Record<string,string>)=>disk.setItem(saveKey,JSON.stringify({...records(),...updates}));
 const storage:ProgressStorage={
  getItem(key){return records()[key]??disk.getItem(key);},
  setItem(key,value){write({[key]:value});}
 };
 writers.set(storage,write);
 return storage;
}

let desktop:ProgressStorage|undefined;
export function progressStorage(){
 if(globalThis.location?.protocol==='adriatic:'){
  return desktop??=desktopProgressStorage(localStorage,sessionStorage);
 }
 return globalThis.sessionStorage;
}

export function commitProgress(storage:ProgressStorage,keyed:Record<string,string>){
 const write=writers.get(storage);
 if(write)write(keyed);
 else for(const [key,value] of Object.entries(keyed))storage.setItem(key,value);
}
