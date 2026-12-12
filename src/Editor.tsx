import type {Repository} from './repository';
import {Button,TextInput,Textarea,FileButton,Input,ActionIcon,Alert,Loader} from '@mantine/core';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {errorText,type Place,type Point} from './backend';
import {Modal} from './Modal';
import {PhotoImage} from './PhotoImage';
import {PlaceSearch} from './PlaceSearch';
import {describePoint} from './geocoding';
type Photo={path?:string;file?:File;url:string};
export function Editor({place,point,repository,onClose,onSaved,onRelocate,onPointChange,hidden=false}:{place?:Place;point:Point;repository:Repository;onClose:()=>void;onSaved:(id:string)=>Promise<void>;onRelocate:()=>void;onPointChange:(p:Point)=>void;hidden?:boolean}){
 const clientId=useRef(crypto.randomUUID());
 const localUrls=useRef<string[]>([]);
 const resetFile=useRef<(()=>void)|null>(null);
 const initial=useRef({title:place?.title||point.title||'',description:place?.description||'',address:place?.address||point.address||'',lat:point.lat,lng:point.lng,photos:place?.photos||[]});
 const titleTouched=useRef(false),addressTouched=useRef(false);
 const [address,setAddress]=useState(initial.current.address),[suggested,setSuggested]=useState(point.title||''),[locating,setLocating]=useState(false),[locationError,setLocationError]=useState('');
 const [title,setTitle]=useState(initial.current.title),[description,setDescription]=useState(initial.current.description);
 const [photos,setPhotos]=useState<Photo[]>(()=>place?.photos.map(path=>({path,url:path}))||[]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[fields,setFields]=useState<Record<string,string>>({}),[confirm,setConfirm]=useState(false);
 const dirty=address!==initial.current.address||title!==initial.current.title||description!==initial.current.description||point.lat!==initial.current.lat||point.lng!==initial.current.lng||JSON.stringify(photos.map(p=>p.path||p.url))!==JSON.stringify(initial.current.photos);
 useEffect(()=>()=>{localUrls.current.forEach(URL.revokeObjectURL)},[]);
 useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty]);
 useEffect(()=>{const controller=new AbortController();setLocationError('');
 if(point.address){setLocating(false);if(!addressTouched.current)setAddress(point.address);setSuggested(point.title||'');if(!titleTouched.current&&!place&&point.title)setTitle(point.title.slice(0,120));return}
 setLocating(true);const timer=setTimeout(()=>{describePoint(point,controller.signal).then(p=>{if(controller.signal.aborted)return;if(!p){setLocationError('Адрес точки не найден. Введите его вручную.');return}setSuggested(p.title||'');if(!addressTouched.current)setAddress(p.address||'');if(!titleTouched.current&&!place&&p.title)setTitle(p.title.slice(0,120));}).catch(()=>{if(!controller.signal.aborted)setLocationError('Не удалось определить адрес. Его можно ввести вручную.')}).finally(()=>{if(!controller.signal.aborted)setLocating(false)})},350);
 return()=>{clearTimeout(timer);controller.abort()};},[point.lat,point.lng,point.address,point.title]);
 function close(){if(!busy){if(dirty)setConfirm(true);else onClose()}}
 function addFiles(files:File[]|null){
  if(!files)return;const values=Array.from(files);setError('');
  if(values.length+photos.length>3){setFields(f=>({...f,photos:'Можно прикрепить максимум 3 фотографии.'}));return}
  if(values.some(f=>!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>10*1024*1024)){setFields(f=>({...f,photos:'Выберите JPG, PNG или WebP, не более 10 МБ на фотографию.'}));return}
  setFields(f=>({...f,photos:''}));setPhotos(old=>[...old,...values.map(file=>{const url=URL.createObjectURL(file);localUrls.current.push(url);return {file,url}})]);
 }
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const errors:Record<string,string>={};if(!title.trim())errors.title='Добавьте название';if(!description.trim())errors.description='Добавьте описание';if(!photos.length)errors.photos='Прикрепите хотя бы одну фотографию';setFields(errors);if(Object.keys(errors).length)return;
  setBusy(true);setError('');
  try{
   await repository.save({id:place?.id,title,description,address,lat:point.lat,lng:point.lng},photos.map(p=>p.path||p.file!),place?.updated_at,clientId.current);
   await onSaved(place?.id||clientId.current);
  }catch(e){setError((repository.kind==='cloud'?'Не удалось подтвердить сохранение. ':'Место не сохранено. ')+errorText(e))}finally{setBusy(false)}
 }
 return <><Modal active={!hidden} title={place?'Редактировать место':'Новое место'} onClose={close} locked={busy} suspended={confirm}>
 <form noValidate onSubmit={save}><fieldset disabled={busy} className="editor-fields"><p className="muted small">Точка на карте: {point.lat.toFixed(5)}, {point.lng.toFixed(5)}</p><Button type="button" onClick={()=>{addressTouched.current=false;onRelocate()}}>Изменить точку на карте</Button>
 <TextInput mt={24} label="Название места" value={title} onChange={e=>{titleTouched.current=true;setTitle(e.target.value);setFields(f=>({...f,title:''}))}} maxLength={120} required withAsterisk={false} error={fields.title||undefined} placeholder={suggested||'Например, Парк Горького'}/>
 {suggested&&suggested!==title&&<Button className="name-suggestion" size="compact-sm" type="button" onClick={()=>{titleTouched.current=true;setTitle(suggested.slice(0,120));setFields(f=>({...f,title:''}))}}>Название по точке: {suggested}</Button>}
 <div className="address-field"><span className="field-label">Адрес</span><PlaceSearch label="Адрес" placeholder="Начните вводить улицу и номер дома" value={address} disabled={busy||hidden||confirm} onChange={v=>{addressTouched.current=true;setAddress(v)}} onSelect={p=>{addressTouched.current=true;setAddress(p.address||p.title||'');setSuggested(p.title||'');if(!titleTouched.current&&!place&&p.title)setTitle(p.title.slice(0,120));onPointChange(p)}}/></div>
 {locating&&<p className="small muted loading-line" role="status"><Loader size={14}/>Определяем название и адрес точки…</p>}{locationError&&<p className="small muted" role="status">{locationError}</p>}
 <Textarea mt={24} label="Почему стоит сходить" description={`${description.length} / 4000 символов`} inputWrapperOrder={['label','input','description','error']} value={description} onChange={e=>{setDescription(e.target.value);setFields(f=>({...f,description:''}))}} maxLength={4000} required withAsterisk={false} error={fields.description||undefined} rows={4} placeholder="Что здесь интересного для нашей компании?"/>
 <Input.Wrapper mt={24} label="Фотографии · от 1 до 3" error={fields.photos||undefined}><div className="file-picker"><FileButton resetRef={resetFile} onChange={files=>{addFiles(files);resetFile.current?.()}} accept="image/jpeg,image/png,image/webp" multiple disabled={busy}>{props=><Button {...props} disabled={busy} type="button">Выбрать файлы</Button>}</FileButton></div></Input.Wrapper>
 <p className="small muted">Максимум 3 фотографии. JPG, PNG или WebP, до 10 МБ каждая. Оригиналы сохраняются без потери качества. Они могут содержать GPS и другие метаданные; участники поездки смогут скачать исходный файл.</p><div className="photo-preview">{photos.map((p,i)=><figure key={p.url}><PhotoImage source={p.url} alt={`Фотография ${i+1}`} thumbnail/><ActionIcon type="button" aria-label={`Удалить фотографию ${i+1}`} onClick={()=>setPhotos(photos.filter((_,j)=>j!==i))}>×</ActionIcon></figure>)}</div>{error&&<Alert color="red" mt="md" role="alert">{error}</Alert>}<div className="actions"><Button type="button" onClick={close}>Отмена</Button><Button type="submit" variant="filled" disabled={busy} leftSection={busy?<Loader size={16} color="white"/>:undefined}>{busy?'Сохраняем…':error?'Повторить сохранение':'Сохранить место'}</Button></div></fieldset></form></Modal>
 {confirm&&<Modal confirmation title="Отменить изменения?" onClose={()=>setConfirm(false)}><p>Несохранённые изменения будут потеряны.</p><div className="actions"><Button variant="filled" onClick={()=>setConfirm(false)}>Продолжить заполнение</Button><Button onClick={onClose}>Отменить изменения</Button></div></Modal>}</>;
}
