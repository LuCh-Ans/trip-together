import {beforeEach, describe, expect, test, vi} from 'vitest';
import {localRepository} from '../src/repository';
import {cloudRepository} from '../src/cloudRepository';
import {PRIMARY_STORAGE_KEY, SECOND_STORAGE_KEY} from '../src/demoUsers';
import {cloudClient} from '../src/supabase';
import {MemoryStorage} from './support/memory-storage';
import {inlinePhoto, oldPlace, oldState} from './support/fixtures';
import {cloudSaveClient, PLACE_ID, TRIP_ID, USER_ID} from './support/cloud-save-client';

vi.mock('../src/supabase', () => ({
  cloudClient: vi.fn(),
  cloudError: (error: {message: string}) => new Error(error.message),
}));

let memory: MemoryStorage;
beforeEach(() => {
  memory = new MemoryStorage();
  vi.stubGlobal('localStorage', memory);
});

describe('локальные голоса', () => {
  test('за собственное место голосовать нельзя: состояние не меняется', async () => {
    const initial = JSON.stringify(oldState());
    memory.setItem(PRIMARY_STORAGE_KEY, initial);
    const repo = localRepository(oldPlace.author_id, PRIMARY_STORAGE_KEY);
    const writes = vi.spyOn(memory, 'setItem');

    await expect(repo.vote(oldPlace, 1)).rejects.toThrow('Голосование недоступно');

    expect(memory.getItem(PRIMARY_STORAGE_KEY)).toBe(initial);
    expect(writes).not.toHaveBeenCalled();
  });

  test('чужой голос добавляется, заменяется и снимается; второй набор не меняется', async () => {
    memory.setItem(PRIMARY_STORAGE_KEY, JSON.stringify(oldState()));
    const second = JSON.stringify({places: [], votes: []});
    memory.setItem(SECOND_STORAGE_KEY, second);
    const repo = localRepository('voter', PRIMARY_STORAGE_KEY);

    await repo.vote(oldPlace, 1);
    expect((await repo.read()).votes).toEqual([{place_id: oldPlace.id, user_id: 'voter', value: 1}]);
    await repo.vote(oldPlace, -1);
    expect((await repo.read()).votes).toEqual([{place_id: oldPlace.id, user_id: 'voter', value: -1}]);
    await repo.vote(oldPlace, -1);
    expect((await repo.read()).votes).toEqual([]);
    expect((await repo.read()).places).toEqual(oldState().places);
    expect(memory.getItem(SECOND_STORAGE_KEY)).toBe(second);
  });
});

describe('облачное сохранение с подменённым клиентом', () => {
  const draft = {title: 'Казань', description: 'Прогулка', address: 'Кремль', lat: 55.79, lng: 49.1};
  let server: ReturnType<typeof cloudSaveClient>;
  let file: File;

  beforeEach(() => {
    server = cloudSaveClient();
    vi.mocked(cloudClient).mockReturnValue(server.client as unknown as ReturnType<typeof cloudClient>);
    const bytes = Uint8Array.from(atob(inlinePhoto.split(',')[1]), char => char.charCodeAt(0));
    file = new File([bytes], 'demo.png', {type: 'image/png'});
    // Real preparePhoto keeps original bytes. Only image decoding/canvas is replaced.
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({width: 1, height: 1, close() {}})));
    vi.stubGlobal('document', {createElement: () => ({
      getContext: () => ({drawImage() {}}),
      toBlob: (callback: (blob: Blob) => void) => callback(new Blob(['preview'], {type: 'image/png'})),
    })});
    memory.setItem(PRIMARY_STORAGE_KEY, JSON.stringify(oldState()));
    memory.setItem(SECOND_STORAGE_KEY, JSON.stringify({places: [], votes: []}));
  });

  test('ошибка загрузки фото не вызывает RPC и не создаёт неполное место', async () => {
    const primary = memory.getItem(PRIMARY_STORAGE_KEY);
    const second = memory.getItem(SECOND_STORAGE_KEY);
    server.failure.upload = true;
    const repo = cloudRepository(USER_ID, TRIP_ID);

    await expect(repo.save(draft, [file], undefined, PLACE_ID)).rejects.toThrow('Upload failed');

    expect(server.client.rpc).not.toHaveBeenCalled();
    expect(server.rows.size).toBe(0);
    expect(server.files.size).toBe(0);
    expect(memory.getItem(PRIMARY_STORAGE_KEY)).toBe(primary);
    expect(memory.getItem(SECOND_STORAGE_KEY)).toBe(second);
  });

  test('потерянный ответ: повтор использует те же ID, оставляет одну запись и исходное фото', async () => {
    const primary = memory.getItem(PRIMARY_STORAGE_KEY);
    const second = memory.getItem(SECOND_STORAGE_KEY);
    const repo = cloudRepository(USER_ID, TRIP_ID);
    server.failure.replyAfterCommit = true;

    await expect(repo.save(draft, [file], undefined, PLACE_ID)).rejects.toThrow('Response lost after commit');
    expect(server.rows.size).toBe(1);
    expect(server.files.size).toBe(2);
    expect(server.storage.remove).not.toHaveBeenCalled();
    const firstArgs = structuredClone(server.client.rpc.mock.calls[0][1]);
    const paths = [...server.files.keys()];

    await repo.save(draft, [file], undefined, PLACE_ID);

    expect(server.client.rpc).toHaveBeenCalledTimes(2);
    expect(server.client.rpc.mock.calls[1][1]).toEqual(firstArgs);
    expect(server.rows.size).toBe(1);
    expect([...server.files.keys()]).toEqual(paths);
    const result = await repo.read();
    expect(result.places).toHaveLength(1);
    expect(result.places[0]).toMatchObject({id: PLACE_ID, ...draft});
    const original = server.files.get(paths.find(path => path.endsWith('/original'))!)!;
    expect(new Uint8Array(await original.arrayBuffer())).toEqual(new Uint8Array(await file.arrayBuffer()));
    expect(server.storage.remove).not.toHaveBeenCalled();
    expect(memory.getItem(PRIMARY_STORAGE_KEY)).toBe(primary);
    expect(memory.getItem(SECOND_STORAGE_KEY)).toBe(second);
  });
});
