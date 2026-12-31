// UNO Night — turn-based card game for 2–8 players.
//
// Rules in one place:
// - Standard 108-card deck: for each of 4 colours one 0, two each of 1–9, two
//   Skip, two Reverse, two Draw Two; plus four Wild and four Wild Draw Four.
// - 7 cards each. First discard is always a number card.
// - Play a card that matches the current colour, the top card's number or
//   action symbol, or play any Wild. Wild Draw Four can be played at any time.
// - Skip skips the next player. Reverse flips direction (with 2 players it
//   acts as a Skip, so the same player goes again). Draw Two makes the next
//   player draw 2 and lose their turn. Wild Draw Four does the same with 4.
//   Stacking is not allowed.
// - No playable card? Draw one. If it is playable you may play it or pass;
//   otherwise your turn ends at once.
// - Going down to one card: the play action must carry callUno: true. Without
//   it, the player draws 2 penalty cards immediately.
// - The first player to empty their hand wins. Winner scores the total points
//   left in all opponents' hands (number = face value, action = 20, wild = 50).
//
// Actions:
//   { type: 'play', cardId, color?, callUno? }   color is required for wilds
//   { type: 'draw' }                             draw one card
//   { type: 'pass' }                             only after drawing a playable card

const COLORS = ['red', 'yellow', 'green', 'blue'];
const TURN_SECONDS = 25;
const OFFLINE_GRACE = 4;
const UNO_PENALTY = 2;
const LOG_LIMIT = 6;

const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function cardName(card) {
  switch (card.kind) {
    case 'number':
      return `${cap(card.color)} ${card.value}`;
    case 'skip':
      return `${cap(card.color)} Skip`;
    case 'reverse':
      return `${cap(card.color)} Reverse`;
    case 'draw2':
      return `${cap(card.color)} Draw Two`;
    case 'wild':
      return 'Wild';
    case 'wild4':
      return 'Wild Draw Four';
    default:
      return 'Card';
  }
}

function cardPoints(card) {
  if (card.kind === 'number') return card.value;
  if (card.kind === 'wild' || card.kind === 'wild4') return 50;
  return 20;
}

function shuffle(list) {
  const out = list;
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Build a full 108-card deck. Every card gets a unique id. */
function makeDeck() {
  const cards = [];
  for (const color of COLORS) {
    cards.push({ color, kind: 'number', value: 0 });
    for (let value = 1; value <= 9; value += 1) {
      cards.push({ color, kind: 'number', value });
      cards.push({ color, kind: 'number', value });
    }
    for (const kind of ['skip', 'reverse', 'draw2']) {
      cards.push({ color, kind, value: null });
      cards.push({ color, kind, value: null });
    }
  }
  for (let i = 0; i < 4; i += 1) cards.push({ color: 'wild', kind: 'wild', value: null });
  for (let i = 0; i < 4; i += 1) cards.push({ color: 'wild', kind: 'wild4', value: null });
  return shuffle(cards.map((card, index) => ({ id: `u${index}`, ...card })));
}

function announce(state, text, kind = 'info', playerId = null) {
  state.seq += 1;
  const event = { seq: state.seq, kind, playerId, text };
  state.event = event;
  if (!Array.isArray(state.log)) state.log = [];
  state.log.push(event);
  if (state.log.length > LOG_LIMIT) state.log.splice(0, state.log.length - LOG_LIMIT);
}

function playerIndexById(state, playerId) {
  return state.players.findIndex((p) => p.id === playerId);
}

function advanceIndex(state, fromIndex, steps = 1) {
  const n = state.players.length;
  if (n === 0) return -1;
  return (((fromIndex + state.direction * steps) % n) + n) % n;
}

function topCard(state) {
  return state.discard.length > 0 ? state.discard[state.discard.length - 1] : null;
}

/** True when `card` can legally be played on the current discard/colour. */
function isPlayable(card, state) {
  if (!card) return false;
  if (card.color === 'wild') return true;
  if (card.color === state.currentColor) return true;
  const top = topCard(state);
  if (!top) return true;
  if (top.kind === 'number') return card.kind === 'number' && card.value === top.value;
  if (top.kind === 'skip' || top.kind === 'reverse' || top.kind === 'draw2') return card.kind === top.kind;
  // Top card is a wild: only its chosen colour (currentColor) can be matched.
  return false;
}

/** Put the discard pile (minus its top card) back under the draw pile. */
function refillDrawPile(state) {
  if (state.drawPile.length > 0) return true;
  if (state.discard.length <= 1) return false;
  const top = state.discard[state.discard.length - 1];
  const rest = state.discard.slice(0, -1);
  state.drawPile = shuffle(rest);
  state.discard = [top];
  return true;
}

function drawOne(state) {
  if (state.drawPile.length === 0 && !refillDrawPile(state)) return null;
  return state.drawPile.pop() || null;
}

/** Draw up to `count` cards for a player. Returns the number actually drawn. */
function drawCards(state, player, count) {
  let drawn = 0;
  for (let i = 0; i < count; i += 1) {
    const card = drawOne(state);
    if (!card) break;
    player.hand.push(card);
    drawn += 1;
  }
  return drawn;
}

/** Most common colour among the player's non-wild cards (current colour breaks ties). */
function bestColor(state, player) {
  const counts = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const card of player.hand) {
    if (COLORS.includes(card.color)) counts[card.color] += 1;
  }
  let best = null;
  let bestCount = 0;
  for (const color of COLORS) {
    if (counts[color] > bestCount) {
      best = color;
      bestCount = counts[color];
    }
  }
  if (bestCount === 0) return COLORS.includes(state.currentColor) ? state.currentColor : COLORS[0];
  if (COLORS.includes(state.currentColor) && counts[state.currentColor] === bestCount) return state.currentColor;
  return best;
}

/** Choose a card for a timeout or disconnected player. Coloured cards first, wilds last. */
function autoPickCard(state, player) {
  const playable = player.hand.filter((card) => isPlayable(card, state));
  if (playable.length === 0) return null;
  const rank = (card) => {
    if (card.kind === 'wild') return -2;
    if (card.kind === 'wild4') return -1;
    if (card.kind === 'draw2') return 50;
    if (card.kind === 'skip') return 45;
    if (card.kind === 'reverse') return 40;
    return 10 + card.value;
  };
  // Stable sort keeps hand order as the final tie-break.
  return playable.slice().sort((a, b) => rank(b) - rank(a))[0];
}

function finish(state, winner, detail = '') {
  const others = state.players
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.id !== winner.id);
  const points = others.reduce(
    (sum, { p }) => sum + p.hand.reduce((handSum, card) => handSum + cardPoints(card), 0),
    0
  );
  const results = [
    {
      playerId: winner.id,
      name: winner.name,
      color: winner.color,
      avatar: winner.avatar,
      score: points,
      label: `First out · ${points} pts`,
    },
  ];
  const ranked = others.slice().sort((a, b) => a.p.hand.length - b.p.hand.length || a.i - b.i);
  for (const { p } of ranked) {
    const count = p.hand.length;
    results.push({
      playerId: p.id,
      name: p.name,
      color: p.color,
      avatar: p.avatar,
      score: count,
      label: `${count} card${count === 1 ? '' : 's'} left`,
    });
  }
  state.results = results;
  state.headline = `${winner.name} shouts UNO and takes the round!`;
  state.phase = 'over';
  state.turnRemaining = 0;
  state.hasDrawn = false;
  state.drawnCardId = null;
  announce(
    state,
    detail ? `${detail} — ${winner.name} goes out!` : state.headline,
    'win',
    winner.id
  );
}

/**
 * Play `card` for `player`. Assumes the action was validated for identity and
 * turn; re-checks ownership and playability so auto-play can share this path.
 * Returns true when the play happened.
 */
function applyPlay(state, player, cardId, color, callUno) {
  if (!player || state.phase !== 'playing') return false;
  const handIndex = player.hand.findIndex((c) => c.id === cardId);
  if (handIndex === -1) return false;
  const card = player.hand[handIndex];
  if (!isPlayable(card, state)) return false;
  if (card.color === 'wild' && color !== undefined && color !== null && !COLORS.includes(color)) return false;

  player.hand.splice(handIndex, 1);
  state.discard.push(card);
  const chosenColor = card.color === 'wild' ? (COLORS.includes(color) ? color : bestColor(state, player)) : card.color;
  state.currentColor = chosenColor;
  state.hasDrawn = false;
  state.drawnCardId = null;

  const n = state.players.length;
  const idx = playerIndexById(state, player.id);
  const notes = [`${player.name} played ${cardName(card)}`];
  let nextIdx = advanceIndex(state, idx, 1);

  if (card.kind === 'wild') {
    notes.push(`chose ${cap(chosenColor)}`);
  } else if (card.kind === 'skip') {
    const target = state.players[nextIdx];
    notes.push(`${target.name} is skipped`);
    nextIdx = advanceIndex(state, nextIdx, 1);
  } else if (card.kind === 'draw2' || card.kind === 'wild4') {
    const count = card.kind === 'draw2' ? 2 : 4;
    const target = state.players[nextIdx];
    const drawn = drawCards(state, target, count);
    notes.push(`${target.name} draws ${drawn}${drawn < count ? ' — draw pile empty' : ''}`);
    if (card.kind === 'wild4') notes.push(`chose ${cap(chosenColor)}`);
    nextIdx = advanceIndex(state, nextIdx, 1);
  } else if (card.kind === 'reverse') {
    state.direction *= -1;
    if (n === 2) {
      notes.push('reverse acts as a skip');
      nextIdx = idx;
    } else {
      notes.push('direction reversed');
      nextIdx = advanceIndex(state, idx, 1);
    }
  }

  // Going out wins immediately. The card's draw effect above still happens.
  if (player.hand.length === 0) {
    finish(state, player, notes.join(' · '));
    return true;
  }

  let kind = 'play';
  if (player.hand.length === 1) {
    if (callUno === true) {
      notes.push(`${player.name} shouts UNO!`);
    } else {
      const drawn = drawCards(state, player, UNO_PENALTY);
      notes.push(`forgot to shout UNO — drew ${drawn}`);
      kind = 'penalty';
    }
  }

  state.currentPlayerId = state.players[nextIdx].id;
  state.turnRemaining = state.turnSeconds;
  announce(state, notes.join(' · '), kind, player.id);
  return true;
}

/** Draw one card for the current player. Returns true on success. */
function applyDraw(state, player) {
  if (!player || state.phase !== 'playing' || state.hasDrawn) return false;
  const card = drawOne(state);
  const idx = playerIndexById(state, player.id);

  if (!card) {
    // Nothing left to draw: the turn passes.
    state.currentPlayerId = state.players[advanceIndex(state, idx, 1)].id;
    state.turnRemaining = state.turnSeconds;
    announce(state, `${player.name} could not draw — turn passes`, 'info', player.id);
    return true;
  }

  player.hand.push(card);
  if (isPlayable(card, state)) {
    state.hasDrawn = true;
    state.drawnCardId = card.id;
    state.turnRemaining = state.turnSeconds;
    announce(state, `${player.name} drew a card — play it or pass`, 'draw', player.id);
    return true;
  }

  state.hasDrawn = false;
  state.drawnCardId = null;
  state.currentPlayerId = state.players[advanceIndex(state, idx, 1)].id;
  state.turnRemaining = state.turnSeconds;
  announce(state, `${player.name} drew a card and passed`, 'draw', player.id);
  return true;
}

/** Decline to play the card just drawn. Only valid while hasDrawn is set. */
function applyPass(state, player) {
  if (!player || state.phase !== 'playing' || !state.hasDrawn) return false;
  const idx = playerIndexById(state, player.id);
  state.hasDrawn = false;
  state.drawnCardId = null;
  state.currentPlayerId = state.players[advanceIndex(state, idx, 1)].id;
  state.turnRemaining = state.turnSeconds;
  announce(state, `${player.name} passed`, 'pass', player.id);
  return true;
}

/** Play a card for a timed-out or offline player, always saying UNO. */
function autoPlayOne(state, player, cardId) {
  const card = player.hand.find((c) => c.id === cardId);
  if (!card) return false;
  const color = card.color === 'wild' ? bestColor(state, player) : null;
  return applyPlay(state, player, card.id, color, true);
}

/** Act for the current player when their timer runs out or they are offline. */
function autoAct(state) {
  if (state.phase !== 'playing') return false;
  const player = state.players[playerIndexById(state, state.currentPlayerId)];
  if (!player) return false;

  if (state.hasDrawn) {
    const drawn = player.hand.find((c) => c.id === state.drawnCardId);
    if (drawn && isPlayable(drawn, state)) return autoPlayOne(state, player, drawn.id);
    return applyPass(state, player);
  }

  const pick = autoPickCard(state, player);
  if (pick) return autoPlayOne(state, player, pick.id);

  // No playable card: draw. If the drawn card is playable, play it at once.
  if (!applyDraw(state, player)) return false;
  if (state.phase === 'playing' && state.hasDrawn) {
    const drawn = player.hand.find((c) => c.id === state.drawnCardId);
    if (drawn && isPlayable(drawn, state)) return autoPlayOne(state, player, drawn.id);
    return applyPass(state, player);
  }
  return true;
}

export default {
  create(players) {
    const list = (players || []).map((p) => ({
      id: p.id,
      name: p.name || 'Player',
      avatar: p.avatar || '👾',
      color: p.color || '#FF5C9A',
      hand: [],
    }));
    const drawPile = makeDeck();

    // Deal seven cards each, one at a time around the table.
    for (let round = 0; round < 7; round += 1) {
      for (const player of list) {
        const card = drawPile.pop();
        if (card) player.hand.push(card);
      }
    }

    // First discard must be a number card. Any action/wild cards skipped over
    // go back into the draw pile, which is shuffled again.
    const skipped = [];
    let first = null;
    while (drawPile.length > 0) {
      const card = drawPile.pop();
      if (card.kind === 'number') {
        first = card;
        break;
      }
      skipped.push(card);
    }
    if (skipped.length > 0) {
      drawPile.push(...skipped);
      shuffle(drawPile);
    }

    const state = {
      type: 'uno',
      phase: 'playing',
      players: list,
      drawPile,
      discard: first ? [first] : [],
      currentColor: first ? first.color : COLORS[0],
      currentPlayerId: list[0]?.id ?? null,
      direction: 1,
      turnSeconds: TURN_SECONDS,
      turnRemaining: TURN_SECONDS,
      hasDrawn: false,
      drawnCardId: null,
      offline: {},
      seq: 0,
      event: null,
      log: [],
      results: null,
      headline: null,
    };

    if (first && list.length > 0) {
      announce(
        state,
        `First card is ${cardName(first)} — ${list[0].name} starts`,
        'info',
        list[0].id
      );
    }
    return state;
  },

  onAction(state, playerId, action) {
    if (!state || state.phase !== 'playing' || !action || typeof action !== 'object') return;
    const player = state.players.find((p) => p.id === playerId);
    if (!player || state.currentPlayerId !== playerId) return;

    if (action.type === 'play') {
      const cardId = typeof action.cardId === 'string' ? action.cardId : null;
      if (!cardId) return;
      const card = player.hand.find((c) => c.id === cardId);
      if (!card || !isPlayable(card, state)) return;
      if (card.color === 'wild' && !COLORS.includes(action.color)) return;
      applyPlay(state, player, cardId, action.color, action.callUno === true);
      return;
    }

    if (action.type === 'draw') {
      if (state.hasDrawn) return;
      applyDraw(state, player);
      return;
    }

    if (action.type === 'pass') {
      if (!state.hasDrawn) return;
      applyPass(state, player);
    }
  },

  onTick(state, dt) {
    if (!state || state.phase !== 'playing') return false;
    const before = Math.round(state.turnRemaining * 10);
    state.turnRemaining = Math.max(0, state.turnRemaining - dt);
    const current = state.players[playerIndexById(state, state.currentPlayerId)];
    const offline = Boolean(current && state.offline && state.offline[current.id]);

    if (current && ((offline && state.turnRemaining <= state.turnSeconds - OFFLINE_GRACE) || state.turnRemaining <= 0)) {
      autoAct(state);
      return true;
    }
    return Math.round(state.turnRemaining * 10) !== before;
  },

  onLeave(state, playerId) {
    if (!state || state.phase !== 'playing') return;
    if (!state.offline) state.offline = {};
    if (!state.players.some((p) => p.id === playerId)) return;
    state.offline[playerId] = true;
    if (state.currentPlayerId === playerId) {
      state.turnRemaining = Math.min(state.turnRemaining, state.turnSeconds - OFFLINE_GRACE);
    }
  },

  onRejoin(state, playerId) {
    if (!state || !state.offline) return;
    delete state.offline[playerId];
    if (state.phase === 'playing' && state.currentPlayerId === playerId) {
      // Give a returning player a fair moment to see the table.
      state.turnRemaining = Math.max(state.turnRemaining, Math.min(state.turnSeconds, 8));
    }
  },

  view(state, playerId) {
    if (!state) return null;
    const me = state.players.find((p) => p.id === playerId) || null;
    const top = topCard(state);
    const isTurn = Boolean(me && state.currentPlayerId === me.id);
    const hand = me ? me.hand.map((card) => ({ ...card })) : [];
    const playableIds =
      me && isTurn ? me.hand.filter((card) => isPlayable(card, state)).map((card) => card.id) : [];
    const offline = { ...(state.offline || {}) };

    return {
      type: 'uno',
      phase: state.phase,
      viewerId: playerId,
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        handCount: p.hand.length,
        offline: Boolean(offline[p.id]),
        isTurn: p.id === state.currentPlayerId,
        isMe: p.id === playerId,
      })),
      topCard: top ? { ...top } : null,
      currentColor: state.currentColor,
      direction: state.direction,
      currentPlayerId: state.currentPlayerId,
      turnSeconds: state.turnSeconds,
      turnRemaining: state.turnRemaining,
      hasDrawn: Boolean(state.hasDrawn),
      drawPileCount: state.drawPile.length,
      discardCount: state.discard.length,
      event: state.event ? { ...state.event } : null,
      log: (state.log || []).map((entry) => ({ ...entry })),
      seq: state.seq,
      offline,
      results: state.results || null,
      headline: state.headline || null,
      you: {
        id: me ? me.id : playerId,
        name: me ? me.name : '',
        hand,
        handCount: hand.length,
        playableIds,
        isTurn,
        canPlay: isTurn && playableIds.length > 0,
        canDraw: isTurn && !state.hasDrawn,
        canPass: isTurn && Boolean(state.hasDrawn),
        hasDrawn: Boolean(state.hasDrawn),
        drawnCardId: isTurn ? state.drawnCardId : null,
        mustCallUno: hand.length === 2,
      },
    };
  },
};
