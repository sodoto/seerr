export interface GenreSliderItem {
  id: number;
  name: string;
  backdrops: string[];
}

export interface WatchlistItem {
  id: number;
  ratingKey: string;
  tmdbId: number;
  mediaType: 'movie' | 'tv';
  title: string;
}

export interface WatchlistResponse {
  page: number;
  totalPages: number;
  totalResults: number;
  results: WatchlistItem[];
}

export type ExternalListSource = 'mdblist' | 'stevenlu';

export interface ExternalListInfo {
  // Unique within a source, used by the list browser for de-duplication.
  id: number;
  mediaType: 'list';
  source: ExternalListSource;
  // What a Discover slider stores in its data field to show this list.
  ref: string;
  name: string;
  description?: string;
  userName?: string;
  items: number;
  movies?: number;
  shows?: number;
  likes?: number;
  posterPaths?: string[];
}

export interface ExternalListBrowseResponse {
  page: number;
  totalPages: number;
  totalResults: number;
  results: ExternalListInfo[];
}

export interface ExternalListItemsResponse<T> {
  page: number;
  totalPages: number;
  totalResults: number;
  list?: ExternalListInfo;
  results: T[];
}
