import {attachPhoto} from './photos';
import {useEffect,useRef} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type {Place,Point} from './backend';
export function FallbackMap({places,point,onPoint,onPlace,onError}:{places:Place[];point:Point|null;onPoint:(p:Point)=>void;onPlace:(id:string)=>void;onError:(failed:boolean)=>void}){
 const container=useRef<HTMLDivElement>(null),map=useRef<L.Map|null>(null),markers=useRef<L.LayerGroup|null>(null);
 const callbacks=useRef({onPoint,onPlace,onError});callbacks.current={onPoint,onPlace,onError};
 useEffect(()=>{
  const latest=places.at(-1);
  const m=L.map(container.current!,{zoomControl:false}).setView(latest?[latest.lat,latest.lng]:[60,90],latest?12:3);map.current=m;
  L.control.zoom({position:'topleft'}).addTo(m);
  const failures=new Set<HTMLElement>();
  L.tileLayer(import.meta.env.VITE_TILE_URL||'https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'})
   .on('tileerror',(e:L.TileErrorEvent)=>{failures.add(e.tile);callbacks.current.onError(true)})
   .on('tileload',(e:L.TileEvent)=>{failures.delete(e.tile);callbacks.current.onError(failures.size>0)})
   .on('tileunload',(e:L.TileEvent)=>{failures.delete(e.tile);callbacks.current.onError(failures.size>0)}).addTo(m);
  markers.current=L.layerGroup().addTo(m);
  m.on('click',(e:L.LeafletMouseEvent)=>callbacks.current.onPoint(e.latlng));
  return ()=>{m.remove();map.current=null};
 },[]);
 useEffect(()=>{
  markers.current?.clearLayers();
  const releasePhotos:(()=>void)[]=[];
  for(const p of places){
   const body=document.createElement('div');body.className='place-marker-content';
   const photo=document.createElement('span');photo.className='place-marker-photo';photo.setAttribute('aria-hidden','true');photo.textContent=p.title.slice(0,1);
   if(p.photos[0]){const img=document.createElement('img');img.alt='';releasePhotos.push(attachPhoto(img,p.photos[0]));photo.append(img)}
   const label=document.createElement('span');label.className='place-marker-label';label.textContent=p.title;body.append(photo,label);
   L.marker([p.lat,p.lng],{icon:L.divIcon({className:'place-marker',html:body,iconSize:[52,52],iconAnchor:[26,26]}),title:p.title,keyboard:true}).on('click',()=>callbacks.current.onPlace(p.id)).addTo(markers.current!);
  }
  return ()=>releasePhotos.forEach(release=>release());
 },[places]);
 useEffect(()=>{
  const m=map.current;if(!point||!m)return;
  const marker=L.circleMarker([point.lat,point.lng],{radius:10,color:'#245a49',fillColor:'#fff',fillOpacity:1,weight:4}).addTo(m);m.panTo([point.lat,point.lng]);
  return ()=>{marker.remove()};
 },[point]);
 return <div className="map" ref={container} aria-label="Карта мест. Нажмите, чтобы выбрать место."/>;
}
