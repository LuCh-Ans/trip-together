import {useEffect,useState} from 'react';
import {Button,Combobox,TextInput,Loader,Text,useCombobox} from '@mantine/core';
import type {Point} from './backend';
import {findPlaces} from './geocoding';
export function PlaceSearch({value,onChange,onSelect,label,placeholder,disabled=false,submit=false}:{value:string;onChange:(value:string)=>void;onSelect:(point:Point)=>void;label:string;placeholder:string;disabled?:boolean;submit?:boolean}){
 const [focused,setFocused]=useState(false),[results,setResults]=useState<Point[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false),[attempt,setAttempt]=useState(0);
 const store=useCombobox({opened:focused&&!disabled&&value.trim().length>=3,onOpenedChange:setFocused,onDropdownClose:()=>store.resetSelectedOption()});
 useEffect(()=>{if(!focused||disabled||value.trim().length<3){setResults([]);setDone(false);setLoading(false);setError('');return}const controller=new AbortController();setResults([]);setDone(false);setError('');store.resetSelectedOption();setLoading(true);
 const timer=setTimeout(()=>{findPlaces(value.trim(),controller.signal).then(r=>{if(!controller.signal.aborted){setResults(r);setDone(true)}}).catch(()=>{if(!controller.signal.aborted)setError('Не удалось загрузить подсказки. Можно ввести адрес вручную.')}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})},450);
 return()=>{clearTimeout(timer);controller.abort()};},[value,focused,disabled,attempt]);
 function pick(index:string){const p=results[Number(index)];if(!p)return;setFocused(false);onSelect(p)}
 return <Combobox store={store} onOptionSubmit={pick} withinPortal={false} position="bottom-start" offset={6} zIndex={2100}>
 <div className={`place-search ${submit?'map-search':''}`}><div className="place-search-input">
 <Combobox.Target><TextInput className="search-input" aria-label={label} value={value} placeholder={placeholder} maxLength={300} disabled={disabled} autoComplete="off" onFocus={()=>setFocused(true)} onChange={e=>{onChange(e.target.value);setFocused(true)}} onBlur={()=>setFocused(false)} onKeyDown={e=>{if(e.key==='Escape'&&focused){e.preventDefault();e.stopPropagation();setFocused(false)}if(e.key==='Enter'){e.preventDefault();if(store.getSelectedOptionIndex()<0){setFocused(true);setAttempt(v=>v+1)}}}}/></Combobox.Target>
 {submit&&<Button className="search-submit" type="button" disabled={disabled||value.trim().length<3} onClick={()=>{setFocused(true);setAttempt(v=>v+1)}}>Найти</Button>}</div>
 <Combobox.Dropdown className="suggestions" onMouseDown={e=>e.preventDefault()}><Combobox.Options aria-label="Подсказки мест" mah={240} style={{overflowY:'auto'}}>{results.map((p,i)=><Combobox.Option value={String(i)} key={`${p.lat}-${p.lng}-${i}`}><Text fw={600}>{p.title||p.address}</Text><Text size="sm" c="dimmed">{p.address}</Text></Combobox.Option>)}</Combobox.Options>
 {loading&&<div className="search-feedback" role="status"><Loader size={16}/>Ищем…</div>}{error&&<div className="search-feedback" role="alert">{error}<Button size="compact-sm" onClick={()=>setAttempt(v=>v+1)}>Повторить</Button></div>}{done&&!results.length&&<Combobox.Empty>Ничего не найдено. Уточните адрес или выберите точку на карте.</Combobox.Empty>}<Text size="xs" c="dimmed" px={12} py={6}>Photon / OpenStreetMap</Text></Combobox.Dropdown></div></Combobox>;
}
