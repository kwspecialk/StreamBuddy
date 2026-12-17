import { parseWatchLink, hasWatchParams, stripWatchParams, movieStreamUrl } from './watchLink';

describe('parseWatchLink', () => {
  it('reads a movie link', () => {
    expect(parseWatchLink('?watch=movie&tmdb=13&title=Forrest+Gump'))
      .toEqual({ type: 'movie', tmdb: 13, title: 'Forrest Gump' });
  });

  it('allows a missing title', () => {
    expect(parseWatchLink('?watch=movie&tmdb=155')).toEqual({ type: 'movie', tmdb: 155, title: null });
  });

  it('rejects ids that are not positive whole numbers', () => {
    ['abc', '13abc', '-13', '1.5', '', '0'].forEach(tmdb => {
      expect(parseWatchLink(`?watch=movie&tmdb=${tmdb}`)).toBeNull();
    });
    expect(parseWatchLink('?watch=movie')).toBeNull();
  });

  it('ignores TV links until they are supported, and other params', () => {
    expect(parseWatchLink('?watch=tv&tmdb=1399&s=1&e=2')).toBeNull();
    expect(parseWatchLink('?tmdb=13')).toBeNull();
    expect(parseWatchLink('')).toBeNull();
  });
});

describe('hasWatchParams', () => {
  it('is true for any link param, so bad links still get cleared', () => {
    expect(hasWatchParams('?watch=movie&tmdb=nope')).toBe(true);
    expect(hasWatchParams('?utm_source=blog')).toBe(false);
    expect(hasWatchParams('')).toBe(false);
  });
});

describe('stripWatchParams', () => {
  it('removes the link params and keeps the rest', () => {
    expect(stripWatchParams('https://streambuddy.cc/?watch=movie&tmdb=13&title=Forrest+Gump')).toBe('/');
    expect(stripWatchParams('https://streambuddy.cc/?utm_source=blog&watch=tv&tmdb=1&s=1&e=2#x')).toBe('/?utm_source=blog#x');
  });
});

it('builds the same stream URL as the movie modal', () => {
  expect(movieStreamUrl(13)).toBe('https://vidsrc.sh/embed/movie/13');
});
