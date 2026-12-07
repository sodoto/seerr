// Shared by the server and the frontend, so it must not import server code.
export const STEVENLU_FEEDS = {
  popular: {
    file: 'movies.json',
    name: 'Popular Movies',
    description: 'Movies people are watching right now.',
  },
  metacritic: {
    file: 'movies-metacritic-min50.json',
    name: 'Popular Movies: Metacritic 50+',
    description: 'Popular movies with a Metacritic score of 50 or more.',
  },
  rottentomatoes: {
    file: 'movies-rottentomatoes-min70.json',
    name: 'Popular Movies: Rotten Tomatoes 70+',
    description: 'Popular movies with a Rotten Tomatoes score of 70 or more.',
  },
  imdb: {
    file: 'movies-imdb-min8.json',
    name: 'Popular Movies: IMDb 8+',
    description: 'Popular movies with an IMDb rating of 8 or more.',
  },
} as const;

export type StevenluFeedId = keyof typeof STEVENLU_FEEDS;

export const isStevenluFeedId = (value: string): value is StevenluFeedId =>
  Object.prototype.hasOwnProperty.call(STEVENLU_FEEDS, value);
