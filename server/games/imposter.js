// Imposter — a cozy social deduction game for 3–10 players.
// Everyone gets the same secret word, except the imposter, who only gets the category.
// Everyone writes one clue, then everyone votes. Secrets live in state.secret and are
// stripped for each viewer by view(). view(state, null) is the big-screen host view:
// it never contains the word before the reveal, and never shows clue text while clues
// are still being written.

const WORD_BANK = [
  { word: 'Pizza', category: 'Food' },
  { word: 'Sushi', category: 'Food' },
  { word: 'Tacos', category: 'Food' },
  { word: 'Spaghetti', category: 'Food' },
  { word: 'Pancakes', category: 'Breakfast' },
  { word: 'Popcorn', category: 'Snacks' },
  { word: 'Chocolate', category: 'Snacks' },
  { word: 'Coffee', category: 'Drinks' },
  { word: 'Lemonade', category: 'Drinks' },
  { word: 'Ice cream', category: 'Dessert' },
  { word: 'Roller coaster', category: 'Places' },
  { word: 'Beach', category: 'Places' },
  { word: 'Castle', category: 'Places' },
  { word: 'Library', category: 'Places' },
  { word: 'Sandcastle', category: 'Places' },
  { word: 'Football', category: 'Sports' },
  { word: 'Swimming', category: 'Sports' },
  { word: 'Basketball', category: 'Sports' },
  { word: 'Tennis', category: 'Sports' },
  { word: 'Toothbrush', category: 'Objects' },
  { word: 'Umbrella', category: 'Objects' },
  { word: 'Pillow', category: 'Objects' },
  { word: 'Mirror', category: 'Objects' },
  { word: 'Sunglasses', category: 'Objects' },
  { word: 'Piggy bank', category: 'Objects' },
  { word: 'Vacuum cleaner', category: 'Objects' },
  { word: 'Eiffel Tower', category: 'Landmarks' },
  { word: 'Pyramids', category: 'Landmarks' },
  { word: 'Statue of Liberty', category: 'Landmarks' },
  { word: 'Elephant', category: 'Animals' },
  { word: 'Penguin', category: 'Animals' },
  { word: 'Octopus', category: 'Animals' },
  { word: 'Owl', category: 'Animals' },
  { word: 'Guitar', category: 'Music' },
  { word: 'Drum kit', category: 'Music' },
  { word: 'Piano', category: 'Music' },
  { word: 'Violin', category: 'Music' },
  { word: 'Rocket', category: 'Space' },
  { word: 'Astronaut', category: 'Space' },
  { word: 'Black hole', category: 'Space' },
  { word: 'Volcano', category: 'Nature' },
  { word: 'Rainbow', category: 'Nature' },
  { word: 'Waterfall', category: 'Nature' },
  { word: 'Vampire', category: 'Characters' },
  { word: 'Superhero', category: 'Characters' },
  { word: 'Tooth fairy', category: 'Characters' },
  { word: 'Pirate', category: 'Characters' },
  { word: 'Birthday party', category: 'Celebrations' },
  { word: 'Wedding', category: 'Celebrations' },
  { word: 'Fireworks', category: 'Celebrations' },
  { word: 'Snow', category: 'Weather' },
  { word: 'Thunderstorm', category: 'Weather' },
  { word: 'Tornado', category: 'Weather' },
  { word: 'Bicycle', category: 'Transport' },
  { word: 'Airplane', category: 'Transport' },
  { word: 'Submarine', category: 'Transport' },
  { word: 'Video game', category: 'Entertainment' },
  { word: 'Movie night', category: 'Entertainment' },
  { word: 'Karaoke', category: 'Entertainment' },
  { word: 'Robot', category: 'Technology' },
  { word: 'Smartphone', category: 'Technology' },
];

const PHASE_SECONDS = { reveal: 9, clue: 40, vote: 30, result: 9 };
const MAX_CLUE = 45;

function norm(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function cleanClue(raw) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CLUE);
}

function onlineIds(state) {
  return state.players.filter((p) => !state.offline[p.id]).map((p) => p.id);
}

function isOnline(state, id) {
  return Boolean(state.players.some((p) => p.id === id)) && !state.offline[id];
}

function setPhase(state, phase) {
  state.phase = phase;
  state.timeLimit = PHASE_SECONDS[phase];
  state.timeLeft = state.timeLimit;
  state._bucket = -1; // force the next tick to broadcast
}

function startClue(state) {
  setPhase(state, 'clue');
  for (const p of state.players) {
    if (!(p.id in state.clues)) state.clues[p.id] = null;
  }
}

function startVote(state) {
  setPhase(state, 'vote');
}

function allReady(state) {
  const ids = onlineIds(state);
  return ids.length > 0 && ids.every((id) => state.ready[id]);
}

function allClued(state) {
  const ids = onlineIds(state);
  return ids.length > 0 && ids.every((id) => Boolean(state.clues[id]));
}

function allVoted(state) {
  const ids = onlineIds(state);
  return ids.length > 0 && ids.every((id) => Boolean(state.votes[id]));
}

function resolveVote(state) {
  const ids = state.players.map((p) => p.id);
  const idSet = new Set(ids);
  const tally = {};
  for (const id of ids) tally[id] = 0;
  for (const [voterId, targetId] of Object.entries(state.votes)) {
    if (idSet.has(voterId) && idSet.has(targetId) && voterId !== targetId) {
      tally[targetId] += 1;
    }
  }

  const max = ids.reduce((best, id) => Math.max(best, tally[id]), 0);
  const top = max > 0 ? ids.filter((id) => tally[id] === max) : [];
  const ejectedId = top.length === 1 ? top[0] : null;

  const imposters = state.secret.imposters;
  const plural = imposters.length > 1;
  // Crew must eject EVERY imposter. With one vote this only happens with a single imposter.
  const crewWin = ejectedId !== null && imposters.every((id) => id === ejectedId);
  const wordUpper = state.secret.word.toUpperCase();

  const ejectedPlayer = state.players.find((p) => p.id === ejectedId) || null;
  const ejectedName = ejectedPlayer ? ejectedPlayer.name : 'The imposter';
  let headline;
  if (crewWin) {
    headline = `Gotcha! ${ejectedName} was the imposter. The secret word was ${wordUpper}.`;
  } else if (ejectedId === null) {
    headline = `Nobody got voted out, so the ${plural ? 'imposters win' : 'imposter wins'}! The secret word was ${wordUpper}.`;
  } else if (imposters.includes(ejectedId)) {
    headline = `${ejectedName} was an imposter, but a sneaky one is still hiding. The imposters win! The secret word was ${wordUpper}.`;
  } else {
    headline = `Oops! ${ejectedName} was innocent, so the ${plural ? 'imposters got away' : 'imposter got away'}! The secret word was ${wordUpper}.`;
  }

  state.ejectedId = ejectedId;
  state.tally = tally;
  state.winnerSide = crewWin ? 'crew' : 'imposters';
  state.headline = headline;
  setPhase(state, 'result');
}

function finish(state) {
  const imposters = state.secret.imposters;
  const crewWin = state.winnerSide === 'crew';
  const rows = state.players.map((p) => {
    const imposter = imposters.includes(p.id);
    const win = crewWin ? !imposter : imposter;
    return {
      playerId: p.id,
      name: p.name,
      color: p.color,
      avatar: p.avatar,
      score: win ? 100 : 0,
      label: win ? (imposter ? 'Imposter win' : 'Crew win') : imposter ? 'Imposter' : 'Crew',
      _win: win,
    };
  });
  rows.sort((a, b) => Number(b._win) - Number(a._win));
  state.results = rows.map(({ _win, ...row }) => row);
  if (!state.headline) {
    state.headline = `${crewWin ? 'Crew wins! You found the imposter.' : 'The imposter wins this round!'} The secret word was ${state.secret.word.toUpperCase()}.`;
  }
  state.phase = 'over';
  state.timeLeft = 0;
}

export default {
  create(players, ctx) {
    const roster = players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color }));
    const entry = WORD_BANK[Math.floor(Math.random() * WORD_BANK.length)] || WORD_BANK[0];
    // One imposter per round so the crew always has a real chance to win with a single vote.
    const imposterCount = 1;
    const imposters = shuffle(roster.map((p) => p.id)).slice(0, Math.min(imposterCount, Math.max(1, roster.length - 1)));
    const ids = roster.map((p) => p.id);
    const state = {
      type: 'imposter',
      phase: 'reveal',
      round: 1,
      players: roster,
      offline: {},
      secret: { word: entry.word, category: entry.category, imposters },
      ready: {},
      clues: Object.fromEntries(ids.map((id) => [id, null])),
      clueOrder: shuffle(ids),
      votes: {},
      timeLimit: PHASE_SECONDS.reveal,
      timeLeft: PHASE_SECONDS.reveal,
      ejectedId: null,
      tally: null,
      winnerSide: null,
      headline: '',
      results: null,
      _bucket: -1,
    };
    if (ctx?.system) ctx.system('Imposter is on! Check your secret card, then get ready.');
    return state;
  },

  onAction(state, playerId, action) {
    if (!state || !action || typeof action !== 'object') return;
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return;
    const type = action.type;

    if (type === 'ready') {
      if (state.phase !== 'reveal') return;
      if (state.ready[playerId]) return;
      state.ready[playerId] = true;
      if (allReady(state)) startClue(state);
      return;
    }

    if (type === 'clue') {
      if (state.phase !== 'clue') return;
      if (state.clues[playerId]) return;
      const text = cleanClue(action.text);
      if (!text) return;

      const nText = norm(text);
      const nWord = norm(state.secret.word);
      const nCat = norm(state.secret.category);
      const imposter = state.secret.imposters.includes(playerId);

      if (nText === nCat) {
        // Do not hint at the word — just ask for a different clue.
        return;
      }
      if (nText === nWord) return;
      if (!imposter && nWord.length > 0) {
        // Crew must not spell out the secret word inside their clue.
        const padded = ` ${nText} `;
        if (padded.includes(` ${nWord} `)) return;
      }

      state.clues[playerId] = { text, at: Date.now() };
      if (allClued(state)) startVote(state);
      return;
    }

    if (type === 'vote') {
      if (state.phase !== 'vote') return;
      if (state.votes[playerId]) return;
      const targetId = typeof action.targetId === 'string' ? action.targetId : null;
      if (!targetId || targetId === playerId) return;
      if (!state.players.some((p) => p.id === targetId)) return;
      state.votes[playerId] = targetId;
      if (allVoted(state)) resolveVote(state);
    }
  },

  onTick(state, dt) {
    if (!state || state.phase === 'over') return false;
    const prevPhase = state.phase;
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    state.timeLeft = Math.max(0, state.timeLeft - step);

    if (state.timeLeft <= 0) {
      if (state.phase === 'reveal') startClue(state);
      else if (state.phase === 'clue') startVote(state);
      else if (state.phase === 'vote') resolveVote(state);
      else if (state.phase === 'result') finish(state);
    }

    if (state.phase === 'over') {
      state._bucket = 0;
      return true;
    }

    const bucket = Math.ceil(state.timeLeft * 10);
    const changed = state.phase !== prevPhase || bucket !== state._bucket;
    state._bucket = bucket;
    return changed;
  },

  onLeave(state, playerId) {
    if (!state || state.phase === 'over') return;
    if (!state.players.some((p) => p.id === playerId)) return;
    state.offline[playerId] = true;

    // Never let an offline player stall a step.
    if (state.phase === 'reveal') {
      if (allReady(state)) startClue(state);
    } else if (state.phase === 'clue') {
      if (allClued(state)) startVote(state);
    } else if (state.phase === 'vote') {
      if (allVoted(state)) resolveVote(state);
    }
  },

  onRejoin(state, playerId) {
    if (!state) return;
    if (state.offline) delete state.offline[playerId];
  },

  view(state, playerId) {
    if (!state) return null;
    const isHost = playerId == null;
    const imposters = state.secret.imposters || [];
    const isImposter = !isHost && imposters.includes(playerId);
    const phase = state.phase;
    const revealAll = phase === 'result' || phase === 'over';

    const players = state.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color }));
    const offline = { ...state.offline };
    const ready = {};
    for (const p of state.players) ready[p.id] = Boolean(state.ready[p.id]);

    // The host screen is a spectator: it never gets a role, a word or a vote.
    const you = isHost
      ? {
          role: 'host',
          isHost: true,
          isImposter: false,
          isReady: false,
          isOnline: true,
          category: state.secret.category,
          clue: null,
          votedFor: null,
        }
      : {
          role: isImposter ? 'imposter' : 'crew',
          isImposter,
          isReady: Boolean(state.ready[playerId]),
          isOnline: !offline[playerId],
          category: state.secret.category,
          clue: state.clues[playerId] ? state.clues[playerId].text : null,
          votedFor: state.votes[playerId] || null,
        };

    // Crew always know their word. Imposters (and the host screen) learn it only at the verdict.
    if (!isHost && (!isImposter || revealAll)) you.word = state.secret.word;

    const base = {
      type: 'imposter',
      phase,
      round: state.round,
      timeLeft: state.timeLeft,
      timeLimit: state.timeLimit,
      players,
      offline,
      ready,
      clueOrder: [...state.clueOrder],
      viewerId: playerId,
      you,
    };

    if (phase === 'reveal') {
      // Nothing else: no clues, no votes, no word at top level.
      return base;
    }

    if (phase === 'clue') {
      // Clues are still secret while people write them. The host screen only
      // sees who is done (submitted) — never the text — so nobody can peek.
      const clues = {};
      for (const p of state.players) {
        const own = state.clues[p.id];
        clues[p.id] = {
          submitted: Boolean(own),
          text: !isHost && p.id === playerId && own ? own.text : null,
        };
      }
      base.clues = clues;
      return base;
    }

    if (phase === 'vote') {
      const clues = {};
      for (const p of state.players) {
        const own = state.clues[p.id];
        clues[p.id] = own ? own.text : null;
      }
      base.clues = clues;
      base.voteCount = Object.keys(state.votes).length;
      // votes / tally / imposters / word stay hidden until the verdict
      return base;
    }

    // result or over — everything is public
    const clues = {};
    for (const p of state.players) {
      const own = state.clues[p.id];
      clues[p.id] = own ? own.text : null;
    }
    base.word = state.secret.word;
    base.category = state.secret.category;
    base.imposters = [...imposters];
    base.clues = clues;
    base.votes = { ...state.votes };
    base.tally = state.tally ? { ...state.tally } : {};
    base.ejectedId = state.ejectedId ?? null;
    base.winnerSide = state.winnerSide || (isImposter ? 'imposters' : 'crew');
    if (state.headline) base.headline = state.headline;
    if (phase === 'over' && Array.isArray(state.results)) {
      base.results = state.results.map((r) => ({ ...r }));
    }
    return base;
  },
};
