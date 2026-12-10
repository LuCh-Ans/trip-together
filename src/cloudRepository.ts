import {cloudClient,cloudError} from './supabase';
import {preparePhoto,type PhotoRecord} from './photos';
import type {Place,Vote} from './backend';
import type {Repository} from './repository';
const PREFIX='cloud:';
export const cloudPhoto=(base:string)=>PREFIX+base;
export const cloudBase=(reference:string)=>reference.startsWith(PREFIX)?reference.slice(PREFIX.length):null;
type Row=Omit<Place,'photos'|'author_name'> & {place_photos:{id:string;position:number}[];profiles:{display_name:string}|null;votes:Vote[]};
type Pending={paths:string[];at:number};
function pending(userId:string):Pending[]{try{const value=JSON.parse(localStorage.getItem('trip-together-cloud-pending:'+userId)||'[]');return Array.isArray(value)?value.filter(x=>Array.isArray(x.paths)&&x.paths.every((p:unknown)=>typeof p==='string')&&Number.isFinite(x.at)):[]}catch{return []}}
function queue(userId:string,records:Pending[]){try{localStorage.setItem('trip-together-cloud-pending:'+userId,JSON.stringify(records))}catch{ /* Cleanup must never block a save. */ }}
function remember(userId:string,paths:string[]){queue(userId,[...pending(userId).filter(x=>x.paths.join()!==paths.join()),{paths,at:Date.now()}])}
function forget(userId:string,paths:string[]){queue(userId,pending(userId).filter(x=>x.paths.join()!==paths.join()))}
export function cloudRepository(userId:string,tripId:string):Repository {
 const client=cloudClient();
 const staged=new WeakMap<File,PhotoRecord>();
 async function requireUser(){const {data,error}=await client.auth.getSession();if(error)throw cloudError(error);if(data.session?.user.id!==userId)throw new Error('Сессия изменилась. Войдите снова.');}
 async function removeFiles(paths:string[]){await requireUser();const {error}=await client.storage.from('place-photos').remove(paths);if(error)throw cloudError(error);forget(userId,paths)}
 async function upload(path:string,blob:Blob){await requireUser();const {error}=await client.storage.from('place-photos').upload(path,blob,{contentType:blob.type,upsert:false});if(!error)return;
  if(String(error.statusCode)==='409'||/already exists/i.test(error.message)){
   const {data,error:readError}=await client.storage.from('place-photos').download(path);if(readError)throw cloudError(readError);
   const hash=async(b:Blob)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer()))).join(',');
   if(data&&await hash(data)===await hash(blob))return;
  }
  throw cloudError(error);
 }
 return {kind:'cloud',
 read:async()=>{await requireUser();const all:Row[]=[];
  for(let offset=0;;offset+=500){const {data,error}=await client.from('places').select('id,trip_id,author_id,title,description,address,lat,lng,updated_at,place_photos(id,position),profiles!places_author_id_fkey(display_name),votes(place_id,user_id,value)').eq('trip_id',tripId).order('created_at').order('id').range(offset,offset+499);if(error)throw cloudError(error);const rows=data as unknown as Row[];all.push(...rows);if(rows.length<500)break;}
  await requireUser();return {places:all.map(({place_photos,profiles,votes:_,...p})=>({...p,author_name:profiles?.display_name||'Участник',photos:[...place_photos].sort((a,b)=>a.position-b.position).map(f=>cloudPhoto(`${p.trip_id}/${p.author_id}/${p.id}/${f.id}/`))})),votes:all.flatMap(p=>p.votes)};
 },
 save:async(draft,photos,expected,clientId)=>{
  await requireUser();const id=draft.id||clientId;if(!id)throw new Error('Не определено место для сохранения.');
  if(!draft.title.trim()||draft.title.trim().length>120||!draft.description.trim()||draft.description.trim().length>4000||photos.length<1||photos.length>3)throw new Error('Заполните название, описание и от 1 до 3 фотографий.');
  if(draft.id&&!expected)throw new Error('Обновите место перед редактированием.');
  const ids:string[]=[],fresh:string[][]=[];
  for(const photo of photos){
   if(typeof photo==='string'){
    const base=cloudBase(photo);const prefix=`${tripId}/${userId}/${id}/`;if(!base?.startsWith(prefix))throw new Error('Эта фотография принадлежит другому месту.');
    const photoId=base.slice(prefix.length).replace(/\/$/,'');if(!/^[a-f0-9-]{36}$/i.test(photoId))throw new Error('Некорректная фотография.');ids.push(photoId);continue;
   }
   let record=staged.get(photo);if(!record){record=await preparePhoto(photo);staged.set(photo,record)}
   const photoId=record.id.slice(6),base=`${tripId}/${userId}/${id}/${photoId}/`,paths=[base+'original',base+'thumbnail.png'];remember(userId,paths);fresh.push(paths);
   await upload(paths[0],record.original);await upload(paths[1],record.thumbnail);ids.push(photoId);
  }
  const {data:old,error:oldError}=await client.from('place_photos').select('original_path,thumbnail_path').eq('place_id',id);if(oldError)throw cloudError(oldError);
  await requireUser();const {error}=await client.rpc('save_place',{p_id:id,p_trip:tripId,p_title:draft.title,p_description:draft.description,p_address:draft.address,p_lat:draft.lat,p_lng:draft.lng,p_photos:ids.map(photoId=>({id:photoId})),p_expected_updated_at:expected||null});
  // A lost response can mean a successful commit: never delete fresh files on RPC failure.
  if(error)throw cloudError(error);
  fresh.forEach(paths=>forget(userId,paths));
  const keep=new Set(ids.flatMap(photoId=>[`${tripId}/${userId}/${id}/${photoId}/original`,`${tripId}/${userId}/${id}/${photoId}/thumbnail.png`]));
  for(const photo of old||[]){const paths=[photo.original_path,photo.thumbnail_path].filter(p=>!keep.has(p));if(paths.length){remember(userId,paths);await removeFiles(paths).catch(()=>{})}}
 },
 remove:async(place)=>{await requireUser();if(place.author_id!==userId)throw new Error('Удалить место может только автор.');
  const {data:files,error:readError}=await client.from('place_photos').select('original_path,thumbnail_path').eq('place_id',place.id);if(readError)throw cloudError(readError);
  const {error}=await client.from('places').delete().eq('id',place.id).eq('author_id',userId);if(error)throw cloudError(error);
  for(const file of files||[]){const paths=[file.original_path,file.thumbnail_path];remember(userId,paths);await removeFiles(paths).catch(()=>{})}
 },
 vote:async(place,value)=>{await requireUser();if(place.author_id===userId)throw new Error('За своё место голосовать нельзя.');
  const {data:previous,error:readError}=await client.from('votes').select('value').eq('place_id',place.id).eq('user_id',userId).maybeSingle();if(readError)throw cloudError(readError);
  let error;
  if(previous?.value===value){({error}=await client.from('votes').delete().eq('place_id',place.id).eq('user_id',userId))}
  else if(previous){({error}=await client.from('votes').update({value}).eq('place_id',place.id).eq('user_id',userId))}
  else {({error}=await client.from('votes').insert({place_id:place.id,user_id:userId,value}));if(error?.code==='23505')({error}=await client.from('votes').update({value}).eq('place_id',place.id).eq('user_id',userId))}
  if(error)throw cloudError(error);
 },
 subscribe:refresh=>{const handler=()=>{if(document.visibilityState==='visible')refresh()};window.addEventListener('focus',handler);document.addEventListener('visibilitychange',handler);return()=>{window.removeEventListener('focus',handler);document.removeEventListener('visibilitychange',handler)}},
 cleanup:async()=>{for(const entry of pending(userId)){if(entry.at<Date.now()-86400000)await removeFiles(entry.paths).catch(()=>{})}}
 };
}
