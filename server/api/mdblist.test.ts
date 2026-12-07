import MdblistAPI, { normalizeMdblistRef } from '@server/api/mdblist';
import cacheManager from '@server/lib/cache';
import type {
  AxiosAdapter,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from 'axios';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

class TestMdblistAPI extends MdblistAPI {
  public requests: InternalAxiosRequestConfig[] = [];

  public respondWith(data: unknown): void {
    const adapter: AxiosAdapter = async (config) => {
      this.requests.push(config);
      return {
        data,
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      } as AxiosResponse;
    };
    this.axios.defaults.adapter = adapter;
  }
}

describe('normalizeMdblistRef', () => {
  it('accepts numeric ids', () => {
    assert.equal(normalizeMdblistRef(' 3087 '), '3087');
  });

  it('accepts username/slug', () => {
    assert.equal(
      normalizeMdblistRef('garycrawfordgc/latest-tv-shows'),
      'garycrawfordgc/latest-tv-shows'
    );
  });

  it('reduces mdblist.com URLs to username/slug', () => {
    assert.equal(
      normalizeMdblistRef(
        'https://mdblist.com/lists/garycrawfordgc/latest-tv-shows?sort=rank'
      ),
      'garycrawfordgc/latest-tv-shows'
    );
  });

  it('accepts official lists', () => {
    assert.equal(
      normalizeMdblistRef('official:trending-movies'),
      'official:trending-movies'
    );
  });

  it('rejects anything else', () => {
    assert.equal(normalizeMdblistRef(''), null);
    assert.equal(normalizeMdblistRef('../../settings'), null);
    assert.equal(normalizeMdblistRef('a/b/c'), null);
  });
});

describe('MdblistAPI.getListItems', () => {
  afterEach(() => {
    cacheManager.getCache('mdblist').flush();
  });

  it('merges movie and show buckets by rank and maps shows to tv', async () => {
    const api = new TestMdblistAPI('test-key');
    api.respondWith({
      movies: [
        { id: 917496, rank: 1, mediatype: 'movie', ids: { tmdb: 917496 } },
        { id: 100, rank: 3, mediatype: 'movie' },
      ],
      shows: [{ id: 258902, rank: 2, mediatype: 'show' }],
    });

    const items = await api.getListItems('garycrawfordgc/latest-tv-shows');

    assert.deepEqual(items, [
      { tmdbId: 917496, mediaType: 'movie' },
      { tmdbId: 258902, mediaType: 'tv' },
      { tmdbId: 100, mediaType: 'movie' },
    ]);
    assert.equal(
      api.requests[0].url,
      '/lists/garycrawfordgc/latest-tv-shows/items'
    );
    assert.equal(api.requests[0].params.apikey, 'test-key');
  });

  it('reads a unified array and drops duplicates', async () => {
    const api = new TestMdblistAPI('test-key');
    api.respondWith([
      { id: 1, mediatype: 'movie' },
      { id: 2, mediatype: 'show' },
      { id: 1, mediatype: 'movie' },
      { mediatype: 'movie' },
    ]);

    const items = await api.getListItems('3087');

    assert.deepEqual(items, [
      { tmdbId: 1, mediaType: 'movie' },
      { tmdbId: 2, mediaType: 'tv' },
    ]);
    assert.equal(api.requests[0].url, '/lists/3087/items');
  });

  it('uses the official list endpoint', async () => {
    const api = new TestMdblistAPI('test-key');
    api.respondWith({ movies: [], shows: [] });

    await api.getListItems('official:trending-movies');

    assert.equal(api.requests[0].url, '/lists/official/trending-movies/items');
  });
});

describe('MdblistAPI.browseLists', () => {
  afterEach(() => {
    cacheManager.getCache('mdblist').flush();
  });

  it('keeps up to three posters whether MDBList sends a list or one URL', async () => {
    const api = new TestMdblistAPI('test-key');
    api.respondWith([
      {
        id: 2194,
        name: 'Latest TV Shows',
        slug: 'latest-tv-shows',
        user_name: 'garycrawfordgc',
        items: 300,
        poster: ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg'],
      },
      { id: 7, name: 'One', slug: 'one', user_name: 'u', poster: 'x.jpg' },
      { id: 8, name: 'None', slug: 'none', user_name: 'u', poster: null },
    ]);

    const { lists, hasMore } = await api.browseLists({
      section: 'top',
      page: 1,
      pageSize: 20,
    });

    assert.equal(hasMore, false);
    assert.deepEqual(lists[0].posters, ['a.jpg', 'b.jpg', 'c.jpg']);
    assert.equal(lists[0].ref, 'garycrawfordgc/latest-tv-shows');
    assert.deepEqual(lists[1].posters, ['x.jpg']);
    assert.deepEqual(lists[2].posters, []);
  });
});
