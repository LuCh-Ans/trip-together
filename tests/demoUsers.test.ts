import {expect, test, vi} from 'vitest';
import {demoUser, PRIMARY_STORAGE_KEY, SECOND_STORAGE_KEY} from '../src/demoUsers';
import {localRepository} from '../src/repository';
import {MemoryStorage} from './support/memory-storage';
import {oldState} from './support/fixtures';

test('прежний ID первого аккаунта сохраняется, два аккаунта читают разные наборы', async () => {
  const storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
  storage.setItem('moscow-participant', 'legacy-user');
  const primaryJson = JSON.stringify(oldState());
  const friendJson = JSON.stringify({places: [], votes: []});
  storage.setItem(PRIMARY_STORAGE_KEY, primaryJson);
  storage.setItem(SECOND_STORAGE_KEY, friendJson);
  const writes = vi.spyOn(storage, 'setItem');

  const primary = demoUser('primary');
  const friend = demoUser('friend');

  expect(primary.id).toBe('legacy-user');
  expect(friend.id).not.toBe(primary.id);
  expect(primary.storageKey).toBe(PRIMARY_STORAGE_KEY);
  expect(friend.storageKey).toBe(SECOND_STORAGE_KEY);
  expect(await localRepository(primary.id, primary.storageKey).read()).toEqual(oldState());
  expect(await localRepository(friend.id, friend.storageKey).read()).toEqual({places: [], votes: []});
  expect(storage.getItem(PRIMARY_STORAGE_KEY)).toBe(primaryJson);
  expect(storage.getItem(SECOND_STORAGE_KEY)).toBe(friendJson);
  expect(writes).not.toHaveBeenCalled();
});
