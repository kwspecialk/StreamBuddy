import {
  parseWatchLink, hasWatchParams, stripWatchParams, movieStreamUrl, tvStreamUrl, parseTVStreamUrl, episodeTitle
} from './watchLink';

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

describe('parseTVStreamUrl', () => {
  it('reads back the URLs tvStreamUrl builds', () => {
    const url = tvStreamUrl(76331, 1, 10);
    expect(url).toBe('https://vidsrc.sh/embed/tv/76331/1-10');
    expect(parseTVStreamUrl(url))
      .toEqual({ baseUrl: 'https://vidsrc.sh/embed/tv/', tmdbId: '76331', season: 1, episode: 10 });
  });

  it('reads refreshed streams and keeps the 2embed host', () => {
    expect(parseTVStreamUrl('https://vidsrc.sh/embed/tv/76331/2-3?refresh_id=123')).toMatchObject({ season: 2, episode: 3 });
    const { baseUrl, tmdbId } = parseTVStreamUrl('https://2embed.cc/embed/tv/76331/1-1');
    expect(tvStreamUrl(tmdbId, 1, 2, baseUrl)).toBe('https://2embed.cc/embed/tv/76331/1-2');
  });

  it('ignores movies and sports', () => {
    expect(parseTVStreamUrl(movieStreamUrl(13))).toBeNull();
    expect(parseTVStreamUrl('https://example.com/embed/nfl-redzone-31494_540p')).toBeNull();
  });
});

it('puts the new episode in the title, whichever format the old one had', () => {
  expect(episodeTitle('Succession', 1, 2)).toBe('Succession S01E02');
  expect(episodeTitle('Succession S01E01', 1, 2)).toBe('Succession S01E02');
  expect(episodeTitle('Succession - S1E10', 2, 1)).toBe('Succession S02E01');
  expect(episodeTitle('S1E01', 1, 2)).toBe('S01E02');
});
