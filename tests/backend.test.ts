import {beforeEach, expect, test, vi} from 'vitest';
import {readState, STORAGE_KEY, writeState} from '../src/backend';
import {MemoryStorage} from './support/memory-storage';
import {inlinePhoto, oldState} from './support/fixtures';

let storage: MemoryStorage;
beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
});

test('старое место без адреса читается без изменения ID, фото и сохранённого JSON', () => {
  const json = JSON.stringify(oldState());
  storage.setItem(STORAGE_KEY, json);
  const writes = vi.spyOn(storage, 'setItem');

  const result = readState();

  expect(result).toEqual(oldState());
  expect(result.places[0]).not.toHaveProperty('address');
  expect(result.places[0].id).toBe('legacy-place');
  expect(result.places[0].photos).toEqual([inlinePhoto]);
  expect(storage.getItem(STORAGE_KEY)).toBe(json);
  expect(writes).not.toHaveBeenCalled();
});

test('повреждённый JSON вызывает ошибку и не заменяется пустым набором', () => {
  const broken = '{"places": [';
  storage.setItem(STORAGE_KEY, broken);
  const writes = vi.spyOn(storage, 'setItem');

  expect(() => readState()).toThrow('Не удалось прочитать сохранённые данные');

  expect(storage.getItem(STORAGE_KEY)).toBe(broken);
  expect(writes).not.toHaveBeenCalled();
});

test('при QuotaExceededError прежняя запись остаётся неизменной', () => {
  const json = JSON.stringify(oldState());
  storage.setItem(STORAGE_KEY, json);
  vi.spyOn(storage, 'setItem').mockImplementationOnce(() => {
    throw new DOMException('Storage is full', 'QuotaExceededError');
  });

  expect(() => writeState({places: [], votes: []})).toThrow('хранилище браузера заполнено');

  expect(storage.getItem(STORAGE_KEY)).toBe(json);
  expect(readState()).toEqual(oldState());
});
