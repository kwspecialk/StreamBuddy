// Rows for the scoreboard drawer: every ESPN game, its Pulse, its ppv stream and where it is on screen
import { findScore } from './matchScores';
import { findMatchForUrl } from './ppvApi';
import { gamePulse, isFollowedGame, isInPlay } from './gamePulse';

const US_LEAGUES = ['nfl', 'cfb', 'nba', 'cbb', 'nhl', 'nbl'];

// US games read away @ home; soccer lists the home side first
export const gameLabel = (game) => {
  const [first, second] = game.teams.map(team => team.abbr);
  return US_LEAGUES.includes(game.league) ? `${first} @ ${second}` : `${first} v ${second}`;
};

const formatStart = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// Start time, clock or Final, for rows, cards and the ticker
export const statusText = (game) => {
  if (game.status === 'pre') return formatStart(game.start);
  if (game.status === 'final') return /final/i.test(game.clock) ? game.clock : 'Final';
  return game.clock;
};

// `matches` already went through attachScores. They are sorted by viewers, so the first
// match for a game is its busiest stream.
const streamsByGame = (matches) => {
  const byGame = new Map();
  matches.forEach(match => {
    if (match.score && match.sources?.length && !byGame.has(match.score.id)) byGame.set(match.score.id, match);
  });
  return byGame;
};

// Which game each player shows, by its index in videoUrls. Saved streams whose match left
// the ppv list still carry their old match info, so try that too.
export const gameIdsOnScreen = (videoUrls, matches, sourceIndices, scores) => videoUrls.map(url => {
  const match = findMatchForUrl(matches, url)?.match || sourceIndices[url]?.match;
  if (!match) return null;
  return (match.score || findScore(match, scores))?.id || null;
});

export const buildScoreboard = ({ scores, matches, videoUrls, sourceIndices, displayedCount, follows, now = Date.now() }) => {
  const streams = streamsByGame(matches);
  const onScreen = gameIdsOnScreen(videoUrls, matches, sourceIndices, scores);

  return scores.map(game => {
    // Players past the layout's limit stay loaded but hidden, so they count as streams, not tiles
    const streamIndex = onScreen.indexOf(game.id);
    return {
      game,
      pulse: gamePulse(game, { follows, now }),
      match: streams.get(game.id) || null,
      streamIndex,
      screenIndex: streamIndex < displayedCount ? streamIndex : -1
    };
  });
};

// Every league /api/scores serves, in drawer order: grouped by sport, biggest first.
// The short name is for tight spots: the ticker and row tags when sorted by Pulse.
export const LEAGUES = [
  ['nfl', 'NFL', 'NFL'],
  ['cfb', 'College Football', 'CFB'],
  ['nba', 'NBA', 'NBA'],
  ['cbb', 'College Basketball', 'CBB'],
  ['nbl', 'NBL', 'NBL'],
  ['nhl', 'NHL', 'NHL'],
  ['pl', 'Premier League', 'EPL'],
  ['laliga', 'LaLiga', 'LaLiga'],
  ['seriea', 'Serie A', 'Serie A'],
  ['bundesliga', 'Bundesliga', 'Bundesliga'],
  ['ligue1', 'Ligue 1', 'Ligue 1'],
  ['mls', 'MLS', 'MLS'],
  ['liga-mx', 'Liga MX', 'Liga MX'],
  ['allsvenskan', 'Allsvenskan', 'Allsvenskan']
];

const LEAGUE_ORDER = new Map(LEAGUES.map(([id], index) => [id, index]));
const LEAGUE_NAMES = new Map(LEAGUES.map(([id, name]) => [id, name]));
const LEAGUE_SHORT_NAMES = new Map(LEAGUES.map(([id, , short]) => [id, short]));

export const leagueName = (league) => LEAGUE_NAMES.get(league) || league.toUpperCase();
export const leagueShortName = (league) => LEAGUE_SHORT_NAMES.get(league) || league.toUpperCase();
export const compareLeagues = (a, b) => (LEAGUE_ORDER.get(a) ?? LEAGUES.length) - (LEAGUE_ORDER.get(b) ?? LEAGUES.length);

// Live games by Pulse, then the rest of the day by start time, then finals, most recent first
const STATUS_RANK = { live: 0, break: 0, pre: 1, final: 2 };

const compareRows = (a, b) => {
  const rank = STATUS_RANK[a.game.status] - STATUS_RANK[b.game.status];
  if (rank !== 0) return rank;
  if (isInPlay(a.game)) return b.pulse.score - a.pulse.score;
  if (a.game.status === 'pre') return a.game.start - b.game.start;
  return b.game.start - a.game.start;
};

export const countFor = (rows, filter, follows) => rows.filter(row => {
  if (filter === 'live') return isInPlay(row.game);
  if (filter === 'following') return isFollowedGame(row.game, follows);
  return true;
}).length;

const STATUS_SECTIONS = [
  { id: 'live', label: 'Live', test: game => isInPlay(game) },
  { id: 'upcoming', label: 'Later today', test: game => game.status === 'pre' },
  { id: 'final', label: 'Final', test: game => game.status === 'final' }
];

// One league per section, in LEAGUES order, with leagues that only have finals left at the bottom
const byLeague = (rows) => {
  const leagues = new Map();
  rows.forEach(row => {
    if (!leagues.has(row.game.league)) leagues.set(row.game.league, []);
    leagues.get(row.game.league).push(row);
  });

  return Array.from(leagues, ([league, leagueRows]) => ({
    id: league,
    kind: 'league',
    label: leagueName(league),
    rows: leagueRows.sort(compareRows),
    liveCount: leagueRows.filter(row => isInPlay(row.game)).length,
    isDone: leagueRows.every(row => row.game.status === 'final')
  })).sort((a, b) => a.isDone - b.isDone || compareLeagues(a.id, b.id));
};

// Every league mixed: live by Pulse, then later today, then finals
const byStatus = (rows) => STATUS_SECTIONS
  .map(section => ({ id: section.id, kind: 'status', label: section.label, rows: rows.filter(row => section.test(row.game)).sort(compareRows) }))
  .filter(section => section.rows.length > 0);

// `sort` is 'league' or 'pulse'. Empty sections are left out.
export const groupScoreboard = (rows, filter, follows, sort = 'league') => {
  const visible = rows.filter(row => {
    if (filter === 'live') return isInPlay(row.game);
    if (filter === 'following') return isFollowedGame(row.game, follows);
    return true;
  });
  return sort === 'pulse' ? byStatus(visible) : byLeague(visible);
};
