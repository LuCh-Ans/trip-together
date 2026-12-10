import * as local from './backend';
export type AppUser={id:string;email:string};
export interface Repository {
 kind:'local'|'cloud';
 read():Promise<local.TripState>;
 save(draft:local.PlaceDraft,photos:(string|File)[],expected?:string,clientId?:string):Promise<void>;
 remove(place:local.Place):Promise<void>;
 vote(place:local.Place,value:number):Promise<void>;
 subscribe(refresh:()=>void):()=>void;
 cleanup():Promise<void>;
}
export function localRepository(userId:string,storageKey:string):Repository {
 return {kind:'local',read:async()=>local.readState(storageKey),save:async(draft,photos)=>{await local.savePlace(draft,photos,userId,storageKey)},remove:place=>local.deletePlace(place.id,userId,storageKey),cleanup:local.cleanupUnusedPhotos,
 vote:async(place,value)=>{const current=local.readState(storageKey);const target=current.places.find(p=>p.id===place.id);if(!target||target.author_id===userId)throw new Error('Голосование недоступно.');const previous=current.votes.find(v=>v.place_id===place.id&&v.user_id===userId);current.votes=current.votes.filter(v=>!(v.place_id===place.id&&v.user_id===userId));if(previous?.value!==value)current.votes.push({place_id:place.id,user_id:userId,value});local.writeState(current,storageKey)},
 subscribe:refresh=>{const handler=(e:StorageEvent)=>{if(e.key===storageKey||e.key===null)refresh()};window.addEventListener('storage',handler);return()=>window.removeEventListener('storage',handler)} };
}
