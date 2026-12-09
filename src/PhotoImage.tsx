import {useEffect,useState} from 'react';
import {photoSource} from './photos';

export function PhotoImage({source,alt,thumbnail=false}:{source:string;alt:string;thumbnail?:boolean}){
 const [loaded,setLoaded]=useState<{source:string;url:string;thumbnail:boolean}|null>(null);
 const [failed,setFailed]=useState<string|null>(null);
 useEffect(()=>{
  let disposed=false,release=()=>{};
  setFailed(null);
  void photoSource(source,thumbnail).then(photo=>{
   if(disposed){photo.release();return}release=photo.release;setLoaded({source,url:photo.url,thumbnail});
  }).catch(()=>{if(!disposed)setFailed(source);});
  return ()=>{disposed=true;release();};
 },[source,thumbnail]);
 if(failed===source)return <span className="photo-unavailable" role={alt?'img':undefined} aria-label={alt?`${alt}: недоступна`:undefined}>{alt?'Фото недоступно':'○'}</span>;
 if(!loaded||loaded.source!==source||loaded.thumbnail!==thumbnail)return <span className="photo-loading" aria-hidden="true"/>;
 return <img src={loaded.url} alt={alt} onError={()=>setFailed(source)}/>;
}
