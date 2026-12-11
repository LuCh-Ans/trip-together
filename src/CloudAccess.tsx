import {useCallback,useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {Alert,Button,Loader,Paper,PasswordInput,Stack,Text,TextInput,Title} from '@mantine/core';
import type {User} from '@supabase/supabase-js';
import {supabase,cloudClient,cloudError} from './supabase';
import {cloudRepository} from './cloudRepository';
import {MockAccess} from './MockAccess';
import App from './App';
type Trip={id:string;title:string;city:string|null;owner_id:string};
function tripAddress(id:string|null){const url=new URL(location.href);url.hash=id?'trip='+id:'';history.replaceState(null,'',url)}
function requestedTrip(){const match=location.hash.match(/^#trip=([a-f0-9-]{36})$/i);return match?.[1]||null}
function TripMap({user,trip,onBack,onSignOut}:{user:User;trip:Trip;onBack:()=>void;onSignOut:()=>Promise<void>}){
 const repository=useMemo(()=>cloudRepository(user.id,trip.id),[user.id,trip.id]);
 return <App user={{id:user.id,email:user.email||''}} repository={repository} onBack={onBack} onSignOut={onSignOut}/>;
}
export function CloudAccess({onLocal}:{onLocal:()=>void}){
 const [user,setUser]=useState<User|null>(null),[checking,setChecking]=useState(true),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [authScreen,setAuthScreen]=useState<'login'|'signup'|'sent'>('login'),[repeatPassword,setRepeatPassword]=useState('');
 const [trips,setTrips]=useState<Trip[]>([]),[loadingTrips,setLoadingTrips]=useState(false),[trip,setTrip]=useState<Trip|null>(null),[tripTitle,setTripTitle]=useState(''),[city,setCity]=useState(''),[memberId,setMemberId]=useState(''),[notice,setNotice]=useState('');
 const activeUser=useRef<string|null>(null);
 useEffect(()=>{
  if(!supabase){setChecking(false);return}let active=true;
  const accept=(next:User|null)=>{if(!active)return;if(activeUser.current!==(next?.id||null)){setTrip(null);setTrips([]);setError('');setNotice('');setPassword('');setRepeatPassword('');setAuthScreen('login');activeUser.current=next?.id||null}setUser(next);setChecking(false)};
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>accept(session?.user||null));
  void supabase.auth.getSession().then(({data,error})=>{if(!active)return;if(error){setError(cloudError(error).message);setChecking(false)}else accept(data.session?.user||null)});
  return()=>{active=false;subscription.unsubscribe()};
 },[]);
 const loadTrips=useCallback(async()=>{
  if(!user)return;const id=user.id;setLoadingTrips(true);setError('');
  try{const {data,error}=await cloudClient().from('trips').select('id,title,city,owner_id').order('created_at').order('id');if(error)throw error;if(activeUser.current!==id)return;
   setTrips(data||[]);const requested=requestedTrip();setTrip(current=>current?(data||[]).find(t=>t.id===current.id)||null:(data||[]).find(t=>t.id===requested)||null);
  }catch(e){if(activeUser.current===id)setError(cloudError(e).message)}finally{if(activeUser.current===id)setLoadingTrips(false)}
 },[user?.id]);
 useEffect(()=>{void loadTrips()},[loadTrips]);
 async function signIn(e:FormEvent){
  e.preventDefault();if(busy)return;
  const address=email.trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)){setError('Введите электронную почту.');return}
  if(!password){setError('Введите пароль.');return}
  setBusy(true);setError('');
  try{const {error}=await cloudClient().auth.signInWithPassword({email:address,password});if(error)throw error;setPassword('');setRepeatPassword('');tripAddress(null)}
  catch(e){setError(cloudError(e).message)}finally{setBusy(false)}
 }
 function changeAuth(screen:'login'|'signup'){setAuthScreen(screen);setPassword('');setRepeatPassword('');setError('')}
 async function register(e:FormEvent){
  e.preventDefault();if(busy)return;
  const address=email.trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)){setError('Введите электронную почту.');return}
  if(password.length<8){setError('Пароль должен содержать не менее 8 символов.');return}
  if(password!==repeatPassword){setError('Пароли не совпадают.');return}
  setBusy(true);setError('');
  try{
   const redirect=new URL(location.href);redirect.hash='';redirect.search='';
   const {data,error}=await cloudClient().auth.signUp({email:address,password,options:{emailRedirectTo:redirect.href}});
   if(error)throw error;
   setEmail(address);setPassword('');setRepeatPassword('');
   if(data.session){setAuthScreen('login');tripAddress(null)}else setAuthScreen('sent');
  }catch(e){setError(cloudError(e).message)}finally{setBusy(false)}
 }
 async function signOut(){setBusy(true);setError('');const {error}=await cloudClient().auth.signOut({scope:'local'});if(error){setError(cloudError(error).message);setBusy(false);return false}setTrip(null);setTrips([]);setPassword('');setRepeatPassword('');setAuthScreen('login');tripAddress(null);setBusy(false);return true}
 async function createTrip(e:FormEvent){e.preventDefault();if(!tripTitle.trim()||busy)return;const id=user!.id;setBusy(true);setError('');
  try{const {error}=await cloudClient().rpc('create_trip',{p_title:tripTitle.trim(),p_city:city.trim()||null});if(error)throw error;if(activeUser.current!==id)return;setTripTitle('');setCity('');await loadTrips()}catch(e){if(activeUser.current===id)setError(cloudError(e).message)}finally{setBusy(false)}
 }
 async function addMember(t:Trip){if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(memberId.trim())){setError('Введите UUID аккаунта друга.');return}setBusy(true);setError('');setNotice('');try{const {error}=await cloudClient().rpc('add_trip_member',{p_trip:t.id,p_user:memberId.trim()});if(error)throw error;setNotice('Участник добавлен. Ему нужно обновить список поездок.');setMemberId('')}catch(e){setError(cloudError(e).message)}finally{setBusy(false)}}
 if(user&&trip)return <TripMap key={user.id+trip.id} user={user} trip={trip} onBack={()=>{tripAddress(null);setTrip(null);void loadTrips()}} onSignOut={async()=>{if(!await signOut())throw new Error('Не удалось выйти. Проверьте соединение и повторите.')}}/>;
 return <main className="access-page"><header className="access-header"><div className="access-brand"><span className="brand-mark">T&amp;T</span><span>Trip Together</span></div>{user&&<Button disabled={busy} onClick={()=>void signOut()}>Выйти</Button>}</header>
 <Paper className="access-panel" p="xl" radius="xl" withBorder><Stack gap="md">
 {checking?<><Title order={1} size="h2">Проверяем вход…</Title><Loader/></>:!supabase?<><Title order={1} size="h2">Подключение не настроено</Title><Text>Добавьте URL проекта и Publishable key в локальные настройки.</Text><Button onClick={onLocal}>Мои прежние места на этом устройстве</Button></>:!user?<>
 <Title order={1} size="h2">{authScreen==='signup'?'Регистрация':authScreen==='sent'?'Подтвердите почту':'Вход в Trip Together'}</Title>
 {authScreen==='sent'?<>
 <Text>Проверьте письмо на {email} и перейдите по ссылке подтверждения.</Text>
 <Text size="sm" c="dimmed">Откройте ссылку в этом же браузере. Если письмо не пришло, проверьте спам. Для уже созданного аккаунта используйте вход.</Text>
 <Button variant="filled" onClick={()=>changeAuth('login')}>К входу</Button>
 <Button variant="subtle" onClick={()=>changeAuth('signup')}>Изменить почту</Button>
 </>:<>
 <form onSubmit={authScreen==='signup'?register:signIn}><Stack>
 <TextInput label="Электронная почта" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} disabled={busy}/>
 <PasswordInput label="Пароль" autoComplete={authScreen==='signup'?'new-password':'current-password'} required value={password} onChange={e=>setPassword(e.target.value)} disabled={busy} description={authScreen==='signup'?'Не менее 8 символов':undefined} visibilityToggleButtonProps={{'aria-label':'Показать или скрыть пароль'}}/>
 {authScreen==='signup'&&<PasswordInput label="Повторите пароль" autoComplete="new-password" required value={repeatPassword} onChange={e=>setRepeatPassword(e.target.value)} disabled={busy} visibilityToggleButtonProps={{'aria-label':'Показать или скрыть повтор пароля'}}/>}
 <Button type="submit" variant="filled" loading={busy} disabled={!email.trim()||!password||(authScreen==='signup'&&!repeatPassword)}>{authScreen==='signup'?'Зарегистрироваться':'Войти'}</Button>
 </Stack></form>
 <Button variant="subtle" disabled={busy} onClick={()=>changeAuth(authScreen==='signup'?'login':'signup')}>{authScreen==='signup'?'Уже есть аккаунт? Войти':'Создать аккаунт'}</Button>
 </>}
 <Button variant="subtle" disabled={busy} onClick={onLocal}>Мои прежние места на этом устройстве</Button><Text size="sm" c="dimmed">Старые записи остаются в браузере. Новые поездки сохраняются в Supabase.</Text>
 </>:<>
 <Title order={1} size="h2">Ваши поездки</Title><Text>{user.email}</Text><Text size="sm" style={{overflowWrap:'anywhere'}}>Ваш ID для добавления в поездку: {user.id}</Text>
 {loadingTrips?<Loader/>:trips.length?trips.map(t=><Paper key={t.id} p="md" withBorder radius="md"><Stack gap="sm"><Button variant="filled" onClick={()=>{setTrip(t);setError('');tripAddress(t.id)}}>{t.title}</Button>{t.city&&<Text size="sm">{t.city}</Text>}{t.owner_id===user.id&&<><TextInput label={`ID друга для поездки «${t.title}»`} value={memberId} onChange={e=>setMemberId(e.target.value)} disabled={busy}/><Button disabled={busy||!memberId.trim()} onClick={()=>void addMember(t)}>Добавить участника</Button></>}</Stack></Paper>):<Text c="dimmed">Поездок пока нет. Создайте первую или попросите друга добавить ваш ID.</Text>}
 <Button variant="subtle" disabled={loadingTrips} onClick={()=>void loadTrips()}>Обновить поездки</Button>
 <form onSubmit={createTrip}><Stack><Title order={2} size="h3">Новая поездка</Title><TextInput label="Название поездки" required maxLength={120} value={tripTitle} onChange={e=>setTripTitle(e.target.value)} disabled={busy}/><TextInput label="Город" value={city} onChange={e=>setCity(e.target.value)} disabled={busy}/><Button type="submit" loading={busy} disabled={!tripTitle.trim()}>Создать поездку</Button></Stack></form>
 </>}
 {notice&&<Alert color="green">{notice}</Alert>}{error&&<Alert color="red" role="alert">{error}</Alert>}
 </Stack></Paper></main>;
}
export function Access(){
 const [local,setLocal]=useState(()=>{try{return !supabase||sessionStorage.getItem('trip-together-data-mode')==='local'}catch{return !supabase}});
 function choose(local:boolean){try{sessionStorage.setItem('trip-together-data-mode',local?'local':'cloud')}catch{}location.hash='';setLocal(local)}
 return local?<MockAccess onCloud={supabase?()=>choose(false):undefined}/>:<CloudAccess onLocal={()=>choose(true)}/>;
}
