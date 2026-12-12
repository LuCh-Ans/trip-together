// @vitest-environment happy-dom
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MantineProvider} from '@mantine/core';
import {CloudAuthForm} from '../src/CloudAuthForm';
const fake = vi.hoisted(() => ({auth: {
  signUp: vi.fn(async () => ({data: {session: null}, error: null})),
  signInWithPassword: vi.fn(async () => ({error: null})),
  resetPasswordForEmail: vi.fn(async () => ({error: null})),
  updateUser: vi.fn(async () => ({error: null})),
  signOut: vi.fn(async () => ({error: null})),
}}));
vi.mock('../src/supabase', async () => ({cloudClient: () => fake, cloudError: (await import('../src/cloudErrors')).cloudError}));
beforeEach(() => {history.replaceState(null, '', '/dist/');});
afterEach(() => cleanup());
function open(recovery = false) {
  const completed = vi.fn(); render(<MantineProvider><CloudAuthForm recovery={recovery} onCompleted={completed}/></MantineProvider>); return completed;
}
function fill(label: RegExp, value: string) {fireEvent.change(screen.getByLabelText(label), {target: {value}});}

test('регистрация отклоняет короткий пароль и несовпадающий повтор до API; подтверждённые значения отправляет без повторного пароля', async () => {
  open(); fireEvent.click(screen.getByRole('button', {name: 'Создать аккаунт'}));
  fill(/^Электронная почта/, 'fiction@example.org'); fill(/^Пароль/, 'short'); fill(/^Повторите пароль/, 'short');
  fireEvent.submit(screen.getByRole('button', {name: 'Зарегистрироваться'}).closest('form')!);
  await screen.findByText('Пароль должен содержать не менее 12 символов.'); expect(fake.auth.signUp).not.toHaveBeenCalled();
  fill(/^Пароль/, 'Long-fiction-password1'); fill(/^Повторите пароль/, 'different');
  fireEvent.submit(screen.getByRole('button', {name: 'Зарегистрироваться'}).closest('form')!);
  await screen.findByText('Пароли не совпадают.'); expect(fake.auth.signUp).not.toHaveBeenCalled();
  fill(/^Повторите пароль/, 'Long-fiction-password1');
  fireEvent.submit(screen.getByRole('button', {name: 'Зарегистрироваться'}).closest('form')!);
  await waitFor(() => expect(fake.auth.signUp).toHaveBeenCalledWith({email: 'fiction@example.org', password: 'Long-fiction-password1', options: {emailRedirectTo: 'https://luch-ans.github.io/trip-together/'}}));
  await screen.findByText(/Проверьте почту и откройте ссылку/);
  expect((screen.getByLabelText(/^Пароль/) as HTMLInputElement).value).toBe('');
});

test('восстановление даёт нейтральное сообщение и блокирует повтор на минуту', async () => {
  open(); fireEvent.click(screen.getByRole('button', {name: 'Забыли пароль?'}));
  fill(/^Электронная почта/, 'fiction@example.org'); fireEvent.click(screen.getByRole('button', {name: 'Отправить ссылку'}));
  await screen.findByText(/Если аккаунт с этой почтой существует/);
  expect(fake.auth.resetPasswordForEmail).toHaveBeenCalledWith('fiction@example.org', {redirectTo: 'https://luch-ans.github.io/trip-together/?auth=recovery'});
  expect((screen.getByRole('button', {name: /Повторить через/}) as HTMLButtonElement).disabled).toBe(true);
});

test('подтверждённое восстановление меняет пароль и завершает сессии', async () => {
  const completed = open(true); fill(/^Новый пароль/, 'Another-fiction-password1'); fill(/^Повторите пароль/, 'Another-fiction-password1');
  fireEvent.click(screen.getByRole('button', {name: 'Сохранить пароль'}));
  await waitFor(() => expect(completed).toHaveBeenCalledWith('Пароль изменён. Войдите с новым паролем.'));
  expect(fake.auth.updateUser).toHaveBeenCalledWith({password: 'Another-fiction-password1'});
  expect(fake.auth.signOut).toHaveBeenCalledWith({scope: 'global'});
});


test('после ошибки выхода повторяется только выход, а пароль повторно не меняется', async () => {
  fake.auth.signOut.mockRejectedValueOnce(new Error('offline'));
  const completed = open(true); fill(/^Новый пароль/, 'Another-fiction-password1'); fill(/^Повторите пароль/, 'Another-fiction-password1');
  fireEvent.click(screen.getByRole('button', {name: 'Сохранить пароль'}));
  await screen.findByText('Пароль уже изменён. Не удалось завершить сеансы — повторите выход.');
  expect(completed).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', {name: 'Повторить выход'}));
  await waitFor(() => expect(completed).toHaveBeenCalled());
  expect(fake.auth.updateUser).toHaveBeenCalledTimes(1);
  expect(fake.auth.signOut).toHaveBeenCalledTimes(2);
});
