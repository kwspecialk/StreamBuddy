// Links from other sites can open a title straight in the player:
//   ?watch=movie&tmdb=<id>&title=<title>
// TV (?watch=tv&tmdb=<id>&s=<season>&e=<episode>) is parsed by the same function once it's supported.
const WATCH_PARAMS = ['watch', 'tmdb', 'title', 's', 'e'];
const SUPPORTED_TYPES = ['movie'];

// Returns { type, tmdb, title } for a supported link, or null
export const parseWatchLink = (search) => {
  const params = new URLSearchParams(search);
  const type = params.get('watch');
  const tmdb = params.get('tmdb');
  if (!SUPPORTED_TYPES.includes(type) || !/^\d+$/.test(tmdb || '') || Number(tmdb) === 0) return null;

  return { type, tmdb: Number(tmdb), title: params.get('title')?.trim() || null };
};

export const hasWatchParams = (search) => {
  const params = new URLSearchParams(search);
  return WATCH_PARAMS.some(name => params.has(name));
};

// The address without the link's params, keeping any others and the hash
export const stripWatchParams = (href) => {
  const url = new URL(href);
  WATCH_PARAMS.forEach(name => url.searchParams.delete(name));
  return url.pathname + url.search + url.hash;
};

// The same stream URL MovieDetailsModal plays
export const movieStreamUrl = (tmdb) => `https://vidsrc.sh/embed/movie/${tmdb}`;

// TV streams are built and read back here, so the two can't drift apart when the host changes
const TV_STREAM_PATTERN = /^(https:\/\/(?:vidsrc\.sh|2embed\.cc)\/embed\/tv\/)(\d+)\/(\d+)-(\d+)/;

export const tvStreamUrl = (tmdb, season, episode, baseUrl = 'https://vidsrc.sh/embed/tv/') =>
  `${baseUrl}${tmdb}/${season}-${episode}`;

// Returns { baseUrl, tmdbId, season, episode } for a TV stream URL, or null
export const parseTVStreamUrl = (url) => {
  const match = url.match(TV_STREAM_PATTERN);
  if (!match) return null;
  return { baseUrl: match[1], tmdbId: match[2], season: Number(match[3]), episode: Number(match[4]) };
};

// "Succession" or "Succession S01E01" -> "Succession S01E02"
export const episodeTitle = (title, season, episode) => {
  const seriesTitle = title.replace(/(?:\s+-)?\s*S\d+E\d+$/, '');
  return `${seriesTitle} S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')}`.trim();
};
