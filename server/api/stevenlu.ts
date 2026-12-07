import ExternalAPI from '@server/api/externalapi';
import {
  STEVENLU_FEEDS,
  type StevenluFeedId,
} from '@server/constants/externalLists';
import cacheManager from '@server/lib/cache';

// The feeds are rebuilt about once a day.
const FEED_TTL = 21600;

interface StevenluRawMovie {
  title: string;
  tmdb_id?: number | null;
  imdb_id?: string;
}

class StevenluAPI extends ExternalAPI {
  constructor() {
    super(
      'https://s3.amazonaws.com/popular-movies',
      {},
      {
        nodeCache: cacheManager.getCache('stevenlu').data,
        timeout: 20000,
      }
    );
  }

  public async getFeedTmdbIds(feed: StevenluFeedId): Promise<number[]> {
    const data = await this.get<StevenluRawMovie[]>(
      `/${STEVENLU_FEEDS[feed].file}`,
      {},
      FEED_TTL
    );

    const ids = (Array.isArray(data) ? data : [])
      .map((movie) => Number(movie.tmdb_id))
      .filter((id) => Number.isInteger(id) && id > 0);

    return [...new Set(ids)];
  }
}

export default StevenluAPI;
