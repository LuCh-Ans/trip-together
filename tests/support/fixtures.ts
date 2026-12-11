import type {Place, TripState} from '../../src/backend';

export const inlinePhoto = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';

// Deliberately has no address: this is the older persisted record format.
export const oldPlace: Place = {
  id: 'legacy-place',
  author_id: 'legacy-user',
  author_name: 'Я',
  title: 'Место в Казани',
  description: 'Сходить вместе',
  lat: 55.79,
  lng: 49.1,
  photos: [inlinePhoto],
  trip_id: 'moscow',
};

export function oldState(): TripState {
  return {places: [structuredClone(oldPlace)], votes: []};
}
