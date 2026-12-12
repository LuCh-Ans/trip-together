import {useMemo} from 'react';
import {localRepository} from './repository';
import {demoUser, type DemoAccount} from './demoUsers';
import { Button, Select, Paper, Stack, Text, TextInput, Title } from '@mantine/core';
import { useState, type FormEvent } from 'react';
import App from './App';

const SESSION_KEY = 'trip-together-demo-session';
function sessionAccount():DemoAccount|null {
 try {const saved=sessionStorage.getItem(SESSION_KEY);return saved==='friend'?'friend':saved==='primary'||saved==='1'?'primary':null;} catch {return null;}
}
const MAP_HASH = '#map';

type Screen = 'email' | 'code' | 'trips' | 'map';

function initialScreen(): Screen {
  try {
    if (sessionAccount()) {
      return location.hash === MAP_HASH ? 'map' : 'trips';
    }
  } catch {
    // Browsers that block sessionStorage can still show the demo in memory.
  }
  return 'email';
}

function saveSession(account:DemoAccount|null) {
  try {
    if (account) sessionStorage.setItem(SESSION_KEY, account);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // The screen still changes if persistence is unavailable.
  }
}

function setMapAddress(showMap: boolean) {
  const url = new URL(location.href);
  url.hash = showMap ? MAP_HASH : '';
  history.replaceState(history.state, '', url);
}

export function MockAccess({onCloud}:{onCloud?:()=>void}) {
  const [account,setAccount]=useState<DemoAccount>(()=>sessionAccount()||'primary');
  const user=demoUser(account);
  const repository=useMemo(()=>localRepository(user.id,user.storageKey),[user.id,user.storageKey]);
  const [screen, setScreen] = useState(initialScreen);

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    saveSession(account);
    setMapAddress(false);
    setScreen('trips');
  }

  function signOut() {
    saveSession(null);
    setMapAddress(false);
    setScreen('email');
  }

  function openMap() {
    setMapAddress(true);
    setScreen('map');
  }

  if (screen === 'map') return <App key={account} user={user} repository={repository} onSignOut={signOut} />;

  return (
    <main className="access-page">
      <header className="access-header">
        <div className="access-brand">
          <span className="brand-mark" aria-hidden="true">T&amp;T</span>
          <span>Trip Together</span>
        </div>
        {screen === 'trips' && <Button onClick={signOut}>Выйти</Button>}
      </header>
      <Paper className="access-panel" p="xl" radius="xl" withBorder>
        {screen === 'email' && (
          <Stack gap="md">
            <Title order={1} size="h2">Вход в Trip Together</Title>
            <Text c="dimmed">Войдите, чтобы открыть свои поездки.</Text>
            <Select label="Демопользователь" value={account} allowDeselect={false} onChange={value=>{if(value==='primary'||value==='friend')setAccount(value);}} data={[{value:'primary',label:'Я — demo@example.com'},{value:'friend',label:'Друг — friend@example.com'}]} />
            <TextInput label="Электронная почта" type="email" value={user.email} readOnly />
            <Button variant="filled" onClick={() => setScreen('code')}>Отправить код</Button>
            {onCloud&&<Button variant="subtle" onClick={onCloud}>Войти в Supabase</Button>}
            <Text c="dimmed" size="sm">Демонстрационный вход не защищает данные на этом устройстве. Письма не отправляются.</Text>
          </Stack>
        )}
        {screen === 'code' && (
          <form onSubmit={signIn}>
            <Stack gap="md">
              <Title order={1} size="h2">Введите код</Title>
              <Text c="dimmed">{user.email}</Text>
              <TextInput autoFocus label="Код из письма" inputMode="numeric" maxLength={6} />
              <Button type="submit" variant="filled">Отправить</Button>
              <Button type="button" variant="subtle" onClick={() => setScreen('email')}>Назад</Button>
            </Stack>
          </form>
        )}
        {screen === 'trips' && (
          <Stack gap="md">
            <Title order={1} size="h2">Ваши поездки</Title>
            <Text>{user.name} · {user.email}</Text>
            <Button variant="filled" onClick={openMap}>Текущая поездка</Button>
          </Stack>
        )}
      </Paper>
    </main>
  );
}
