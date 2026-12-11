import {vi} from 'vitest';

export const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
export const TRIP_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
export const PLACE_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

type SaveArgs = {
  p_id: string; p_trip: string; p_title: string; p_description: string;
  p_address: string; p_lat: number; p_lng: number;
  p_photos: {id: string}[];
};
type SavedRow = {
  id: string; trip_id: string; author_id: string; title: string;
  description: string; address: string; lat: number; lng: number;
  updated_at: string; profiles: {display_name: string};
  place_photos: {id: string; position: number}[]; votes: [];
};

// Only the Auth, Storage and save/read operations used by this first batch.
// This fake does not implement server validation or pretend to test RLS.
export function cloudSaveClient() {
  const files = new Map<string, Blob>();
  const rows = new Map<string, SavedRow>();
  const failure = {upload: false, replyAfterCommit: false};
  const storage = {
    upload: vi.fn(async (path: string, blob: Blob) => {
      if (failure.upload) return {data: null, error: {message: 'Upload failed'}};
      if (files.has(path)) return {data: null, error: {statusCode: '409', message: 'already exists'}};
      files.set(path, blob);
      return {data: {path}, error: null};
    }),
    download: vi.fn(async (path: string) => ({data: files.get(path) ?? null, error: null})),
    remove: vi.fn(async (paths: string[]) => {
      paths.forEach(path => files.delete(path));
      return {data: [], error: null};
    }),
  };
  const client = {
    auth: {getSession: vi.fn(async () => ({data: {session: {user: {id: USER_ID}}}, error: null}))},
    storage: {from: vi.fn(() => storage)},
    from: vi.fn((table: string) => {
      const filters: [string, unknown][] = [];
      let start = 0, end = 499;
      const query = {
        select() {return query;},
        eq(key: string, value: unknown) {filters.push([key, value]); return query;},
        order() {return query;},
        range(first: number, last: number) {start = first; end = last; return query;},
        then(resolve: (value: {data: object[]; error: null}) => unknown) {
          const data: object[] = table === 'places' ? [...rows.values()] :
            table === 'place_photos' ? [...rows.values()].flatMap(row => row.place_photos.map(photo => ({
              place_id: row.id,
              original_path: `${row.trip_id}/${row.author_id}/${row.id}/${photo.id}/original`,
              thumbnail_path: `${row.trip_id}/${row.author_id}/${row.id}/${photo.id}/thumbnail.png`,
            }))) : (() => {throw new Error(`Unexpected table: ${table}`);})();
          const matches = data.filter(row => filters.every(([key, value]) =>
            (row as Record<string, unknown>)[key] === value));
          return Promise.resolve({data: matches.slice(start, end + 1), error: null}).then(resolve);
        },
      };
      return query;
    }),
    rpc: vi.fn(async (name: string, args: SaveArgs) => {
      if (name !== 'save_place') throw new Error(`Unexpected RPC: ${name}`);
      rows.set(args.p_id, {
        id: args.p_id, trip_id: args.p_trip, author_id: USER_ID,
        title: args.p_title, description: args.p_description, address: args.p_address,
        lat: args.p_lat, lng: args.p_lng, updated_at: '2026-01-01T00:00:00Z',
        profiles: {display_name: 'Демо'},
        place_photos: args.p_photos.map((photo, index) => ({...photo, position: index + 1})),
        votes: [],
      });
      if (failure.replyAfterCommit) {
        failure.replyAfterCommit = false;
        return {data: null, error: {message: 'Response lost after commit'}};
      }
      return {data: args.p_id, error: null};
    }),
  };
  return {client, storage, rows, files, failure};
}
