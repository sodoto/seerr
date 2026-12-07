import MdblistAPI, {
  normalizeMdblistRef,
  type MdblistListInfo,
} from '@server/api/mdblist';
import StevenluAPI from '@server/api/stevenlu';
import {
  STEVENLU_FEEDS,
  isStevenluFeedId,
  type StevenluFeedId,
} from '@server/constants/externalLists';
import { MediaType } from '@server/constants/media';
import Media from '@server/entity/Media';
import type { User } from '@server/entity/User';
import type {
  ExternalListBrowseResponse,
  ExternalListInfo,
  ExternalListItemsResponse,
} from '@server/interfaces/api/discoverInterfaces';
import logger from '@server/logger';
import type { MovieResult, TvResult } from '@server/models/Search';
import { mapMovieResult, mapTvResult } from '@server/models/Search';
import { createTmdbWithRegionLanguage } from '@server/routes/discover';
import { isAxiosError } from 'axios';
import { Router } from 'express';

const ITEMS_PER_PAGE = 20;
const LISTS_PER_PAGE = 20;

const externalListRoutes = Router();

interface ListItem {
  tmdbId: number;
  mediaType: 'movie' | 'tv';
}

const parsePage = (value: unknown): number => {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
};

/**
 * Turns one page of TMDB ids into the same result objects the TMDB-backed
 * Discover routes return, so the existing sliders, cards and list views can
 * show them. Titles TMDB no longer knows are left out.
 */
const hydratePage = async (
  items: ListItem[],
  page: number,
  user: User | undefined,
  language: string
): Promise<{
  page: number;
  totalPages: number;
  totalResults: number;
  results: (MovieResult | TvResult)[];
}> => {
  const pageItems = items.slice(
    (page - 1) * ITEMS_PER_PAGE,
    page * ITEMS_PER_PAGE
  );
  const tmdb = createTmdbWithRegionLanguage(user);

  const media = await Media.getRelatedMedia(
    user,
    pageItems.map((item) => ({
      tmdbId: item.tmdbId,
      mediaType: item.mediaType === 'tv' ? MediaType.TV : MediaType.MOVIE,
    })),
    { includeActiveRequest: true }
  );

  const findMedia = (item: ListItem) =>
    media.find(
      (med) =>
        med.tmdbId === item.tmdbId &&
        med.mediaType ===
          (item.mediaType === 'tv' ? MediaType.TV : MediaType.MOVIE)
    );

  const results = await Promise.all(
    pageItems.map(async (item): Promise<MovieResult | TvResult | null> => {
      try {
        if (item.mediaType === 'movie') {
          const movie = await tmdb.getMovie({ movieId: item.tmdbId, language });

          return mapMovieResult(
            {
              id: movie.id,
              media_type: 'movie',
              adult: movie.adult,
              genre_ids: movie.genres.map((genre) => genre.id),
              original_language: movie.original_language,
              original_title: movie.original_title,
              overview: movie.overview ?? '',
              popularity: movie.popularity,
              release_date: movie.release_date,
              title: movie.title,
              video: movie.video,
              vote_average: movie.vote_average,
              vote_count: movie.vote_count,
              backdrop_path: movie.backdrop_path,
              poster_path: movie.poster_path,
            },
            findMedia(item)
          );
        }

        const show = await tmdb.getTvShow({ tvId: item.tmdbId, language });

        return mapTvResult(
          {
            id: show.id,
            media_type: 'tv',
            first_air_date: show.first_air_date,
            genre_ids: show.genres.map((genre) => genre.id),
            name: show.name,
            origin_country: show.origin_country,
            original_language: show.original_language,
            original_name: show.original_name,
            overview: show.overview,
            popularity: show.popularity,
            vote_average: show.vote_average,
            vote_count: show.vote_count,
            backdrop_path: show.backdrop_path,
            poster_path: show.poster_path,
          },
          findMedia(item)
        );
      } catch (e) {
        logger.debug('Skipping list item TMDB could not return', {
          label: 'External Lists',
          tmdbId: item.tmdbId,
          mediaType: item.mediaType,
          errorMessage: e.message,
        });
        return null;
      }
    })
  );

  return {
    page,
    totalPages: Math.max(1, Math.ceil(items.length / ITEMS_PER_PAGE)),
    totalResults: items.length,
    results: results.filter(
      (result): result is MovieResult | TvResult => !!result
    ),
  };
};

const mdblistToInfo = (list: MdblistListInfo): ExternalListInfo => ({
  id: list.id,
  mediaType: 'list',
  source: 'mdblist',
  ref: list.ref,
  name: list.name,
  description: list.description,
  userName: list.userName,
  items: list.items,
  movies: list.movies,
  shows: list.shows,
  likes: list.likes,
  posterPaths: list.posters,
});

const stevenluToInfo = (
  feed: StevenluFeedId,
  items: number
): ExternalListInfo => ({
  id: Object.keys(STEVENLU_FEEDS).indexOf(feed) + 1,
  mediaType: 'list',
  source: 'stevenlu',
  ref: feed,
  name: STEVENLU_FEEDS[feed].name,
  description: STEVENLU_FEEDS[feed].description,
  userName: 'StevenLu',
  items,
  movies: items,
  shows: 0,
});

const upstreamStatus = (e: unknown): number | undefined =>
  isAxiosError(e) ? e.response?.status : undefined;

// StevenLu: the fixed set of feeds, for the list browser.
externalListRoutes.get('/stevenlu', async (_req, res, next) => {
  const stevenlu = new StevenluAPI();

  try {
    const feeds = Object.keys(STEVENLU_FEEDS) as StevenluFeedId[];
    const results = await Promise.all(
      feeds.map(async (feed) => {
        const ids = await stevenlu.getFeedTmdbIds(feed).catch(() => []);
        return stevenluToInfo(feed, ids.length);
      })
    );

    const response: ExternalListBrowseResponse = {
      page: 1,
      totalPages: 1,
      totalResults: results.length,
      results,
    };

    return res.status(200).json(response);
  } catch (e) {
    logger.error('Failed to load StevenLu feeds', {
      label: 'External Lists',
      errorMessage: e.message,
    });
    return next({ status: 500, message: 'Unable to load StevenLu lists.' });
  }
});

externalListRoutes.get<{ feed: string }>(
  '/stevenlu/:feed',
  async (req, res, next) => {
    if (!isStevenluFeedId(req.params.feed)) {
      return next({ status: 404, message: 'Unknown StevenLu list.' });
    }

    const feed = req.params.feed;
    const page = parsePage(req.query.page);

    try {
      const ids = await new StevenluAPI().getFeedTmdbIds(feed);
      const data = await hydratePage(
        ids.map((tmdbId) => ({ tmdbId, mediaType: 'movie' })),
        page,
        req.user,
        (req.query.language as string) ?? req.locale
      );

      const response: ExternalListItemsResponse<MovieResult | TvResult> = {
        ...data,
        list: stevenluToInfo(feed, ids.length),
      };

      return res.status(200).json(response);
    } catch (e) {
      logger.error('Failed to load StevenLu list', {
        label: 'External Lists',
        feed,
        errorMessage: e.message,
      });
      return next({ status: 500, message: 'Unable to load StevenLu list.' });
    }
  }
);

// MDBList: one list's titles. The list is passed as ?list= because a
// username/slug reference contains a slash.
externalListRoutes.get('/mdblist', async (req, res, next) => {
  if (!MdblistAPI.isConfigured()) {
    return next({ status: 503, message: 'MDBList is not configured.' });
  }

  const ref = normalizeMdblistRef(String(req.query.list ?? ''));

  if (!ref) {
    return next({ status: 400, message: 'Invalid MDBList list.' });
  }

  const page = parsePage(req.query.page);
  const mdblist = new MdblistAPI();

  try {
    const [items, info] = await Promise.all([
      mdblist.getListItems(ref),
      // The list name is only needed for the first page's header.
      page === 1
        ? mdblist.getListInfo(ref).catch(() => null)
        : Promise.resolve(null),
    ]);

    const data = await hydratePage(
      items,
      page,
      req.user,
      (req.query.language as string) ?? req.locale
    );

    const response: ExternalListItemsResponse<MovieResult | TvResult> = {
      ...data,
      list: info ? mdblistToInfo(info) : undefined,
    };

    return res.status(200).json(response);
  } catch (e) {
    const status = upstreamStatus(e);

    logger.error('Failed to load MDBList list', {
      label: 'External Lists',
      list: ref,
      status,
      errorMessage: e.message,
    });

    if (status === 404) {
      return next({ status: 404, message: 'MDBList list not found.' });
    }

    if (status === 401 || status === 403) {
      return next({ status: 502, message: 'MDBList rejected the API key.' });
    }

    if (status === 429) {
      return next({ status: 429, message: 'MDBList rate limit reached.' });
    }

    return next({ status: 500, message: 'Unable to load MDBList list.' });
  }
});

// MDBList: find lists to show, for the list browser.
externalListRoutes.get<{ section: string }>(
  '/mdblist/browse/:section',
  async (req, res, next) => {
    if (!MdblistAPI.isConfigured()) {
      return next({ status: 503, message: 'MDBList is not configured.' });
    }

    const section = req.params.section;
    const page = parsePage(req.query.page);
    const mdblist = new MdblistAPI();

    try {
      if (section === 'official') {
        const lists = (await mdblist.getOfficialLists()).map(mdblistToInfo);
        const response: ExternalListBrowseResponse = {
          page: 1,
          totalPages: 1,
          totalResults: lists.length,
          results: lists,
        };
        return res.status(200).json(response);
      }

      if (section !== 'top' && section !== 'curated' && section !== 'search') {
        return next({ status: 404, message: 'Unknown MDBList section.' });
      }

      const query = String(req.query.query ?? '').trim();

      if (section === 'search' && !query) {
        const empty: ExternalListBrowseResponse = {
          page: 1,
          totalPages: 1,
          totalResults: 0,
          results: [],
        };
        return res.status(200).json(empty);
      }

      const { lists, hasMore } = await mdblist.browseLists({
        section,
        page,
        query,
        pageSize: LISTS_PER_PAGE,
      });

      const response: ExternalListBrowseResponse = {
        page,
        // MDBList pages by offset without a reliable total, so advertise one
        // more page for as long as there is more.
        totalPages: hasMore ? page + 1 : page,
        totalResults: (page - 1) * LISTS_PER_PAGE + lists.length,
        results: lists.map(mdblistToInfo),
      };

      return res.status(200).json(response);
    } catch (e) {
      const status = upstreamStatus(e);

      logger.error('Failed to browse MDBList lists', {
        label: 'External Lists',
        section,
        status,
        errorMessage: e.message,
      });

      if (status === 401 || status === 403) {
        return next({ status: 502, message: 'MDBList rejected the API key.' });
      }

      if (status === 429) {
        return next({ status: 429, message: 'MDBList rate limit reached.' });
      }

      return next({ status: 500, message: 'Unable to load MDBList lists.' });
    }
  }
);

export default externalListRoutes;
