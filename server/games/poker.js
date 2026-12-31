// Poker Night — Texas Hold'em for 2–6 players. The host screen watches; phones play.
// One table, 1,000 starting chips, 50/100 blinds, up to 8 hands. The match ends
// when one player holds every chip or after the 8th hand. Busted players stay
// seated as "Out" and spectate until the match ends.
//
// Phases: 'playing' (betting + running out the board), 'showdown' (5s reveal),
// 'over' (final results for the shared Results screen).
// Client action shape: { type: 'act', move: 'fold' | 'check' | 'call' | 'raise' | 'allin', raiseTo?: number }
// `raiseTo` is the player's total chips committed on the current street after the raise.

const START_CHIPS = 1000;
const SMALL_BLIND = 50;
const BIG_BLIND = 100;
const MAX_HANDS = 8;
const TURN_SECONDS = 25;
const OFFLINE_GRACE = 4;
const SHOWDOWN_SECONDS = 5;
const MAX_LOG = 50;

const SUITS = ['s', 'h', 'd', 'c'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
const RANK_VALUE = { 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, T: 10, J: 11, Q: 12, K: 13, A: 14 };
const RANK_WORD = {
  2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine',
  10: 'Ten', 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace',
};
const RANK_PLURAL = {
  2: 'Twos', 3: 'Threes', 4: 'Fours', 5: 'Fives', 6: 'Sixes', 7: 'Sevens', 8: 'Eights', 9: 'Nines',
  10: 'Tens', 11: 'Jacks', 12: 'Queens', 13: 'Kings', 14: 'Aces',
};
const SUIT_SYMBOL = { s: '♠', h: '♥', d: '♦', c: '♣' };
const STREET_NAMES = ['preflop', 'flop', 'turn', 'river', 'showdown'];
const MOVES = ['fold', 'check', 'call', 'raise', 'allin'];

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function fmt(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function cardText(card) {
  if (!card) return '?';
  const rank = card[0] === 'T' ? '10' : card[0];
  return `${rank}${SUIT_SYMBOL[card[1]] || ''}`;
}

function nameList(names) {
  if (!names.length) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function makeDeck() {
  const deck = [];
  for (const s of SUITS) for (const r of RANKS) deck.push(`${r}${s}`);
  return deck;
}

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------------------
// Hand evaluation (best 5 of 5–7 cards)
// ---------------------------------------------------------------------------

function compareScores(a, b) {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

function evaluateFive(cards) {
  const vals = cards.map((c) => RANK_VALUE[c[0]]).sort((a, b) => b - a);
  const suits = cards.map((c) => c[1]);
  const isFlush = suits.every((s) => s === suits[0]);
  const uniq = [...new Set(vals)];

  let straightHigh = 0;
  if (uniq.length === 5) {
    if (uniq[0] - uniq[4] === 4) straightHigh = uniq[0];
    else if (uniq[0] === 14 && uniq[1] === 5) straightHigh = 5; // wheel A-2-3-4-5
  }

  const counts = new Map();
  for (const v of vals) counts.set(v, (counts.get(v) || 0) + 1);
  const groups = [...counts.entries()]
    .map(([v, c]) => ({ v, c }))
    .sort((a, b) => b.c - a.c || b.v - a.v);

  if (isFlush && straightHigh) {
    return {
      cat: 8,
      scores: [8, straightHigh],
      name: straightHigh === 14 ? 'Royal Flush' : `${RANK_WORD[straightHigh]}-High Straight Flush`,
    };
  }
  if (groups[0].c === 4) {
    return {
      cat: 7,
      scores: [7, groups[0].v, groups[1].v],
      name: `Four of a Kind, ${RANK_PLURAL[groups[0].v]}`,
    };
  }
  if (groups[0].c === 3 && groups[1].c === 2) {
    return {
      cat: 6,
      scores: [6, groups[0].v, groups[1].v],
      name: `Full House, ${RANK_PLURAL[groups[0].v]} over ${RANK_PLURAL[groups[1].v]}`,
    };
  }
  if (isFlush) {
    return {
      cat: 5,
      scores: [5, ...vals],
      name: `${RANK_WORD[vals[0]]}-High Flush`,
    };
  }
  if (straightHigh) {
    return {
      cat: 4,
      scores: [4, straightHigh],
      name: `${RANK_WORD[straightHigh]}-High Straight`,
    };
  }
  if (groups[0].c === 3) {
    return {
      cat: 3,
      scores: [3, groups[0].v, ...groups.slice(1).map((g) => g.v)],
      name: `Three of a Kind, ${RANK_PLURAL[groups[0].v]}`,
    };
  }
  if (groups[0].c === 2 && groups[1].c === 2) {
    return {
      cat: 2,
      scores: [2, groups[0].v, groups[1].v, groups[2].v],
      name: `Two Pair, ${RANK_PLURAL[groups[0].v]} and ${RANK_PLURAL[groups[1].v]}`,
    };
  }
  if (groups[0].c === 2) {
    return {
      cat: 1,
      scores: [1, groups[0].v, ...groups.slice(1).map((g) => g.v)],
      name: `Pair of ${RANK_PLURAL[groups[0].v]}`,
    };
  }
  return { cat: 0, scores: [0, ...vals], name: `${RANK_WORD[vals[0]]} High` };
}

/** Best five-card hand from 5, 6 or 7 cards. Returns null when fewer than 5 cards. */
function evaluateBest(cards) {
  if (!Array.isArray(cards) || cards.length < 5) return null;
  const n = cards.length;
  let best = null;
  for (let a = 0; a < n - 4; a += 1) {
    for (let b = a + 1; b < n - 3; b += 1) {
      for (let c = b + 1; c < n - 2; c += 1) {
        for (let d = c + 1; d < n - 1; d += 1) {
          for (let e = d + 1; e < n; e += 1) {
            const hand = evaluateFive([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (!best || compareScores(hand.scores, best.scores) > 0) {
              best = { ...hand, best: [cards[a], cards[b], cards[c], cards[d], cards[e]] };
            }
          }
        }
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// State helpers
// ---------------------------------------------------------------------------

function findPlayer(state, id) {
  return state.players.find((p) => p.id === id) || null;
}

function seatOf(state, id) {
  return state.players.findIndex((p) => p.id === id);
}

function addLog(state, text, kind = 'info', playerId = null) {
  state.seq += 1;
  const entry = { seq: state.seq, text, kind, playerId };
  state.log.push(entry);
  if (state.log.length > MAX_LOG) state.log.splice(0, state.log.length - MAX_LOG);
  return entry;
}

function nextActiveIndex(state, from) {
  const n = state.players.length;
  for (let step = 1; step <= n; step += 1) {
    const i = (((from + step) % n) + n) % n;
    if (state.players[i].chips > 0) return i;
  }
  return -1;
}

/** IDs of players matching `pred`, in clockwise order starting after seat `startIndex`. */
function orderIdsAfter(state, startIndex, pred) {
  const n = state.players.length;
  const out = [];
  for (let step = 1; step <= n; step += 1) {
    const i = (((startIndex + step) % n) + n) % n;
    const p = state.players[i];
    if (pred(p, i)) out.push(p.id);
  }
  return out;
}

/** Winners in the order used for odd chips: first seat left of the dealer, clockwise. */
function orderLeftOfButton(state, ids) {
  const wanted = new Set(ids);
  const n = state.players.length;
  const out = [];
  const start = Number.isInteger(state.buttonIndex) ? state.buttonIndex : -1;
  for (let step = 1; step <= n; step += 1) {
    const p = state.players[(((start + step) % n) + n) % n];
    if (wanted.has(p.id)) {
      out.push(p.id);
      wanted.delete(p.id);
    }
  }
  for (const id of ids) if (wanted.has(id)) out.push(id);
  return out;
}

function totalChips(state) {
  return state.players.reduce((sum, p) => sum + p.chips, 0);
}

function potTotal(state) {
  return state.players.reduce((sum, p) => sum + p.committed, 0);
}

function commitChips(player, amount) {
  const pay = Math.max(0, Math.min(player.chips, Math.floor(amount)));
  player.chips -= pay;
  player.streetBet += pay;
  player.committed += pay;
  return pay;
}

// ---------------------------------------------------------------------------
// Betting rules
// ---------------------------------------------------------------------------

/**
 * What the player may legally do right now. Returns null when it is not their turn.
 * `callAmount` is the chips needed to call (may be less than toCall on a short all-in).
 */
function legalFor(state, player) {
  if (!state || state.phase !== 'playing' || !player) return null;
  if (!state.pending.length || state.pending[0] !== player.id) return null;
  if (!player.inHand || player.folded || player.allIn) return null;

  const toCall = Math.max(0, state.currentBet - player.streetBet);
  const maxRaiseTo = player.streetBet + player.chips;
  const canRaise = !player.actedThisStreet && player.chips > 0 && maxRaiseTo > state.currentBet;
  const rawMin = Math.max(state.currentBet + state.minRaise, BIG_BLIND);
  const canFullRaise = canRaise && maxRaiseTo >= rawMin;

  return {
    toCall,
    callAmount: Math.min(toCall, player.chips),
    canCheck: toCall === 0,
    canCall: toCall > 0 && player.chips > 0,
    canFold: true,
    canRaise: canFullRaise,
    // A player who already acted can only go all-in to call a short all-in, not to raise.
    canAllIn: player.chips > 0 && (!player.actedThisStreet || player.chips <= toCall),
    minRaiseTo: canFullRaise ? rawMin : null,
    maxRaiseTo,
  };
}

/** Drop players who cannot act, and close the street if the last actor has nothing to call. */
function normalizePending(state) {
  state.pending = state.pending.filter((id) => {
    const p = findPlayer(state, id);
    return p && p.inHand && !p.folded && !p.allIn;
  });

  if (state.pending.length === 1) {
    const actor = findPlayer(state, state.pending[0]);
    const alive = state.players.filter((p) => p.inHand && !p.folded);
    const others = alive.filter((p) => p.id !== actor.id);
    // Everyone else is all-in or folded. The lone player only acts if they still owe chips.
    if (others.every((p) => p.allIn) && actor.streetBet >= state.currentBet) {
      state.pending = [];
    }
  }
}

function startTurn(state) {
  const id = state.pending[0];
  state.currentActorId = id;
  state.turnLeft = TURN_SECONDS;
  state.offlineWait = state.offline[id] ? OFFLINE_GRACE : null;
  state._bucket = -1;
}

function dealStreet(state) {
  if (state.street === 0) {
    state.board.push(state.deck.pop(), state.deck.pop(), state.deck.pop());
    state.street = 1;
    addLog(state, `Flop: ${state.board.map(cardText).join(' ')}`, 'street');
  } else if (state.street === 1) {
    state.board.push(state.deck.pop());
    state.street = 2;
    addLog(state, `Turn: ${cardText(state.board[3])}`, 'street');
  } else if (state.street === 2) {
    state.board.push(state.deck.pop());
    state.street = 3;
    addLog(state, `River: ${cardText(state.board[4])}`, 'street');
  }
}

function openNextStreet(state) {
  dealStreet(state);
  state.currentBet = 0;
  state.minRaise = BIG_BLIND;
  for (const p of state.players) {
    p.streetBet = 0;
    p.actedThisStreet = false;
  }
  state.pending = orderIdsAfter(state, state.buttonIndex, (p) => p.inHand && !p.folded && !p.allIn);
  normalizePending(state);
}

/** Move the hand forward until someone must act, a street runs out, or the hand is decided. */
function progress(state) {
  let guard = 0;
  while (state.phase === 'playing' && guard < 24) {
    guard += 1;
    normalizePending(state);
    const alive = state.players.filter((p) => p.inHand && !p.folded);

    if (alive.length <= 1) {
      endByFold(state, alive[0] || null);
      return;
    }
    if (state.pending.length > 0) {
      startTurn(state);
      return;
    }
    if (state.street >= 3) {
      doShowdown(state);
      return;
    }
    openNextStreet(state);
  }
}

// ---------------------------------------------------------------------------
// Pots, refunds, payouts
// ---------------------------------------------------------------------------

/** Return chips that no other player could match. At most one player can have them. */
function refundUncalled(state) {
  const contribs = state.players
    .filter((p) => p.committed > 0)
    .sort((a, b) => b.committed - a.committed || a.seat - b.seat);
  if (contribs.length === 0) return null;

  if (contribs.length === 1) {
    const p = contribs[0];
    const amount = p.committed;
    p.chips += amount;
    p.committed = 0;
    p.streetBet = Math.max(0, p.streetBet - amount);
    if (p.chips > 0) p.allIn = false;
    return { playerId: p.id, amount };
  }

  const top = contribs[0];
  const second = contribs[1];
  if (top.committed > second.committed) {
    const amount = top.committed - second.committed;
    top.chips += amount;
    top.committed -= amount;
    top.streetBet = Math.max(0, top.streetBet - amount);
    if (top.chips > 0) top.allIn = false;
    return { playerId: top.id, amount };
  }
  return null;
}

/** Layered main / side pots from each player's total hand contribution (after refunds). */
function buildPots(state) {
  const contributors = state.players.filter((p) => p.committed > 0);
  const levels = [...new Set(contributors.map((p) => p.committed))].sort((a, b) => a - b);
  const pots = [];
  let prev = 0;
  let carry = 0;

  for (const level of levels) {
    const slice = level - prev;
    prev = level;
    const here = contributors.filter((p) => p.committed >= level);
    const amount = slice * here.length;
    if (amount <= 0) continue;
    const eligible = here.filter((p) => p.inHand && !p.folded).map((p) => p.id);
    if (eligible.length === 0) {
      carry += amount;
      continue;
    }
    pots.push({
      label: pots.length === 0 ? 'Main pot' : `Side pot ${pots.length}`,
      amount: amount + carry,
      eligible,
    });
    carry = 0;
  }

  if (carry > 0 && pots.length > 0) pots[pots.length - 1].amount += carry;
  return pots;
}

/**
 * Refund uncalled chips, evaluate the live hands and pay every pot.
 * Mutates player stacks and returns the showdown summary. Assumes the board is complete.
 */
function settleShowdown(state) {
  const refund = refundUncalled(state);
  const alive = state.players.filter((p) => p.inHand && !p.folded);
  const evals = {};
  for (const p of alive) {
    p.won = 0;
    evals[p.id] = evaluateBest([...p.holeCards, ...state.board]);
  }

  const rawPots = buildPots(state);
  const potResults = [];
  const payouts = {};
  const handNames = {};
  const bestCards = {};

  for (const p of alive) {
    if (!evals[p.id]) continue;
    handNames[p.id] = evals[p.id].name;
    bestCards[p.id] = [...evals[p.id].best];
  }

  rawPots.forEach((pot, index) => {
    const contenders = pot.eligible.map((id) => findPlayer(state, id)).filter(Boolean);
    let best = null;
    let winnerIds = [];
    for (const p of contenders) {
      const hand = evals[p.id];
      if (!hand) continue;
      const cmp = best ? compareScores(hand.scores, best.scores) : 1;
      if (cmp > 0) {
        best = hand;
        winnerIds = [p.id];
      } else if (cmp === 0) {
        winnerIds.push(p.id);
      }
    }
    if (!best || winnerIds.length === 0) return;

    const ordered = orderLeftOfButton(state, winnerIds);
    const share = Math.floor(pot.amount / ordered.length);
    let remainder = pot.amount - share * ordered.length;
    const shares = {};
    for (const id of ordered) {
      const amount = share + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
      shares[id] = amount;
      payouts[id] = (payouts[id] || 0) + amount;
      const p = findPlayer(state, id);
      if (p) {
        p.chips += amount;
        p.won = (p.won || 0) + amount;
        if (index === 0) p.handsWon = (p.handsWon || 0) + 1;
      }
    }

    potResults.push({
      label: pot.label,
      amount: pot.amount,
      eligible: [...pot.eligible],
      winners: ordered,
      shares,
      handName: best.name,
      bestCards: [...best.best],
    });
  });

  return {
    refund,
    alive: alive.map((p) => p.id),
    pots: potResults,
    payouts,
    handNames,
    bestCards,
    totalPot: potResults.reduce((sum, pot) => sum + pot.amount, 0),
  };
}

// ---------------------------------------------------------------------------
// Hand / match endings
// ---------------------------------------------------------------------------

function completeHand(state) {
  state.handsPlayed += 1;
  state.finalHand = state.handsPlayed >= MAX_HANDS || state.players.filter((p) => p.chips > 0).length <= 1;
  state.phase = 'showdown';
  state.street = 4;
  state.showdownSeconds = SHOWDOWN_SECONDS;
  state.showdownLeft = SHOWDOWN_SECONDS;
  state.pending = [];
  state.currentActorId = null;
  state.turnLeft = 0;
  state.offlineWait = null;
  for (const p of state.players) {
    p.streetBet = 0;
    p.allIn = false;
  }
  state._bucket = -1;
}

function endByFold(state, winner) {
  const refund = refundUncalled(state);
  const total = potTotal(state);
  if (winner) {
    winner.chips += total;
    winner.won = total;
    winner.handsWon = (winner.handsWon || 0) + 1;
  }
  state.showdown = {
    reason: 'fold',
    winnerId: winner ? winner.id : null,
    revealIds: [],
    pots:
      winner && total > 0
        ? [
            {
              label: 'Main pot',
              amount: total,
              eligible: [winner.id],
              winners: [winner.id],
              shares: { [winner.id]: total },
              handName: '',
              bestCards: [],
            },
          ]
        : [],
    payouts: winner && total > 0 ? { [winner.id]: total } : {},
    totalPot: total,
    handNames: {},
    bestCards: {},
  };

  if (refund && refund.amount > 0) {
    const p = findPlayer(state, refund.playerId);
    addLog(state, `${p ? p.name : 'Player'} gets ${fmt(refund.amount)} back (uncalled).`, 'info', refund.playerId);
  }
  if (winner) {
    addLog(state, `${winner.name} wins ${fmt(total)} — everyone else folded.`, 'win', winner.id);
  }
  completeHand(state);
}

function doShowdown(state) {
  const settled = settleShowdown(state);
  state.showdown = {
    reason: 'showdown',
    winnerId: null,
    revealIds: settled.alive,
    pots: settled.pots,
    payouts: settled.payouts,
    totalPot: settled.totalPot,
    handNames: settled.handNames,
    bestCards: settled.bestCards,
  };

  if (settled.refund && settled.refund.amount > 0) {
    const p = findPlayer(state, settled.refund.playerId);
    addLog(state, `${p ? p.name : 'Player'} gets ${fmt(settled.refund.amount)} back (uncalled).`, 'info', settled.refund.playerId);
  }

  for (const pot of settled.pots) {
    const names = pot.winners.map((id) => findPlayer(state, id)?.name || 'Player');
    const hand = pot.handName || 'the best hand';
    if (names.length === 1) {
      addLog(state, `${names[0]} wins ${fmt(pot.amount)} with ${hand}.`, 'win', pot.winners[0]);
    } else {
      addLog(state, `${nameList(names)} split ${fmt(pot.amount)} with ${hand}.`, 'win');
    }
  }
  completeHand(state);
}

function buildResults(state) {
  return state.players
    .slice()
    .sort((a, b) => b.chips - a.chips || a.seat - b.seat)
    .map((p) => ({
      playerId: p.id,
      name: p.name,
      color: p.color,
      avatar: p.avatar,
      score: p.chips,
      label: p.chips > 0 ? `${fmt(p.chips)} chips` : 'Out',
    }));
}

function finishMatch(state) {
  const results = buildResults(state);
  state.results = results;
  const top = results[0];
  const tied = results.filter((r) => r.score === top.score);
  if (tied.length > 1) {
    state.headline = `${nameList(tied.map((r) => r.name))} split the Poker Night crown at ${fmt(top.score)} chips!`;
  } else {
    state.headline = `${top.name} takes Poker Night with ${fmt(top.score)} chips!`;
  }
  state.phase = 'over';
  state.pending = [];
  state.currentActorId = null;
  state.turnLeft = 0;
  state.showdownLeft = 0;
  state.offlineWait = null;
  state._bucket = 0;
}

// ---------------------------------------------------------------------------
// Starting a hand
// ---------------------------------------------------------------------------

function postBlind(state, player, amount, label) {
  const paid = commitChips(player, amount);
  if (player.chips === 0) player.allIn = true;
  addLog(
    state,
    `${player.name} posts ${label} ${fmt(paid)}${player.allIn ? ' and is all-in' : ''}.`,
    player.allIn ? 'allin' : 'blind',
    player.id
  );
  return paid;
}

function startHand(state) {
  const activeCount = state.players.filter((p) => p.chips > 0).length;
  if (activeCount < 2) {
    finishMatch(state);
    return;
  }

  state.handNumber += 1;
  state.phase = 'playing';
  state.board = [];
  state.street = 0;
  state.deck = shuffle(makeDeck());
  state.pending = [];
  state.currentActorId = null;
  state.turnLeft = 0;
  state.offlineWait = null;
  state.showdown = null;
  state.showdownLeft = 0;
  state.finalHand = false;
  state.lastAction = null;
  state.log = [];
  state.currentBet = 0;
  state.minRaise = BIG_BLIND;

  const n = state.players.length;

  // Dealer button moves to the next player with chips.
  state.buttonIndex = nextActiveIndex(state, state.buttonIndex);
  state.buttonId = state.players[state.buttonIndex].id;

  for (const p of state.players) {
    p.holeCards = [];
    p.folded = false;
    p.allIn = false;
    p.inHand = p.chips > 0;
    p.streetBet = 0;
    p.committed = 0;
    p.actedThisStreet = false;
    p.won = 0;
  }

  // Two cards each, starting left of the button, one at a time.
  for (let round = 0; round < 2; round += 1) {
    for (let step = 1; step <= n; step += 1) {
      const p = state.players[(state.buttonIndex + step) % n];
      if (p.inHand) p.holeCards.push(state.deck.pop());
    }
  }

  // Blinds: heads-up the dealer is the small blind. With 3+ the blinds are left of the dealer.
  let sbIdx;
  let bbIdx;
  if (activeCount === 2) {
    sbIdx = state.buttonIndex;
    bbIdx = nextActiveIndex(state, sbIdx);
  } else {
    sbIdx = nextActiveIndex(state, state.buttonIndex);
    bbIdx = nextActiveIndex(state, sbIdx);
  }
  const sb = state.players[sbIdx];
  const bb = state.players[bbIdx];
  state.smallBlindId = sb.id;
  state.bigBlindId = bb.id;

  addLog(
    state,
    `Hand ${state.handNumber} of ${MAX_HANDS}${state.handNumber === MAX_HANDS ? ' — final hand' : ''} · blinds ${fmt(SMALL_BLIND)}/${fmt(BIG_BLIND)} · ${state.players[state.buttonIndex].name} has the button.`,
    'info'
  );

  const sbPaid = postBlind(state, sb, SMALL_BLIND, 'small blind');
  const bbPaid = postBlind(state, bb, BIG_BLIND, 'big blind');

  // Normally 50/100. With a short all-in blind, the largest live bet is the current bet.
  state.currentBet = Math.max(sbPaid, bbPaid);
  state.minRaise = BIG_BLIND;
  for (const p of state.players) p.actedThisStreet = false;

  // First to act pre-flop: next player left of the big blind (heads-up: the dealer/SB).
  state.pending = orderIdsAfter(state, bbIdx, (p) => p.inHand && !p.folded && !p.allIn);
  normalizePending(state);
  state._bucket = -1;

  progress(state);
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function applyMove(state, playerId, move, raiseTo, autoReason = null) {
  if (!state || state.phase !== 'playing') return false;
  const player = findPlayer(state, playerId);
  const legal = legalFor(state, player);
  if (!legal || !MOVES.includes(move)) return false;
  if (move === 'check' && !legal.canCheck) return false;
  if (move === 'call' && !legal.canCall) return false;
  if (move === 'raise') {
    if (!legal.canRaise) return false;
    if (!Number.isInteger(raiseTo)) return false;
    if (raiseTo < legal.minRaiseTo || raiseTo > legal.maxRaiseTo) return false;
  }
  if (move === 'allin' && !legal.canAllIn) return false;

  const actorId = player.id;
  const actorIdx = seatOf(state, actorId);
  const oldBet = state.currentBet;
  const oldMinRaise = state.minRaise;
  let text = '';
  let kind = move;
  let allIn = false;
  let amount = 0;
  let loggedTo = null;
  let isRaise = false;
  let isFullRaise = false;

  // Remove the actor from the pending queue; raises may add players back.
  state.pending = state.pending.filter((id) => id !== actorId);

  if (move === 'fold') {
    player.folded = true;
    player.actedThisStreet = true;
    text = `${player.name} folds`;
  } else if (move === 'check') {
    player.actedThisStreet = true;
    text = `${player.name} checks`;
  } else if (move === 'call') {
    player.actedThisStreet = true;
    const paid = commitChips(player, legal.callAmount);
    amount = paid;
    if (player.chips === 0) player.allIn = true;
    text = player.allIn
      ? `${player.name} calls ${fmt(paid)} and is all-in`
      : `${player.name} calls ${fmt(paid)}`;
  } else if (move === 'raise') {
    player.actedThisStreet = true;
    amount = raiseTo - player.streetBet;
    commitChips(player, amount);
    if (player.chips === 0) player.allIn = true;
    allIn = player.allIn;
    state.currentBet = raiseTo;
    isRaise = true;
    isFullRaise = true;
    state.minRaise = raiseTo - oldBet;
    text = allIn
      ? `${player.name} raises all-in to ${fmt(raiseTo)}`
      : `${player.name} raises to ${fmt(raiseTo)}`;
    loggedTo = raiseTo;
    kind = 'raise';
  } else if (move === 'allin') {
    player.actedThisStreet = true;
    const totalTo = player.streetBet + player.chips;
    const paid = commitChips(player, player.chips);
    amount = paid;
    player.allIn = true;
    allIn = true;
    if (totalTo > oldBet) {
      state.currentBet = totalTo;
      isRaise = true;
      isFullRaise = totalTo - oldBet >= oldMinRaise;
      if (isFullRaise) state.minRaise = totalTo - oldBet;
      text = `${player.name} moves all-in to ${fmt(totalTo)}`;
      loggedTo = totalTo;
    } else {
      text = `${player.name} calls ${fmt(paid)} and is all-in`;
    }
    kind = 'allin';
  }

  // Rebuild the queue after an aggressive action.
  if (isRaise) {
    if (isFullRaise) {
      for (const p of state.players) {
        if (p.id !== actorId && p.inHand && !p.folded && !p.allIn) p.actedThisStreet = false;
      }
      state.pending = orderIdsAfter(
        state,
        actorIdx,
        (p) => p.id !== actorId && p.inHand && !p.folded && !p.allIn
      );
    } else {
      // Short all-in: players who already acted only owe the difference and may not re-raise.
      state.pending = orderIdsAfter(state, actorIdx, (p) => {
        if (p.id === actorId || !p.inHand || p.folded || p.allIn) return false;
        return state.pending.includes(p.id) || p.streetBet < state.currentBet;
      });
    }
  }

  const suffix = autoReason === 'offline' ? ' — offline auto' : autoReason === 'timeout' ? ' — timeout auto' : '';
  const actionText = `${text}${suffix}`;
  state.seqLog = (state.seqLog || 0) + 1;
  const logged = addLog(state, actionText, kind, actorId);
  state.lastAction = {
    seq: logged.seq,
    playerId: actorId,
    name: player.name,
    move,
    kind,
    amount,
    raiseTo: loggedTo,
    allIn,
    auto: autoReason,
    text: actionText,
    street: state.street,
  };

  progress(state);
  return true;
}

function autoAct(state, reason) {
  const player = findPlayer(state, state.currentActorId);
  if (!player) return false;
  const legal = legalFor(state, player);
  if (!legal) return false;
  const move = legal.canCheck ? 'check' : 'fold';
  return applyMove(state, player.id, move, undefined, reason);
}

// ---------------------------------------------------------------------------
// Module
// ---------------------------------------------------------------------------

export default {
  create(players) {
    const roster = (players || []).filter((p) => p && p.id).slice(0, 6);
    const state = {
      type: 'poker',
      phase: 'playing',
      handNumber: 0,
      handsPlayed: 0,
      maxHands: MAX_HANDS,
      startingChips: START_CHIPS,
      smallBlind: SMALL_BLIND,
      bigBlind: BIG_BLIND,
      players: roster.map((p, i) => ({
        id: p.id,
        seat: i,
        name: p.name || 'Player',
        avatar: p.avatar || '👾',
        color: p.color || '#22d3ee',
        chips: START_CHIPS,
        holeCards: [],
        folded: false,
        allIn: false,
        inHand: false,
        streetBet: 0,
        committed: 0,
        actedThisStreet: false,
        won: 0,
        handsWon: 0,
      })),
      offline: {},
      deck: [],
      board: [],
      street: 0,
      buttonIndex: -1,
      buttonId: null,
      smallBlindId: null,
      bigBlindId: null,
      currentBet: 0,
      minRaise: BIG_BLIND,
      pending: [],
      currentActorId: null,
      turnLeft: 0,
      turnSeconds: TURN_SECONDS,
      offlineWait: null,
      offlineGrace: OFFLINE_GRACE,
      showdownSeconds: SHOWDOWN_SECONDS,
      showdownLeft: 0,
      log: [],
      lastAction: null,
      seq: 0,
      showdown: null,
      finalHand: false,
      _bucket: -1,
      results: null,
      headline: null,
    };
    for (const p of state.players) state.offline[p.id] = false;
    startHand(state);
    return state;
  },

  onAction(state, playerId, action) {
    if (!state || state.phase !== 'playing') return;
    if (!action || typeof action !== 'object' || action.type !== 'act') return;
    const move = typeof action.move === 'string' ? action.move.toLowerCase() : '';
    applyMove(state, playerId, move, action.raiseTo, null);
  },

  onTick(state, dt) {
    if (!state || state.phase === 'over') return false;
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const prevPhase = state.phase;
    let force = false;

    if (state.phase === 'playing') {
      if (!state.pending.length) {
        progress(state);
        force = true;
      }
      if (state.phase !== 'playing') return true;

      state.turnLeft = Math.max(0, state.turnLeft - step);
      const actor = findPlayer(state, state.currentActorId);
      let autoReason = null;

      if (actor && state.offline[actor.id]) {
        const wait = state.offlineWait == null ? OFFLINE_GRACE : state.offlineWait;
        state.offlineWait = Math.max(0, wait - step);
        if (state.offlineWait <= 0) autoReason = 'offline';
      }
      if (state.turnLeft <= 0) autoReason = autoReason || 'timeout';

      if (autoReason && actor) {
        autoAct(state, autoReason);
        force = true;
      }
    } else if (state.phase === 'showdown') {
      state.showdownLeft = Math.max(0, state.showdownLeft - step);
      if (state.showdownLeft <= 0) {
        if (state.finalHand) finishMatch(state);
        else startHand(state);
        force = true;
      }
    }

    if (state.phase === 'over') {
      state._bucket = 0;
      return true;
    }

    const timer = state.phase === 'showdown' ? state.showdownLeft : state.turnLeft;
    const bucket = Math.ceil(timer * 4);
    const changed = force || state.phase !== prevPhase || bucket !== state._bucket;
    state._bucket = bucket;
    return changed;
  },

  onLeave(state, playerId) {
    if (!state || state.phase === 'over') return;
    if (!findPlayer(state, playerId)) return;
    state.offline[playerId] = true;
    if (
      state.phase === 'playing' &&
      state.currentActorId === playerId &&
      state.pending.length > 0 &&
      (state.offlineWait == null || state.offlineWait > OFFLINE_GRACE)
    ) {
      state.offlineWait = OFFLINE_GRACE;
    }
  },

  onRejoin(state, playerId) {
    if (!state) return;
    if (!state.offline) state.offline = {};
    delete state.offline[playerId];
    if (state.phase === 'playing' && state.currentActorId === playerId) {
      state.offlineWait = null;
    }
  },

  view(state, playerId) {
    if (!state) return null;
    const own = findPlayer(state, playerId);
    const showdown = state.showdown;
    const revealIds = new Set(showdown?.revealIds || []);
    const isShowdown = !!showdown;

    const pot = isShowdown
      ? showdown.totalPot
      : state.players.reduce((sum, p) => sum + p.committed, 0);

    const players = state.players.map((p) => {
      const mine = p.id === playerId;
      const revealed = revealIds.has(p.id);
      let holeCards = null;
      if (mine) holeCards = [...p.holeCards];
      else if (revealed) holeCards = [...p.holeCards];

      let handName = null;
      if (revealed && showdown?.handNames?.[p.id]) handName = showdown.handNames[p.id];

      return {
        id: p.id,
        seat: p.seat,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        chips: p.chips,
        streetBet: p.streetBet,
        committed: p.committed,
        folded: p.folded,
        allIn: p.allIn,
        inHand: p.inHand,
        won: p.won || 0,
        handsWon: p.handsWon || 0,
        isDealer: p.id === state.buttonId,
        isSmallBlind: p.id === state.smallBlindId,
        isBigBlind: p.id === state.bigBlindId,
        offline: !!state.offline[p.id],
        isTurn: state.phase === 'playing' && state.currentActorId === p.id,
        holeCards,
        handName,
        isMe: mine,
      };
    });

    const ownView = own
      ? {
          id: own.id,
          seat: own.seat,
          chips: own.chips,
          streetBet: own.streetBet,
          committed: own.committed,
          folded: own.folded,
          allIn: own.allIn,
          inHand: own.inHand,
          out: !own.inHand && own.chips === 0,
          offline: !!state.offline[own.id],
          holeCards: [...own.holeCards],
          won: own.won || 0,
        }
      : {
          id: playerId,
          chips: 0,
          streetBet: 0,
          committed: 0,
          folded: true,
          allIn: false,
          inHand: false,
          out: true,
          offline: false,
          holeCards: [],
          won: 0,
        };

    const legal = state.phase === 'playing' && own ? legalFor(state, own) : null;
    const isTurn = state.phase === 'playing' && !!own && state.pending.length > 0 && state.pending[0] === own.id;
    const fullHand =
      own && own.holeCards.length === 2 && state.board.length >= 3
        ? evaluateBest([...own.holeCards, ...state.board])
        : null;

    const you = {
      ...ownView,
      isTurn,
      legal: legal
        ? {
            canFold: legal.canFold,
            canCheck: legal.canCheck,
            canCall: legal.canCall,
            canRaise: legal.canRaise,
            canAllIn: legal.canAllIn,
            toCall: legal.toCall,
            callAmount: legal.callAmount,
            minRaiseTo: legal.minRaiseTo,
            maxRaiseTo: legal.maxRaiseTo,
          }
        : {
            canFold: false,
            canCheck: false,
            canCall: false,
            canRaise: false,
            canAllIn: false,
            toCall: 0,
            callAmount: 0,
            minRaiseTo: null,
            maxRaiseTo: 0,
          },
      toCall: legal?.toCall ?? 0,
      callAmount: legal?.callAmount ?? 0,
      canCheck: !!legal?.canCheck,
      canCall: !!legal?.canCall,
      canRaise: !!legal?.canRaise,
      canAllIn: !!legal?.canAllIn,
      minRaiseTo: legal?.minRaiseTo ?? null,
      maxRaiseTo: legal?.maxRaiseTo ?? 0,
      handName: fullHand ? fullHand.name : null,
      bestCards: fullHand ? [...fullHand.best] : null,
      waitingForId: state.phase === 'playing' && !isTurn && state.currentActorId ? state.currentActorId : null,
    };

    let publicShowdown = null;
    if (showdown) {
      const hands = {};
      for (const p of state.players) {
        if (!revealIds.has(p.id)) continue;
        if (!showdown.handNames?.[p.id]) continue;
        hands[p.id] = {
          name: showdown.handNames[p.id],
          bestCards: [...(showdown.bestCards?.[p.id] || [])],
        };
      }
      publicShowdown = {
        reason: showdown.reason,
        winnerId: showdown.winnerId ?? null,
        revealIds: [...showdown.revealIds],
        pots: (showdown.pots || []).map((p) => ({
          label: p.label,
          amount: p.amount,
          eligible: [...p.eligible],
          winners: [...p.winners],
          shares: { ...(p.shares || {}) },
          handName: p.handName || '',
          bestCards: [...(p.bestCards || [])],
        })),
        payouts: { ...(showdown.payouts || {}) },
        totalPot: showdown.totalPot,
        hands,
      };
    }

    const out = {
      type: 'poker',
      phase: state.phase,
      street: state.street,
      streetName: STREET_NAMES[state.street] || 'showdown',
      handNumber: state.handNumber,
      handsPlayed: state.handsPlayed,
      maxHands: state.maxHands,
      finalHand: state.finalHand,
      startingChips: state.startingChips,
      blinds: { small: state.smallBlind, big: state.bigBlind },
      board: [...state.board],
      pot,
      players,
      buttonId: state.buttonId,
      smallBlindId: state.smallBlindId,
      bigBlindId: state.bigBlindId,
      currentBet: state.currentBet,
      minRaise: state.minRaise,
      currentActorId: state.phase === 'playing' ? state.currentActorId : null,
      pending: state.phase === 'playing' ? [...state.pending] : [],
      turnLeft: state.turnLeft,
      turnSeconds: state.turnSeconds,
      offlineGrace: state.offlineGrace,
      showdownLeft: state.showdownLeft,
      showdownSeconds: state.showdownSeconds,
      deckCount: state.deck.length,
      log: state.log.map((e) => ({ ...e })),
      lastAction: state.lastAction ? { ...state.lastAction } : null,
      showdown: publicShowdown,
      offline: { ...state.offline },
      viewerId: playerId,
      you,
      results: state.phase === 'over' && Array.isArray(state.results) ? state.results.map((r) => ({ ...r })) : undefined,
      headline: state.phase === 'over' ? state.headline || '' : undefined,
    };

    return out;
  },
};

// Test seam (not used by the room server). Pure helpers only; safe to ignore.
export const __test = {
  evaluateFive,
  evaluateBest,
  compareScores,
  buildPots,
  refundUncalled,
  settleShowdown,
  startHand,
  finishMatch,
  beginTurn: startTurn,
  potTotal,
  totalChips,
  legalFor,
  orderLeftOfButton,
  constants: { START_CHIPS, SMALL_BLIND, BIG_BLIND, MAX_HANDS, TURN_SECONDS, OFFLINE_GRACE, SHOWDOWN_SECONDS },
};
