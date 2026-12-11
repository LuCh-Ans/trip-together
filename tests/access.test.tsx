// @vitest-environment happy-dom
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {MantineProvider} from '@mantine/core';
import {CloudAccess} from '../src/CloudAccess';

const fake = vi.hoisted(() => {
  const user = {id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', email: 'demo@example.org'};
  type Session = {user: typeof user} | null;
  let session: Session = null;
  let listener: ((event: string, session: Session) => void) | undefined;
  const trip = {id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', owner_id: user.id, title: 'Демопоездка', city: 'Казань'};
  const client = {
    auth: {
      getSession: vi.fn(async () => ({data: {session}, error: null})),
      onAuthStateChange: vi.fn((callback: typeof listener) => {
        listener = callback;
        return {data: {subscription: {unsubscribe: () => {listener = undefined;}}}};
      }),
      signInWithPassword: vi.fn(async () => {
        session = {user}; listener?.('SIGNED_IN', session);
        return {data: {session}, error: null};
      }),
      signOut: vi.fn(async () => {
        session = null; listener?.('SIGNED_OUT', session);
        return {error: null};
      }),
    },
    from: vi.fn(() => ({select: () => ({order: () => ({order: async () => ({data: [trip], error: null})})})})),
  };
  const repository = {
    kind: 'cloud',
    read: vi.fn(async () => ({places: [], votes: []})),
    cleanup: vi.fn(async () => {}), subscribe: () => () => {},
  };
  return {client, repository, trip, reset: () => {session = null; listener = undefined;}};
});

vi.mock('../src/supabase', () => ({
  supabase: fake.client, cloudClient: () => fake.client,
  cloudError: (error: {message: string}) => new Error(error.message),
}));
vi.mock('../src/cloudRepository', () => ({cloudRepository: () => fake.repository}));
vi.mock('../src/Map', () => ({MapView: () => 'Тестовая карта'}));

beforeEach(() => {
  fake.reset();
  localStorage.clear(); sessionStorage.clear();
  history.replaceState(null, '', '/');
});
afterEach(() => cleanup());

function openAccess() {
  render(<MantineProvider><CloudAccess onLocal={() => {}}/></MantineProvider>);
}

test('гость с прямой ссылкой на поездку видит только вход; запросов поездок и карты нет', async () => {
  history.replaceState(null, '', `/#trip=${fake.trip.id}`);
  openAccess();

  await screen.findByRole('heading', {name: 'Вход в Trip Together'});

  expect(screen.queryByRole('heading', {name: 'Ваши поездки'})).toBeNull();
  expect(screen.queryByText(fake.trip.title)).toBeNull();
  expect(screen.queryByText('Тестовая карта')).toBeNull();
  expect(fake.client.from).not.toHaveBeenCalled();
  expect(fake.repository.read).not.toHaveBeenCalled();
});

test('вход открывает поездку и карту; успешный выход скрывает данные и очищает адрес поездки', async () => {
  openAccess();
  await screen.findByRole('heading', {name: 'Вход в Trip Together'});
  fireEvent.change(screen.getByLabelText(/^Электронная почта/), {target: {value: 'demo@example.org'}});
  fireEvent.change(screen.getByLabelText(/^Пароль/), {target: {value: 'test-password-123'}});
  fireEvent.click(screen.getByRole('button', {name: 'Войти'}));
  fireEvent.click(await screen.findByRole('button', {name: fake.trip.title}));
  await screen.findByText('Тестовая карта');
  expect(fake.client.auth.signInWithPassword).toHaveBeenCalledWith({
    email: 'demo@example.org', password: 'test-password-123',
  });
  expect(location.hash).toBe(`#trip=${fake.trip.id}`);

  fireEvent.click(screen.getByRole('button', {name: 'Выйти'}));

  await screen.findByRole('heading', {name: 'Вход в Trip Together'});
  expect(fake.client.auth.signOut).toHaveBeenCalledWith({scope: 'local'});
  expect(screen.queryByText('Тестовая карта')).toBeNull();
  expect(screen.queryByText(fake.trip.title)).toBeNull();
  expect(screen.queryByRole('heading', {name: 'Ваши поездки'})).toBeNull();
  expect(location.hash).toBe('');
});
