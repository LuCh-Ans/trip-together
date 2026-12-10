import {DATA_KEYS} from './demoUsers';
import {isPhotoReference,isStoredPhoto,preparePhoto,putPhotos,deletePhotos,getPhotoRecord,listPhotoRecords} from './photos';
export const TRIP = 'moscow';
export const STORAGE_KEY = 'moscow-trip-v1';
export type Place = { id: string; author_id: string; author_name: string; title: string; description: string; address?: string; updated_at?:string; lat: number; lng: number; photos: string[]; trip_id: string };
export type Vote = {place_id: string; user_id: string; value: number};
export type Point = {lat: number; lng: number; title?: string; address?: string};
export type TripState = {places:Place[];votes:Vote[]};
export function readState(storageKey=STORAGE_KEY):TripState {
 const raw=localStorage.getItem(storageKey);
 if(!raw)return {places:[],votes:[]};
 try{const state=JSON.parse(raw);if(!Array.isArray(state.places)||!Array.isArray(state.votes))throw new Error();
 if(!state.places.every((p:Place)=>typeof p.id==='string'&&typeof p.title==='string'&&typeof p.description==='string'&&typeof p.author_name==='string'&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Array.isArray(p.photos)&&p.photos.every(x=>isPhotoReference(x))))throw new Error();
 if(!state.votes.every((v:Vote)=>typeof v.place_id==='string'&&typeof v.user_id==='string'&&[1,-1].includes(v.value)))throw new Error();return state;
 }catch{throw new Error('Не удалось прочитать сохранённые данные. Они не были перезаписаны.');}
}
export function writeState(state:TripState,storageKey=STORAGE_KEY){try{localStorage.setItem(storageKey,JSON.stringify(state))}catch{throw new Error('Не удалось сохранить: хранилище браузера заполнено или недоступно. Проверьте доступ к данным сайта и свободное место. Предыдущие данные сохранены.');}}
export function errorText(error:unknown){if(error instanceof DOMException&&error.name==='SecurityError')return 'Браузер запрещает локальное хранение. Разрешите хранение данных для этого сайта.';return error instanceof Error?error.message:'Не удалось выполнить действие. Попробуйте ещё раз.';}
// Serialize photo commits and cleanup across current-version tabs. Votes remain
// synchronous and each commit rereads the latest metadata after preparing files.
async function photoWrite<T>(action:()=>Promise<T>):Promise<T>{
 if(navigator.locks)return navigator.locks.request('trip-together-photo-write',action);
 return action();
}
const references=(state:TripState)=>new Set(state.places.flatMap(p=>p.photos));
async function cleanupCandidates(ids:string[]){
 try{
  const live=new Set(DATA_KEYS.flatMap(key=>[...references(readState(key))]));
  await deletePhotos(ids.filter(id=>!live.has(id)));
 }catch{ /* Retry unreferenced files during a later startup cleanup. */ }
}
export async function cleanupUnusedPhotos():Promise<void>{
 await photoWrite(async()=>{
  // Validate localStorage first; never clean up when metadata cannot be read.
  DATA_KEYS.forEach(key=>readState(key));
  const records=await listPhotoRecords();
  const cutoff=Date.now()-24*60*60*1000;
  await cleanupCandidates(records.filter(r=>r.createdAt<cutoff).map(r=>r.id));
 });
}
export type PlaceDraft={id?:string;title:string;description:string;address:string;lat:number;lng:number};
export async function savePlace(draft:PlaceDraft,photos:(string|File)[],userId:string,storageKey=STORAGE_KEY):Promise<Place>{
 if(!draft.title.trim()||!draft.description.trim()||photos.length<1||photos.length>3)
  throw new Error('Заполните название, описание и прикрепите от 1 до 3 фотографий.');
 if(!Number.isFinite(draft.lat)||!Number.isFinite(draft.lng))throw new Error('Выберите точку на карте.');
 // Decode all inputs before any write; one broken image leaves no partial files.
 const prepared=await Promise.all(photos.map(p=>typeof p==='string'?Promise.resolve(p):preparePhoto(p)));
 const added=prepared.filter(p=>typeof p!=='string');
 const paths=prepared.map(p=>typeof p==='string'?p:p.id);
 return photoWrite(async()=>{
  // A stale form must not reintroduce a deleted photo or place.
  for(const path of paths){
   if(!isPhotoReference(path))throw new Error('Некорректная фотография. Выберите файл заново.');
   if(isStoredPhoto(path)&&!added.some(p=>p.id===path))await getPhotoRecord(path);
  }
  let committed=false;
  try{
   await putPhotos(added);
   const current=readState(storageKey);
   const existing=draft.id?current.places.find(p=>p.id===draft.id):undefined;
   if(draft.id&&existing?.author_id!==userId)throw new Error('Место удалено или принадлежит другому участнику.');
   const saved:Place={id:draft.id||crypto.randomUUID(),trip_id:existing?.trip_id||TRIP,author_id:userId,author_name:existing?.author_name||'Я',title:draft.title.trim(),description:draft.description.trim(),address:draft.address.trim(),lat:draft.lat,lng:draft.lng,photos:paths};
   current.places=draft.id?current.places.map(p=>p.id===draft.id?saved:p):[...current.places,saved];
   writeState(current,storageKey);committed=true;
   await cleanupCandidates(existing?.photos||[]);
   return saved;
  }catch(error){if(!committed)await cleanupCandidates(added.map(p=>p.id));throw error;}
 });
}
export async function deletePlace(id:string,userId:string,storageKey=STORAGE_KEY):Promise<void>{
 await photoWrite(async()=>{
  const current=readState(storageKey),place=current.places.find(p=>p.id===id);
  if(!place||place.author_id!==userId)throw new Error('Удалить место может только автор.');
  writeState({places:current.places.filter(p=>p.id!==id),votes:current.votes.filter(v=>v.place_id!==id)},storageKey);
  await cleanupCandidates(place.photos);
 });
}
