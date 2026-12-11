import {afterEach, beforeEach, vi} from 'vitest';

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => {
    throw new Error('Network requests are disabled in local tests.');
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});
