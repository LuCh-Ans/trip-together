import {cloudClient,cloudError} from './supabase';
// Original files live in IndexedDB. Existing inline data URLs remain valid.
export const PHOTO_DB = 'trip-together-photos';
export const PHOTO_STORE = 'photos';
const PREFIX = 'photo:';
export type PhotoRecord = {id:string; original:Blob; thumbnail:Blob; createdAt:number};
export const isStoredPhoto = (value:string) => /^photo:[0-9a-f-]{36}$/i.test(value);
export const isPhotoReference = (value:unknown):value is string =>
 typeof value === 'string' && (value.startsWith('data:image/') || isStoredPhoto(value));

function storageError(){return new Error('Не удалось открыть или изменить хранилище фотографий. Проверьте доступ к данным сайта и свободное место.');}
function openDatabase():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  let blocked=false;
  try{
   const request=indexedDB.open(PHOTO_DB,1);
   request.onupgradeneeded=()=>{request.result.createObjectStore(PHOTO_STORE,{keyPath:'id'});};
   request.onerror=()=>reject(storageError());
   request.onblocked=()=>{blocked=true;reject(new Error('Хранилище фотографий занято другой вкладкой. Закройте её и повторите сохранение.'));};
   request.onsuccess=()=>{if(blocked){request.result.close();return}resolve(request.result);};
  }catch{reject(storageError());}
 });
}
async function transaction<T>(mode:IDBTransactionMode,run:(store:IDBObjectStore,setResult:(result:T)=>void)=>void):Promise<T>{
 const db=await openDatabase();
 return new Promise((resolve,reject)=>{
  let result:T;
  try{
   const tx=db.transaction(PHOTO_STORE,mode);
   tx.oncomplete=()=>{db.close();resolve(result);};
   tx.onabort=()=>{db.close();reject(storageError());};
   // Request errors abort the transaction, including partial multi-file writes.
   tx.onerror=()=>{};
   try{run(tx.objectStore(PHOTO_STORE),value=>{result=value;});}
   catch{tx.abort();}
  }catch{db.close();reject(storageError());}
 });
}
export async function getPhotoRecord(id:string):Promise<PhotoRecord>{
 const record=await transaction<PhotoRecord|undefined>('readonly',(store,set)=>{
  const request=store.get(id);request.onsuccess=()=>set(request.result);
 });
 if(!record || !(record.original instanceof Blob))throw new Error('Фотография недоступна. Прикрепите её заново.');
 return record;
}
export async function putPhotos(records:PhotoRecord[]):Promise<void>{
 if(!records.length)return;
 await transaction<void>('readwrite',store=>{for(const record of records)store.add(record);});
}
export async function deletePhotos(ids:string[]):Promise<void>{
 const stored=ids.filter(isStoredPhoto);if(!stored.length)return;
 await transaction<void>('readwrite',store=>{for(const id of stored)store.delete(id);});
}
export async function listPhotoRecords():Promise<PhotoRecord[]>{
 return transaction<PhotoRecord[]>('readonly',(store,set)=>{const request=store.getAll();request.onsuccess=()=>set(request.result);});
}
export async function preparePhoto(file:File):Promise<PhotoRecord>{
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)
  throw new Error('Выберите JPG, PNG или WebP, не более 10 МБ на фотографию.');
 let bitmap:ImageBitmap;
 try{bitmap=await createImageBitmap(file);}catch{throw new Error('Не удалось прочитать фотографию. Выберите исправный файл JPG, PNG или WebP.');}
 try{
  const scale=Math.min(1,320/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Не удалось подготовить миниатюру фотографии.');
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const thumbnail=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Не удалось подготовить миниатюру фотографии.')),'image/png'));
  // Keep the original bytes, MIME type, transparency and metadata untouched.
  return {id:PREFIX+crypto.randomUUID(),original:file.slice(0,file.size,file.type),thumbnail,createdAt:Date.now()};
 }finally{bitmap.close();}
}
export async function photoSource(reference:string,thumbnail=false):Promise<{url:string;release:()=>void}>{
 if(reference.startsWith('cloud:')){
  const path=reference.slice(6)+(thumbnail?'thumbnail.png':'original');
  const {data,error}=await cloudClient().storage.from('place-photos').download(path);
  if(error||!data)throw cloudError(error);
  const url=URL.createObjectURL(data);return {url,release:()=>URL.revokeObjectURL(url)};
 }
 if(!isStoredPhoto(reference))return {url:reference,release:()=>{}};
 const record=await getPhotoRecord(reference);
 const url=URL.createObjectURL(thumbnail?record.thumbnail:record.original);
 return {url,release:()=>URL.revokeObjectURL(url)};
}
// For the DOM markers used by both map libraries. Release URLs on marker removal.
export function attachPhoto(image:HTMLImageElement,reference:string):()=>void{
 let disposed=false,release=()=>{};
 image.onload=()=>image.parentElement?.classList.add('photo-ready');
 image.onerror=()=>{image.parentElement?.classList.remove('photo-ready');image.remove();};
 void photoSource(reference,true).then(source=>{
  if(disposed){source.release();return}release=source.release;image.src=source.url;
 }).catch(()=>{if(!disposed)image.remove();});
 return ()=>{disposed=true;image.onload=null;image.onerror=null;release();};
}
