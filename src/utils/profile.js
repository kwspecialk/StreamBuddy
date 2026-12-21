// Everything a viewer saves, as one versioned doc so it can sync to an account later.
// v2 added Score Mode: pinned score cards, the ticker setting, where the scores drawer goes,
// which of its leagues are collapsed, how games are sorted and which leagues the ticker hides.
export const PROFILE_KEY = 'streambuddy.profile';
const VERSION = 2;

const emptyScoreMode = () => ({ cards: [], ticker: false, drawer: 'auto', collapsed: [], sort: 'league', tickerHidden: [] });

const DRAWER_MODES = ['auto', 'dock', 'float'];

const SORTS = ['league', 'pulse'];

const stringList = (list) => (Array.isArray(list) ? list.filter(id => typeof id === 'string') : []);

const emptyProfile = () => ({ v: VERSION, follow: { teams: [] }, scoreMode: emptyScoreMode() });

const isPosition = (at) => at === null || (Number.isFinite(at?.x) && Number.isFinite(at?.y));

const isCard = (card) => typeof card?.id === 'string' && isPosition(card.at);

// Older or hand-edited docs keep what still makes sense and fill in the rest
const migrate = (saved) => {
  if (!Array.isArray(saved?.follow?.teams)) return emptyProfile();
  if (saved.v === 1) return { ...saved, v: VERSION, scoreMode: emptyScoreMode() };
  if (saved.v !== VERSION) return emptyProfile();

  const cards = Array.isArray(saved.scoreMode?.cards) ? saved.scoreMode.cards.filter(isCard) : [];
  const drawer = DRAWER_MODES.includes(saved.scoreMode?.drawer) ? saved.scoreMode.drawer : 'auto';
  const sort = SORTS.includes(saved.scoreMode?.sort) ? saved.scoreMode.sort : 'league';
  return {
    ...saved,
    scoreMode: {
      cards,
      ticker: saved.scoreMode?.ticker === true,
      drawer,
      collapsed: stringList(saved.scoreMode?.collapsed),
      sort,
      tickerHidden: stringList(saved.scoreMode?.tickerHidden)
    }
  };
};

export const loadProfile = () => {
  try {
    return migrate(JSON.parse(localStorage.getItem(PROFILE_KEY)));
  } catch (error) {
    return emptyProfile();
  }
};

export const saveProfile = (profile) => {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ ...profile, v: VERSION, updatedAt: new Date().toISOString() }));
  } catch (error) {
    // Private windows can refuse storage. Changes then last for this visit only.
  }
};

export const toggleTeam = (profile, key) => {
  const teams = profile.follow.teams.includes(key)
    ? profile.follow.teams.filter(team => team !== key)
    : [...profile.follow.teams, key];
  return { ...profile, follow: { ...profile.follow, teams } };
};

// Adds the league if it's missing, removes it if it's there. Used for collapsed and ticker-hidden leagues.
export const toggleLeagueIn = (list, league) =>
  (list.includes(league) ? list.filter(id => id !== league) : [...list, league]);

export const updateScoreMode = (profile, changes) => ({ ...profile, scoreMode: { ...profile.scoreMode, ...changes } });
