import type {AppUser,Repository} from './repository';
import {Button,Alert,Paper,UnstyledButton} from '@mantine/core';
import {useCallback,useEffect,useRef,useState} from 'react';
import {errorText,type Place,type Point} from './backend';
import {PhotoImage} from './PhotoImage';
import {MapView} from './Map';
import {Modal} from './Modal';
import {Editor} from './Editor';
import {PlaceSearch} from './PlaceSearch';

function countLabel(n:number,forms:string[]){const mod=n%100;return `${n} ${forms[mod>=11&&mod<=14?2:n%10===1?0:n%10>=2&&n%10<=4?1:2]}`}
function Gallery({paths}:{paths:string[]}){return <div className="gallery">{paths.map((src,i)=><PhotoImage key={`${src}-${i}`} source={src} alt={`Фотография места ${i+1}`}/>)}</div>}
export default function App({onSignOut,user,repository,onBack}:{onSignOut:()=>void|Promise<void>;user:AppUser;repository:Repository;onBack?:()=>void}){
 const userId=user.id;
 const [state,setState]=useState<{places:Place[];votes:import('./backend').Vote[]}>({places:[],votes:[]});
 const [loading,setLoading]=useState(true);
 const alive=useRef(true),refreshTicket=useRef(0);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);

 useEffect(()=>{void repository.cleanup().catch(()=>{});},[]);
 const [relocating,setRelocating]=useState(false);
 const originalPoint=useRef<Point|null>(null);
 const [error,setError]=useState('');
 const {places,votes}=state;
 const refresh=useCallback(async()=>{const ticket=++refreshTicket.current;const next=await repository.read();if(alive.current&&ticket===refreshTicket.current)setState(next)},[repository]);
 useEffect(()=>{let active=true;setLoading(true);void refresh().catch(e=>{if(active)setError(errorText(e))}).finally(()=>{if(active)setLoading(false)});const unsubscribe=repository.subscribe(()=>{void refresh().catch(e=>{if(active)setError(errorText(e))})});return()=>{active=false;unsubscribe()}},[refresh,repository]);
 const [selected,setSelected]=useState<string|null>(null),[point,setPoint]=useState<Point|null>(null),[editing,setEditing]=useState<Place|undefined>(),[editorOpen,setEditorOpen]=useState(false),[busy,setBusy]=useState(false),[deleting,setDeleting]=useState(false),[mapError,setMapError]=useState(false);
 const [query,setQuery]=useState('');
 const [scope,setScope]=useState<'all'|'mine'>('all');
 const [emptyCollection,setEmptyCollection]=useState(false);
 const myPlaces=places.filter(p=>p.author_id===userId);
 const visiblePlaces=scope==='mine'?myPlaces:places;
 const selectedIndex=visiblePlaces.findIndex(p=>p.id===selected);
 function changeScope(next:'all'|'mine'){const items=next==='mine'?myPlaces:places;setScope(next);setSelected(items[0]?.id??null);setEmptyCollection(items.length===0);setPoint(null);setDeleting(false);setError('')}
 function browsePlace(offset:number){const next=visiblePlaces[selectedIndex+offset];if(!next)return;setSelected(next.id);setDeleting(false);setError('')}

 const place=places.find(p=>p.id===selected),placeVotes=votes.filter(v=>v.place_id===selected),myVote=placeVotes.find(v=>v.user_id===userId)?.value,score=placeVotes.reduce((s,v)=>s+v.value,0);
 async function leave(){setBusy(true);setError('');try{await onSignOut()}catch(e){setError(errorText(e))}finally{setBusy(false)}}
 async function vote(value:number){if(!place||place.author_id===userId)return;setBusy(true);setError('');try{await repository.vote(place,value);await refresh()}catch(e){setError(errorText(e))}finally{setBusy(false)}}
 async function remove(){if(!place||place.author_id!==userId)return;setBusy(true);setError('');try{await repository.remove(place);await refresh();setSelected(null);setDeleting(false)}catch(e){setError(errorText(e))}finally{setBusy(false)}}
 return <main className="trip-page map-first"><header className="floating-brand"><div className="brand-mark">T&amp;T</div><h1>Trip Together</h1></header>
 {!editorOpen&&onBack&&<Button className="map-back" disabled={busy} onClick={onBack}>К поездкам</Button>}
 {!editorOpen&&<Button className="map-sign-out" disabled={busy} onClick={()=>void leave()} title={user.email}>Выйти</Button>}
 <section className="map-shell"><MapView places={visiblePlaces} point={point} onPoint={p=>{setPoint(p);}} onPlace={id=>{if(relocating)return;setSelected(id);setDeleting(false);setPoint(null);setError('')}} onError={setMapError}/>
 <div className="map-toolbar" onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}><div className="search-box"><PlaceSearch label="Поиск места или адреса" placeholder="Найти место или адрес, укажите город" value={query} onChange={setQuery} submit disabled={editorOpen&&!relocating} onSelect={p=>{setPoint(p);setQuery(p.title||p.address||'')}}/></div></div>
 <nav onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()} className="place-filters" aria-label="Показать места">{([{value:'all',label:'Все места',items:places},{value:'mine',label:'Мои места',items:myPlaces}] as const).map(item=><UnstyledButton key={item.value} className="place-filter" aria-pressed={scope===item.value} disabled={editorOpen||loading} onClick={()=>changeScope(item.value)}><span className="filter-photos" aria-hidden="true">{item.items.length?item.items.slice(-3).reverse().map(p=><span className="filter-photo" key={p.id}>{p.photos[0]?<PhotoImage source={p.photos[0]} alt="" thumbnail/>:p.title.slice(0,1)}</span>):<span className="filter-empty">{item.value==='all'?'◎':'○'}</span>}</span><span>{item.label}</span></UnstyledButton>)}</nav>
 {!loading&&!point&&!editorOpen&&!place&&<Paper className="map-hint">{scope==='mine'&&!myPlaces.length?'Вы ещё не добавили места. ':''}Найдите место через поиск или нажмите на карте</Paper>}
 {mapError&&<Alert color="yellow" className="map-warning" role="alert">Не удалось загрузить часть карты. Проверьте интернет и обновите страницу.</Alert>}
 {point&&!editorOpen&&<Paper className="point-bar"><div><strong>{point.title||'Выбрана точка на карте'}</strong><span className="small muted">{point.lat.toFixed(5)}, {point.lng.toFixed(5)} · Проверьте расположение</span></div><Button onClick={()=>{setPoint(null);}}>Отмена</Button><Button variant="filled" onClick={()=>{setEditing(undefined);setEditorOpen(true)}}>Добавить здесь</Button></Paper>}
 {relocating&&<Paper className="point-bar"><div><strong>Выберите новое расположение</strong><span className="small muted">Название, описание и фотографии сохранены в форме.</span></div><Button onClick={()=>{setPoint(originalPoint.current);setRelocating(false);}}>Отмена</Button><Button variant="filled" onClick={()=>{setRelocating(false);}}>Подтвердить точку</Button></Paper>}
 </section>
 {loading&&<Paper className="map-hint" role="status">Загружаем места…</Paper>}
 {error&&!place&&!editorOpen&&<Alert color="red" className="global-error" role="alert">{error}<Button onClick={()=>{setError('');void refresh().catch(e=>setError(errorText(e)))}}>Повторить</Button></Alert>}
 {emptyCollection&&!editorOpen&&<Modal title={scope==='mine'?'Мои места':'Все места'} onClose={()=>setEmptyCollection(false)}><p>{scope==='mine'?'Вы ещё не добавили места.':'Пока нет добавленных мест.'}</p><p className="muted">Найдите место через поиск или нажмите на карте.</p><Button onClick={()=>setEmptyCollection(false)}>К карте</Button></Modal>}
 {place&&!editorOpen&&<Modal title={place.title} onClose={()=>{setSelected(null);setDeleting(false)}} locked={busy}><nav className="card-navigation" aria-label="Листать места"><Button aria-label="Предыдущее место" disabled={busy||deleting||selectedIndex<=0} onClick={()=>browsePlace(-1)}>← Назад</Button><span>{selectedIndex+1} из {visiblePlaces.length}</span><Button aria-label="Следующее место" disabled={busy||deleting||selectedIndex>=visiblePlaces.length-1} onClick={()=>browsePlace(1)}>Вперёд →</Button></nav><div className="place-author-row"><p className="muted small">Предложил(а): {place.author_id===userId?'Я':place.author_name}</p>{place.author_id===userId&&<Button variant="filled" disabled={busy||deleting} onClick={()=>{setEditing(place);setPoint({lat:place.lat,lng:place.lng,address:place.address,title:place.title});setEditorOpen(true)}}>Редактировать</Button>}</div>{place.address&&<p className="muted small">{place.address}</p>}<Gallery paths={place.photos}/><p className="description">{place.description}</p><Paper className="rating"><div><strong className="rating-title">Рейтинг: {score}</strong><p className="vote-totals">{countLabel(placeVotes.filter(v=>v.value===1).length,['лайк','лайка','лайков'])} · {countLabel(placeVotes.filter(v=>v.value===-1).length,['дизлайк','дизлайка','дизлайков'])}</p></div><div className="vote-buttons"><Button aria-pressed={myVote===1} disabled={busy||place.author_id===userId} onClick={()=>void vote(1)}>👍 {placeVotes.filter(v=>v.value===1).length}</Button><Button aria-pressed={myVote===-1} disabled={busy||place.author_id===userId} onClick={()=>void vote(-1)}>👎 {placeVotes.filter(v=>v.value===-1).length}</Button></div></Paper><p className="small muted">{place.author_id===userId?'Это ваше место. Голосовать можно за предложения друзей.':'Нажмите повторно, чтобы убрать голос, или выберите другой.'}</p>{error&&<Alert color="red" role="alert">{error}</Alert>}{place.author_id===userId&&<div className="owner-actions">{deleting?<><p>Удалить это место, фотографии и голоса? Отменить удаление нельзя.</p><div className="actions"><Button disabled={busy} onClick={()=>setDeleting(false)}>Оставить</Button><Button color="red" variant="light" disabled={busy} onClick={()=>void remove()}>{busy?'Удаляем…':'Да, удалить'}</Button></div></>:<><Button color="red" variant="light" onClick={()=>setDeleting(true)}>Удалить место</Button></>}</div>}</Modal>}
 {editorOpen&&point&&<Editor place={editing} point={point} hidden={relocating} onPointChange={setPoint} repository={repository} onRelocate={()=>{originalPoint.current=point;setRelocating(true);}} onClose={()=>{setEditorOpen(false);setPoint(null);setRelocating(false)}} onSaved={async ()=>{try{await refresh()}catch(e){setError('Место сохранено, но карта не обновилась. '+errorText(e))}setEditorOpen(false);setRelocating(false);setPoint(null);setSelected(null);setQuery('')}}/>}
 </main>;
}
