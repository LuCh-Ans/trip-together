import {expect, test, vi} from 'vitest';
import {authReturnURL, cleanAuthURL, restoreAuth} from '../src/authReturn';
import {cloudError} from '../src/cloudErrors';
import type {SupabaseClient} from '@supabase/supabase-js';

test('возврат использует разрешённые адреса и не доверяет redirect-параметрам или чужому хосту', () => {
  expect(authReturnURL('https://evil.example/?redirectTo=https://evil.example/')).toBe('https://luch-ans.github.io/trip-together/');
  expect(authReturnURL('http://localhost:5181/dist/#trip=fake', true)).toBe('http://localhost:5181/dist/?auth=recovery');
  expect(authReturnURL('https://luch-ans.github.io/trip-together/?next=https://evil.example/', true)).toBe('https://luch-ans.github.io/trip-together/?auth=recovery');
});

test('из адреса удаляются коды, ошибки и токены; обычный адрес поездки сохраняется', () => {
  expect(cleanAuthURL('https://luch-ans.github.io/trip-together/?code=private&auth=recovery#error=private')).toBe('https://luch-ans.github.io/trip-together/');
  expect(cleanAuthURL('https://luch-ans.github.io/trip-together/#trip=demo')).toContain('#trip=demo');
});

test('параметр recovery без кода не использует старую сессию и не разрешает восстановление', async () => {
  const auth = {getSession: vi.fn(), exchangeCodeForSession: vi.fn()};
  await expect(restoreAuth(auth as unknown as SupabaseClient['auth'], 'https://luch-ans.github.io/trip-together/?auth=recovery')).rejects.toEqual({code: 'invalid_auth_return'});
  expect(auth.getSession).not.toHaveBeenCalled(); expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
});

test('код восстановления должен успешно обменяться на сессию; истёкший код отклоняется', async () => {
  const session = {user: {id: 'test'}};
  const auth = {getSession: vi.fn(), exchangeCodeForSession: vi.fn().mockResolvedValue({data: {session}, error: null})};
  expect(await restoreAuth(auth as unknown as SupabaseClient['auth'], 'https://luch-ans.github.io/trip-together/?auth=recovery&code=once')).toEqual({session, recovery: true});
  expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('once');
  auth.exchangeCodeForSession.mockResolvedValue({data: {session: null}, error: {message: 'private internal details'}});
  await expect(restoreAuth(auth as unknown as SupabaseClient['auth'], 'https://luch-ans.github.io/trip-together/?auth=recovery&code=expired')).rejects.toEqual({code: 'invalid_auth_return'});
});

test('неизвестные ошибки сервера не раскрывают SQL, ключи и внутренние сообщения', () => {
  const message = cloudError({code: 'XX000', message: 'SQL private table password=secret'}).message;
  expect(message).toBe('Не удалось выполнить запрос. Повторите позже.');
  expect(cloudError({code: 'email_not_confirmed'}).message).not.toContain('Auto Confirm');
  expect(cloudError({status: 429}).message).toContain('Слишком много запросов');
});
