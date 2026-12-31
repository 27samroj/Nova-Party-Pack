// SNAP! — reflex card game.
// Cards flip onto a central pile. When the new card matches the previous card
// (same rank OR same colour: red/black), the first player to SNAP takes the pot.
// A wrong snap costs points and locks the player out for a moment.

const SUITS = [
  { suit: '♠', color: 'black' },
  { suit: '♥', color: 'red' },
  { suit: '♦', color: 'red' },
  { suit: '♣', color: 'black' },
];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const DURATION = 60;
const FLIP_INTERVAL = 1.5;
const MATCH_WINDOW = 1.15;
const LOCKOUT = 1.45;
const PENALTY = 2;
const START_DELAY = 1.5;

function makeDeck() {
  const deck = [];
  for (const s of SUITS) for (const rank of RANKS) deck.push({ rank, suit: s.suit, color: s.color });
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function isMatch(a, b) {
  if (!a || !b) return false;
  return a.rank === b.rank || a.color === b.color;
}

function endGame(state) {
  if (state.phase === 'over') return;
  state.phase = 'over';
  state.matchActive = false;
  state.matchLeft = 0;
  const sorted = [...state.players].sort((a, b) => b.score - a.score || a.seed - b.seed);
  state.results = sorted.map((p) => ({
    playerId: p.id,
    name: p.name,
    color: p.color,
    avatar: p.avatar,
    score: p.score,
    label: `${p.score} ${p.score === 1 ? 'card' : 'cards'} grabbed`,
  }));
  const top = sorted[0];
  const tied = sorted.filter((p) => p.score === top.score && p.score > 0);
  if (!top || top.score <= 0) {
    state.headline = 'Snap! ends 0–0. Nobody dared to snap!';
  } else if (tied.length > 1) {
    state.headline = `${tied
      .slice(0, 3)
      .map((p) => p.name)
      .join(' and ')} tie at the top with ${top.score} points!`;
  } else {
    state.headline = `${top.name} wins Snap! with ${top.score} points!`;
  }
}

export default {
  create(players) {
    return {
      type: 'snap',
      phase: 'playing',
      duration: DURATION,
      timeLeft: DURATION,
      players: players.map((p, i) => ({ ...p, score: 0, lockout: 0, seed: i })),
      deck: makeDeck(),
      topCard: null,
      prevCard: null,
      pot: 0,
      matchActive: false,
      matchLeft: 0,
      matchWindow: MATCH_WINDOW,
      nextFlip: START_DELAY,
      flipInterval: FLIP_INTERVAL,
      flipSeq: 0,
      snapSeq: 0,
      lastSnap: null,
      offline: {},
    };
  },

  onAction(state, playerId, action) {
    if (action.type !== 'snap') return;
    if (state.phase !== 'playing' || state.timeLeft <= 0) return;
    const player = state.players.find((p) => p.id === playerId);
    if (!player || player.lockout > 0) return;

    state.snapSeq += 1;
    if (state.matchActive) {
      const points = state.pot;
      player.score += points;
      state.lastSnap = {
        seq: state.snapSeq,
        playerId,
        name: player.name,
        color: player.color,
        avatar: player.avatar,
        ok: true,
        points,
        card: state.topCard,
      };
      state.pot = 0;
      state.matchActive = false;
      state.matchLeft = 0;
      state.nextFlip = Math.max(state.nextFlip, 1.05);
    } else {
      const lost = Math.min(PENALTY, player.score);
      player.score -= lost;
      player.lockout = LOCKOUT;
      state.lastSnap = {
        seq: state.snapSeq,
        playerId,
        name: player.name,
        color: player.color,
        avatar: player.avatar,
        ok: false,
        points: -lost,
        card: null,
      };
    }
  },

  onTick(state, dt) {
    if (state.phase !== 'playing') return false;
    state.timeLeft -= dt;
    for (const p of state.players) {
      if (p.lockout > 0) p.lockout = Math.max(0, p.lockout - dt);
    }
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      endGame(state);
      return true;
    }

    if (state.matchActive) {
      state.matchLeft -= dt;
      if (state.matchLeft <= 0) {
        state.matchActive = false;
        state.matchLeft = 0;
      }
    }

    state.nextFlip -= dt;
    if (state.nextFlip <= 0) {
      if (state.deck.length === 0) state.deck = makeDeck();
      const card = state.deck.pop();
      state.prevCard = state.topCard;
      state.topCard = card;
      state.pot += 1;
      state.flipSeq += 1;
      if (isMatch(state.prevCard, card)) {
        state.matchActive = true;
        state.matchLeft = state.matchWindow;
      } else {
        state.matchActive = false;
        state.matchLeft = 0;
      }
      state.nextFlip = state.flipInterval;
    }
    return true;
  },

  onLeave(state, playerId) {
    state.offline[playerId] = true;
  },

  onRejoin(state, playerId) {
    delete state.offline[playerId];
  },

  view(state, playerId) {
    // Nothing in Snap! is private, so the host screen (playerId null) gets the same
    // public state as the players. Only the draw pile is hidden from the wire.
    const { deck, ...rest } = state;
    return { ...rest, viewerId: playerId || null };
  },
};
