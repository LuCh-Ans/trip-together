import {useEffect, useState, type FormEvent} from 'react';
import {Alert, Button, PasswordInput, Stack, Text, TextInput, Title} from '@mantine/core';
import {cloudClient, cloudError} from './supabase';
import {authReturnURL, MIN_PASSWORD_LENGTH} from './authReturn';

type Mode = 'login' | 'signup' | 'reset' | 'password' | 'finish';
export function CloudAuthForm({recovery = false, onCompleted}: {recovery?: boolean; onCompleted: (message: string) => void}) {
  const [mode, setMode] = useState<Mode>(recovery ? 'password' : 'login');
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {setMode(recovery ? 'password' : 'login'); setPassword(''); setRepeat('');}, [recovery]);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  function change(next: Mode) {setMode(next); setPassword(''); setRepeat(''); setError(''); setNotice('');}
  async function finishLogout() {
    const {error} = await cloudClient().auth.signOut({scope: 'global'});
    if (error) throw error;
    setMode('login'); onCompleted('Пароль изменён. Войдите с новым паролем.');
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy || (mode === 'reset' && cooldown)) return;
    if (mode === 'finish') {
      setBusy(true); setError('');
      try {await finishLogout();} catch {setError('Пароль уже изменён. Не удалось завершить сеансы — повторите выход.');} finally {setBusy(false);}
      return;
    }
    const address = email.trim();
    if (mode !== 'password' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {setError('Введите электронную почту.'); return;}
    if (mode === 'password' && !recovery) return;
    if (mode === 'signup' || mode === 'password') {
      if (password.length < MIN_PASSWORD_LENGTH) {setError('Пароль должен содержать не менее 12 символов.'); return;}
      if (password !== repeat) {setError('Пароли не совпадают.'); return;}
    }
    setBusy(true); setError(''); setNotice('');
    try {
      const auth = cloudClient().auth;
      if (mode === 'login') {
        const {error} = await auth.signInWithPassword({email: address, password}); if (error) throw error;
        setPassword('');
      } else if (mode === 'signup') {
        const {error} = await auth.signUp({email: address, password, options: {emailRedirectTo: authReturnURL(location.href)}});
        if (error) throw error;
        setPassword(''); setRepeat('');
        setNotice('Проверьте почту и откройте ссылку в этом же браузере. Если аккаунт уже существует, используйте вход или восстановление пароля.');
        setMode('login');
      } else if (mode === 'reset') {
        const {error} = await auth.resetPasswordForEmail(address, {redirectTo: authReturnURL(location.href, true)});
        if (error) throw error;
        setCooldown(60);
        setNotice('Если аккаунт с этой почтой существует, придёт письмо со ссылкой. Откройте её в этом же браузере.');
      } else {
        const {error} = await auth.updateUser({password}); if (error) throw error;
        setPassword(''); setRepeat('');
        setMode('finish');
        try {await finishLogout();} catch {setError('Пароль уже изменён. Не удалось завершить сеансы — повторите выход.');}
      }
    } catch (error) {setError(cloudError(error).message);} finally {setBusy(false);}
  }
  const titles = {login: 'Вход в Trip Together', signup: 'Регистрация', reset: 'Восстановление пароля', password: 'Новый пароль', finish: 'Пароль изменён'};
  return <Stack>
    <Title order={1} size="h2">{titles[mode]}</Title>
    <form onSubmit={submit}><Stack>
      {mode !== 'password' && mode !== 'finish' && <TextInput label="Электронная почта" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} disabled={busy}/>}
      {mode !== 'reset' && mode !== 'finish' && <PasswordInput label={mode === 'password' ? 'Новый пароль' : 'Пароль'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required value={password} onChange={e => setPassword(e.target.value)} disabled={busy} description={mode !== 'login' ? 'Не менее 12 символов. Используйте уникальный пароль.' : undefined} visibilityToggleButtonProps={{'aria-label': 'Показать или скрыть пароль'}}/>}
      {(mode === 'signup' || mode === 'password') && <PasswordInput label="Повторите пароль" autoComplete="new-password" required value={repeat} onChange={e => setRepeat(e.target.value)} disabled={busy}/>}
      <Button type="submit" variant="filled" loading={busy} disabled={busy || (mode !== 'finish' && (mode === 'password' ? !password || !repeat : !email.trim() || (mode !== 'reset' && !password)) || (mode === 'reset' && cooldown > 0))}>
        {mode === 'finish' ? 'Повторить выход' : mode === 'login' ? 'Войти' : mode === 'signup' ? 'Зарегистрироваться' : mode === 'password' ? 'Сохранить пароль' : cooldown ? `Повторить через ${cooldown} с` : 'Отправить ссылку'}
      </Button>
    </Stack></form>
    {mode === 'login' ? <><Button variant="subtle" disabled={busy} onClick={() => change('signup')}>Создать аккаунт</Button><Button variant="subtle" disabled={busy} onClick={() => change('reset')}>Забыли пароль?</Button></> : (mode === 'signup' || mode === 'reset') && <Button variant="subtle" disabled={busy} onClick={() => change('login')}>К входу</Button>}
    {mode === 'password' && <Text size="sm" c="dimmed">После сохранения потребуется снова войти. Прежние поездки и фото останутся.</Text>}
    {notice && <Alert color="green" role="status">{notice}</Alert>}{error && <Alert color="red" role="alert">{error}</Alert>}
  </Stack>;
}
