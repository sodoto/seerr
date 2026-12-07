import ExternalAPI from '@server/api/externalapi';
import cacheManager from '@server/lib/cache';
import { getSettings } from '@server/lib/settings';

// MDBList allows 1,000 requests a day on the free tier, shared by every key
// on the account, so everything is cached for an hour.
const LIST_TTL = 3600;

// A list is read whole, up to MDBList's per-page cap, and paged locally.
const MAX_LIST_ITEMS = 1000;

export type MdblistBrowseSection = 'top' | 'curated' | 'official' | 'search';

export interface MdblistListInfo {
  id: number;
  name: string;
  slug: string;
  description?: string;
  userName?: string;
  mediatype?: string;
  items: number;
  movies?: number;
  shows?: number;
  likes?: number;
  // Up to three poster URLs, for a collage.
  posters: string[];
  // What a Discover slider stores to find this list again.
  ref: string;
}

export interface MdblistListItem {
  tmdbId: number;
  mediaType: 'movie' | 'tv';
}

interface MdblistRawItem {
  id?: number;
  rank?: number;
  mediatype?: string;
  media_type?: string;
  tmdb_id?: number;
  tmdb?: number;
  ids?: { tmdb?: number | null };
}

interface MdblistRawItemsResponse {
  movies?: MdblistRawItem[];
  shows?: MdblistRawItem[];
  items?: MdblistRawItem[];
}

interface MdblistRawList {
  id: number;
  name: string;
  slug: string;
  description?: string;
  user_name?: string;
  mediatype?: string;
  media?: string;
  items?: number;
  movies?: number;
  shows?: number;
  likes?: number;
  // A single URL, or a list of the first items' poster URLs.
  poster?: string | string[] | null;
}

/**
 * A slider stores a list as one of:
 *   - a numeric MDBList list id, e.g. `3087`
 *   - `username/list-slug`, e.g. `garycrawfordgc/latest-tv-shows`
 *   - `official:slug` for an MDBList official list
 *   - a mdblist.com list URL, which is reduced to `username/list-slug`
 */
export const normalizeMdblistRef = (input: string): string | null => {
  const value = input.trim();

  if (/^\d+$/.test(value)) {
    return value;
  }

  const official = value.match(/^official:([\w-]+)$/i);
  if (official) {
    return `official:${official[1]}`;
  }

  const url = value.match(/mdblist\.com\/lists\/([\w.-]+)\/([\w-]+)/i);
  if (url) {
    return `${url[1]}/${url[2]}`;
  }

  const userList = value.match(/^([\w.-]+)\/([\w-]+)$/);
  if (userList) {
    return `${userList[1]}/${userList[2]}`;
  }

  return null;
};

const itemsPathForRef = (ref: string): string => {
  if (/^\d+$/.test(ref)) {
    return `/lists/${ref}/items`;
  }

  if (ref.startsWith('official:')) {
    return `/lists/official/${encodeURIComponent(
      ref.slice('official:'.length)
    )}/items`;
  }

  const [user, slug] = ref.split('/');
  return `/lists/${encodeURIComponent(user)}/${encodeURIComponent(slug)}/items`;
};

const toItem = (
  raw: MdblistRawItem,
  fallbackType?: 'movie' | 'tv'
): MdblistListItem | null => {
  const tmdbId = raw.ids?.tmdb ?? raw.tmdb_id ?? raw.tmdb ?? raw.id;
  const type = raw.mediatype ?? raw.media_type;
  const mediaType =
    type === 'show' || type === 'tv'
      ? 'tv'
      : type === 'movie'
        ? 'movie'
        : fallbackType;

  if (!tmdbId || !mediaType) {
    return null;
  }

  return { tmdbId: Number(tmdbId), mediaType };
};

const mapList = (raw: MdblistRawList, official = false): MdblistListInfo => ({
  id: raw.id,
  name: raw.name,
  slug: raw.slug,
  description: raw.description || undefined,
  userName: raw.user_name,
  mediatype: raw.mediatype ?? raw.media,
  items: raw.items ?? (raw.movies ?? 0) + (raw.shows ?? 0),
  movies: raw.movies,
  shows: raw.shows,
  likes: raw.likes,
  posters: (Array.isArray(raw.poster) ? raw.poster : [raw.poster])
    .filter((url): url is string => typeof url === 'string' && !!url)
    .slice(0, 3),
  ref: official
    ? `official:${raw.slug}`
    : raw.user_name
      ? `${raw.user_name}/${raw.slug}`
      : String(raw.id),
});

class MdblistAPI extends ExternalAPI {
  constructor(apiKey = getSettings().main.mdblistApiKey) {
    super(
      'https://api.mdblist.com',
      { apikey: apiKey },
      {
        nodeCache: cacheManager.getCache('mdblist').data,
        timeout: 20000,
      }
    );
  }

  public static isConfigured(): boolean {
    return !!getSettings().main.mdblistApiKey;
  }

  public async getListItems(ref: string): Promise<MdblistListItem[]> {
    const data = await this.get<MdblistRawItemsResponse | MdblistRawItem[]>(
      itemsPathForRef(ref),
      { params: { limit: MAX_LIST_ITEMS, unified: true } },
      LIST_TTL
    );

    let items: MdblistListItem[];

    if (Array.isArray(data)) {
      items = data
        .map((raw) => toItem(raw))
        .filter((item): item is MdblistListItem => !!item);
    } else if (data.items) {
      items = data.items
        .map((raw) => toItem(raw))
        .filter((item): item is MdblistListItem => !!item);
    } else {
      // Separate movie and show buckets: merge them by rank.
      const ranked = [
        ...(data.movies ?? []).map((raw) => ({
          rank: raw.rank ?? Number.MAX_SAFE_INTEGER,
          item: toItem(raw, 'movie'),
        })),
        ...(data.shows ?? []).map((raw) => ({
          rank: raw.rank ?? Number.MAX_SAFE_INTEGER,
          item: toItem(raw, 'tv'),
        })),
      ].sort((a, b) => a.rank - b.rank);

      items = ranked
        .map((entry) => entry.item)
        .filter((item): item is MdblistListItem => !!item);
    }

    const seen = new Set<string>();
    return items.filter((item) => {
      const key = `${item.mediaType}-${item.tmdbId}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  public async getListInfo(ref: string): Promise<MdblistListInfo | null> {
    if (ref.startsWith('official:')) {
      const slug = ref.slice('official:'.length);
      const lists = await this.getOfficialLists();
      return lists.find((list) => list.slug === slug) ?? null;
    }

    const path = /^\d+$/.test(ref)
      ? `/lists/${ref}`
      : `/lists/${ref
          .split('/')
          .map((part) => encodeURIComponent(part))
          .join('/')}`;

    const data = await this.get<MdblistRawList | MdblistRawList[]>(
      path,
      {},
      LIST_TTL
    );
    const raw = Array.isArray(data) ? data[0] : data;

    return raw ? mapList(raw) : null;
  }

  public async getOfficialLists(): Promise<MdblistListInfo[]> {
    const data = await this.get<MdblistRawList[]>(
      '/lists/official',
      {},
      LIST_TTL
    );

    return (data ?? []).map((raw) => mapList(raw, true));
  }

  public async browseLists({
    section,
    page,
    query,
    pageSize = 20,
  }: {
    section: Exclude<MdblistBrowseSection, 'official'>;
    page: number;
    query?: string;
    pageSize?: number;
  }): Promise<{ lists: MdblistListInfo[]; hasMore: boolean }> {
    const path = section === 'search' ? '/lists/search' : `/lists/${section}`;

    // Ask for one extra list to learn whether there is another page.
    const data = await this.get<MdblistRawList[]>(
      path,
      {
        params: {
          limit: pageSize + 1,
          offset: (page - 1) * pageSize,
          append_to_response: 'poster',
          ...(section === 'search' ? { query } : {}),
        },
      },
      LIST_TTL
    );

    const lists = (data ?? []).map((raw) => mapList(raw));

    return {
      lists: lists.slice(0, pageSize),
      hasMore: lists.length > pageSize,
    };
  }
}

export default MdblistAPI;
