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

// Every league /api/scores serves, in drawer order: grouped by sport, biggest first
export const LEAGUES = [
  ['nfl', 'NFL'],
  ['cfb', 'College Football'],
  ['nba', 'NBA'],
  ['cbb', 'College Basketball'],
  ['nbl', 'NBL'],
  ['nhl', 'NHL'],
  ['pl', 'Premier League'],
  ['laliga', 'LaLiga'],
  ['seriea', 'Serie A'],
  ['bundesliga', 'Bundesliga'],
  ['ligue1', 'Ligue 1'],
  ['mls', 'MLS'],
  ['liga-mx', 'Liga MX'],
  ['allsvenskan', 'Allsvenskan']
];

const LEAGUE_ORDER = new Map(LEAGUES.map(([id], index) => [id, index]));
const LEAGUE_NAMES = new Map(LEAGUES);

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

// One section per league, in LEAGUES order. Leagues with only finals left go to the bottom.
export const groupScoreboard = (rows, filter, follows) => {
  const visible = rows.filter(row => {
    if (filter === 'live') return isInPlay(row.game);
    if (filter === 'following') return isFollowedGame(row.game, follows);
    return true;
  });

  const byLeague = new Map();
  visible.forEach(row => {
    if (!byLeague.has(row.game.league)) byLeague.set(row.game.league, []);
    byLeague.get(row.game.league).push(row);
  });

  const sections = Array.from(byLeague, ([league, leagueRows]) => ({
    id: league,
    label: LEAGUE_NAMES.get(league) || league.toUpperCase(),
    rows: leagueRows.sort(compareRows),
    liveCount: leagueRows.filter(row => isInPlay(row.game)).length,
    isDone: leagueRows.every(row => row.game.status === 'final')
  }));

  const order = (section) => LEAGUE_ORDER.get(section.id) ?? LEAGUES.length;
  return sections.sort((a, b) => a.isDone - b.isDone || order(a) - order(b));
};
