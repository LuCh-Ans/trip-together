import {attachPhoto} from './photos';
import { useEffect, useRef, useState } from 'react';
import { FallbackMap } from './FallbackMap';
import { ActionIcon } from '@mantine/core';
import type { Place, Point } from './backend';
import { loadYandex, type YandexMap, type MapEntity } from './yandex';

export function MapView({places,point,onPoint,onPlace,onError}:{places:Place[];point:Point|null;onPoint:(p:Point)=>void;onPlace:(id:string)=>void;onError:(failed:boolean)=>void}) {
 const container=useRef<HTMLDivElement>(null), map=useRef<YandexMap|null>(null);
 const [failed,setFailed]=useState(false);
 const [api,setApi]=useState<Awaited<ReturnType<typeof loadYandex>>|null>(null);
 const callbacks=useRef({onPoint,onPlace,onError}); callbacks.current={onPoint,onPlace,onError};
 useEffect(()=>{
  let disposed=false;
  loadYandex().then(api=>{
   if(disposed || !container.current)return;
   const latest=places.at(-1);
   const m=new api.YMap(container.current,{location:{center:latest?[latest.lng,latest.lat]:[90,60],zoom:latest?12:3},theme:'light'});
   map.current=m;
   m.addChild(new api.YMapDefaultSchemeLayer());
   m.addChild(new api.YMapDefaultFeaturesLayer());
   m.addChild(new api.YMapListener({layer:'any',onClick:(object,event)=>{
    if(object?.type==='marker')return;
    callbacks.current.onPoint({lng:event.coordinates[0],lat:event.coordinates[1]});
   }}));
   callbacks.current.onError(false);
   setApi(api);
  }).catch(()=>{if(!disposed){map.current?.destroy();map.current=null;setFailed(true)}});
  return ()=>{disposed=true;map.current?.destroy();map.current=null};
 },[]);
 useEffect(()=>{
  const m=map.current;
  if(!api || !m)return;
  const markers:MapEntity[]=[];
  const releasePhotos:(()=>void)[]=[];
  for(const p of places){
   const content=document.createElement('button');
   content.type='button';
   content.className='place-marker yandex-place-marker';
   content.title=p.title;
   content.setAttribute('aria-label',p.title);
   const body=document.createElement('span');
   body.className='place-marker-content';
   const photo=document.createElement('span');
   photo.className='place-marker-photo';
   photo.setAttribute('aria-hidden','true');
   photo.textContent=p.title.trim().slice(0,1).toLocaleUpperCase('ru');
   if(p.photos[0]){
    const image=document.createElement('img');
    image.alt='';image.draggable=false;
    releasePhotos.push(attachPhoto(image,p.photos[0]));
    image.addEventListener('error',()=>image.remove(),{once:true});
    photo.append(image);
   }
   const label=document.createElement('span');
   label.className='place-marker-label';label.textContent=p.title;
   body.append(photo,label);content.append(body);
   content.addEventListener('click',e=>{e.stopPropagation();callbacks.current.onPlace(p.id)});
   const marker=new api.YMapMarker({coordinates:[p.lng,p.lat]},content);
   m.addChild(marker);markers.push(marker);
  }
  return ()=>{releasePhotos.forEach(release=>release());if(map.current===m)markers.forEach(marker=>m.removeChild(marker))};
 },[api,places]);
 useEffect(()=>{
  const m=map.current;
  if(!api || !m || !point)return;
  const dot=document.createElement('div');dot.className='selected-map-point';
  const marker=new api.YMapMarker({coordinates:[point.lng,point.lat],zIndex:100},dot);
  m.addChild(marker);m.setLocation({center:[point.lng,point.lat],duration:250});
  return ()=>{if(map.current===m)m.removeChild(marker)};
 },[api,point]);
 if(failed)return <FallbackMap places={places} point={point} onPoint={onPoint} onPlace={onPlace} onError={onError}/>;
 return <><div className="map" ref={container} aria-label="Карта мест. Нажмите, чтобы выбрать место."/><div className="map-zoom"><ActionIcon aria-label="Приблизить карту" disabled={!api} onClick={()=>{const m=map.current;if(m)m.setLocation({zoom:Math.min(21,m.zoom+1),duration:200})}}>+</ActionIcon><ActionIcon aria-label="Отдалить карту" disabled={!api} onClick={()=>{const m=map.current;if(m)m.setLocation({zoom:Math.max(2,m.zoom-1),duration:200})}}>−</ActionIcon></div></>;
}
