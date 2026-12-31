// Doodle Dash — draw & guess party game (2–10 players).
// Server-authoritative rounds: intro (3.5s) → drawing (70s) → intermission (7s).
// The secret word is stripped from guessers' views (and the host screen) until it is revealed.

const INTRO_TIME = 3.5;
const DRAW_TIME = 70;
const INTERMISSION_TIME = 7;
const DRAWER_GRACE = 4;
const WORD_BANK = [
  // Space
  { word: 'rocket', category: 'Space' },
  { word: 'alien', category: 'Space' },
  { word: 'planet', category: 'Space' },
  { word: 'astronaut', category: 'Space' },
  { word: 'satellite', category: 'Space' },
  { word: 'ufo', category: 'Space' },
  // Food
  { word: 'pizza', category: 'Food' },
  { word: 'burger', category: 'Food' },
  { word: 'ice cream', category: 'Food' },
  { word: 'taco', category: 'Food' },
  { word: 'donut', category: 'Food' },
  { word: 'popcorn', category: 'Food' },
  { word: 'birthday cake', category: 'Food' },
  { word: 'cupcake', category: 'Food' },
  { word: 'hot dog', category: 'Food' },
  { word: 'banana', category: 'Food' },
  // Animals
  { word: 'cat', category: 'Animals' },
  { word: 'dog', category: 'Animals' },
  { word: 'penguin', category: 'Animals' },
  { word: 'octopus', category: 'Animals' },
  { word: 'elephant', category: 'Animals' },
  { word: 'shark', category: 'Animals' },
  { word: 'snail', category: 'Animals' },
  { word: 'owl', category: 'Animals' },
  // Fantasy & characters
  { word: 'dragon', category: 'Fantasy' },
  { word: 'ghost', category: 'Fantasy' },
  { word: 'unicorn', category: 'Fantasy' },
  { word: 'mermaid', category: 'Fantasy' },
  { word: 'wizard', category: 'Characters' },
  { word: 'vampire', category: 'Characters' },
  { word: 'superhero', category: 'Characters' },
  { word: 'pirate', category: 'Characters' },
  { word: 'witch', category: 'Characters' },
  // Tech
  { word: 'robot', category: 'Tech' },
  { word: 'laptop', category: 'Tech' },
  { word: 'headphones', category: 'Tech' },
  { word: 'phone', category: 'Tech' },
  { word: 'game controller', category: 'Tech' },
  // Nature
  { word: 'volcano', category: 'Nature' },
  { word: 'rainbow', category: 'Nature' },
  { word: 'cactus', category: 'Nature' },
  { word: 'snowman', category: 'Nature' },
  { word: 'campfire', category: 'Nature' },
  { word: 'tree', category: 'Nature' },
  { word: 'sun', category: 'Nature' },
  { word: 'moon', category: 'Nature' },
  // Objects & music
  { word: 'umbrella', category: 'Objects' },
  { word: 'guitar', category: 'Music' },
  { word: 'drum', category: 'Music' },
  { word: 'crown', category: 'Objects' },
  { word: 'treasure', category: 'Objects' },
  { word: 'key', category: 'Objects' },
  { word: 'camera', category: 'Objects' },
  // Places
  { word: 'castle', category: 'Places' },
  { word: 'beach', category: 'Places' },
  { word: 'lighthouse', category: 'Places' },
  { word: 'pyramid', category: 'Places' },
  { word: 'roller coaster', category: 'Places' },
  // Transport
  { word: 'bicycle', category: 'Transport' },
  { word: 'airplane', category: 'Transport' },
  { word: 'sailboat', category: 'Transport' },
  { word: 'submarine', category: 'Transport' },
  { word: 'hot air balloon', category: 'Transport' },
  { word: 'train', category: 'Transport' },
  // Sports
  { word: 'basketball', category: 'Sports' },
  { word: 'skateboard', category: 'Sports' },
  { word: 'football', category: 'Sports' },
  { word: 'tennis racket', category: 'Sports' },
];

// '#FFFDF7' is the paper-coloured canvas background and doubles as the eraser.
const PALETTE = ['#2B1B5A', '#6C4CF1', '#FF5C9A', '#EF3E5B', '#FF7A3D', '#F5A623', '#7BC62D', '#11B5A4', '#3FA9FF', '#9B5DE5', '#FFFDF7'];
const MAX_STROKES = 500;
const MAX_TOTAL_POINTS = 3500;
const MAX_POINTS_PER_ACTION = 80;
const MAX_GUESSES = 60;

function maskFor(word) {
  return word
    .split('')
    .map((ch) => (ch === ' ' ? '  ' : '_'))
    .join(' ');
}

function normalizeGuess(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesWord(guess, word) {
  const a = normalizeGuess(guess).replace(/ /g, '');
  const b = normalizeGuess(word).replace(/ /g, '');
  return a.length > 0 && a === b;
}

function cleanGuessText(text, word) {
  // Never let a wrong guess display the real answer spelled differently.
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return raw;
}

function pickWord(state) {
  let available = [];
  for (let i = 0; i < WORD_BANK.length; i += 1) {
    if (!state.usedWords.includes(i)) available.push(i);
  }
  if (available.length === 0) {
    state.usedWords = [];
    available = WORD_BANK.map((_, i) => i);
  }
  const index = available[Math.floor(Math.random() * available.length)];
  state.usedWords.push(index);
  return WORD_BANK[index];
}

function totalPoints(state) {
  let n = 0;
  for (const s of state.strokes) n += s.points.length;
  return n;
}

function findPlayer(state, playerId) {
  return state.players.find((p) => p.id === playerId) || null;
}

function onlineGuessers(state) {
  return state.players.filter((p) => p.id !== state.drawerId && !state.offline[p.id]);
}

function allGuessersGuessed(state) {
  const list = onlineGuessers(state);
  return list.length > 0 && list.every((p) => p.guessed);
}

function startRound(state, roundIndex) {
  const safeIndex = Math.min(roundIndex, WORD_BANK.length - 1);
  state.roundIndex = safeIndex;
  state.drawerId = state.players[safeIndex % state.players.length].id;
  const entry = pickWord(state);
  state.word = entry.word;
  state.category = entry.category;
  state.mask = maskFor(entry.word);
  state.revealed = false;
  state.strokes = [];
  state.guesses = [];
  state.correctOrder = [];
  state.drawerLeft = false;
  state.graceLeft = 0;
  state.lastRound = null;
  state.phase = 'intro';
  state.phaseLimit = INTRO_TIME;
  state.timeLeft = INTRO_TIME;
  for (const p of state.players) {
    p.roundGain = 0;
    p.guessed = false;
  }
}

function enterDrawing(state) {
  state.phase = 'drawing';
  state.phaseLimit = DRAW_TIME;
  state.timeLeft = DRAW_TIME;
  state.drawerLeft = Boolean(state.offline[state.drawerId]);
  state.graceLeft = state.drawerLeft ? DRAWER_GRACE : 0;
}

function enterIntermission(state) {
  state.revealed = true;
  const gains = {};
  for (const p of state.players) gains[p.id] = p.roundGain;
  state.lastRound = { word: state.word, category: state.category, gains };
  state.phase = 'intermission';
  state.phaseLimit = INTERMISSION_TIME;
  state.timeLeft = INTERMISSION_TIME;
  state.drawerLeft = false;
  state.graceLeft = 0;
}

function buildResults(state) {
  const order = new Map(state.players.map((p, i) => [p.id, i]));
  const sorted = [...state.players].sort(
    (a, b) => b.score - a.score || order.get(a.id) - order.get(b.id)
  );
  return sorted.map((p) => ({
    playerId: p.id,
    name: p.name,
    color: p.color,
    avatar: p.avatar,
    score: p.score,
    label: `${p.score} pts`,
  }));
}

function finish(state) {
  state.phase = 'over';
  state.timeLeft = 0;
  state.revealed = true;
  const results = buildResults(state);
  state.results = results;
  const top = results[0];
  const tied = results.filter((r) => r.score === top.score);
  if (!top || top.score === 0) {
    state.headline = 'Doodle Dash ends in an artistic stalemate!';
  } else if (tied.length > 1) {
    const names = tied.map((r) => r.name);
    const list = names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    state.headline = `${list} share the Doodle Dash crown with ${top.score} points!`;
  } else {
    state.headline = `${top.name} wins Doodle Dash with ${top.score} points!`;
  }
}

function handleCorrectGuess(state, player, rawText) {
  const orderIndex = state.correctOrder.length;
  const gain = Math.max(40, 100 - 20 * orderIndex);
  player.score += gain;
  player.roundGain += gain;
  player.guessed = true;
  state.correctOrder.push(player.id);
  const drawer = findPlayer(state, state.drawerId);
  if (drawer) {
    drawer.score += 30;
    drawer.roundGain += 30;
  }
  state.revealed = true;
  state.guesses.push({
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    playerId: player.id,
    name: player.name,
    color: player.color,
    avatar: player.avatar,
    text: String(rawText ?? '').trim().slice(0, 40),
    correct: true,
    gain,
  });
  if (state.guesses.length > MAX_GUESSES) state.guesses.splice(0, state.guesses.length - MAX_GUESSES);
  if (allGuessersGuessed(state)) enterIntermission(state);
}

export default {
  create(players, ctx) {
    const safePlayers = (players || []).filter((p) => p && p.id);
    const state = {
      type: 'sketch',
      phase: 'intro',
      roundIndex: 0,
      totalRounds: Math.min(Math.max(safePlayers.length, 1), 6),
      drawerId: null,
      word: '',
      category: '',
      revealed: false,
      mask: '',
      timeLeft: INTRO_TIME,
      phaseLimit: INTRO_TIME,
      strokes: [],
      guesses: [],
      players: safePlayers.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        score: 0,
        roundGain: 0,
        guessed: false,
      })),
      correctOrder: [],
      usedWords: [],
      offline: {},
      drawerLeft: false,
      graceLeft: 0,
      lastRound: null,
      lastTenths: -1,
    };
    startRound(state, 0);
    if (ctx?.system) ctx.system('Doodle Dash is on — grab a brush, artists!');
    return state;
  },

  onAction(state, playerId, action, ctx) {
    if (!state || !action || typeof action !== 'object') return;
    if (state.phase === 'over') return;
    const player = findPlayer(state, playerId);
    if (!player) return;
    const type = action.type;

    if (type === 'draw') {
      if (state.phase !== 'drawing' || playerId !== state.drawerId) return;
      const strokeId = String(action.strokeId ?? '').slice(0, 40);
      if (!strokeId) return;
      const color = PALETTE.includes(action.color) ? action.color : null;
      if (!color) return;
      const width = Math.min(26, Math.max(2, Number(action.width) || 8));
      if (!Array.isArray(action.points)) return;
      let stroke = state.strokes.find((s) => s.id === strokeId);
      if (!stroke) {
        if (state.strokes.length >= MAX_STROKES || totalPoints(state) >= MAX_TOTAL_POINTS) return;
        stroke = { id: strokeId, color, width, points: [], complete: false };
        state.strokes.push(stroke);
      }
      if (stroke.complete) return;
      let budget = MAX_TOTAL_POINTS - totalPoints(state);
      const batch = action.points.slice(0, MAX_POINTS_PER_ACTION);
      for (const pt of batch) {
        if (budget <= 0) break;
        if (!Array.isArray(pt) || pt.length < 2) continue;
        const nx = Number(pt[0]);
        const ny = Number(pt[1]);
        if (!Number.isFinite(nx) || !Number.isFinite(ny)) continue;
        const x = Math.round(Math.min(1, Math.max(0, nx)) * 1000) / 1000;
        const y = Math.round(Math.min(1, Math.max(0, ny)) * 1000) / 1000;
        const last = stroke.points[stroke.points.length - 1];
        if (last && last[0] === x && last[1] === y) continue;
        stroke.points.push([x, y]);
        budget -= 1;
      }
      if (action.complete === true) stroke.complete = true;
      return;
    }

    if (type === 'clear') {
      if (state.phase !== 'drawing' || playerId !== state.drawerId) return;
      state.strokes = [];
      return;
    }

    if (type === 'skip') {
      if (state.phase !== 'drawing' || playerId !== state.drawerId) return;
      enterIntermission(state);
      return;
    }

    if (type === 'guess') {
      if (state.phase !== 'drawing') return;
      if (playerId === state.drawerId) return;
      if (state.offline[playerId]) return;
      if (player.guessed) return;
      const raw = String(action.text ?? '').replace(/\s+/g, ' ').trim();
      if (!raw) return;
      if (matchesWord(raw, state.word)) {
        handleCorrectGuess(state, player, raw);
        return;
      }
      const text = cleanGuessText(raw, state.word);
      if (!text) return;
      state.guesses.push({
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        playerId: player.id,
        name: player.name,
        color: player.color,
        avatar: player.avatar,
        text,
        correct: false,
        gain: 0,
      });
      if (state.guesses.length > MAX_GUESSES) state.guesses.splice(0, state.guesses.length - MAX_GUESSES);
      return;
    }
  },

  onTick(state, dt, ctx) {
    if (!state || state.phase === 'over') return false;
    const prevPhase = state.phase;
    const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    state.timeLeft = Math.max(0, state.timeLeft - step);

    if (state.phase === 'drawing' && state.drawerLeft) {
      state.graceLeft = Math.max(0, (state.graceLeft ?? DRAWER_GRACE) - step);
    }

    if (state.timeLeft <= 0) {
      if (state.phase === 'intro') {
        enterDrawing(state);
      } else if (state.phase === 'drawing') {
        enterIntermission(state);
      } else if (state.phase === 'intermission') {
        const next = state.roundIndex + 1;
        if (next >= state.totalRounds) finish(state);
        else startRound(state, next);
      }
    }

    if (state.phase === 'over') {
      state.lastTenths = 0;
      return true;
    }

    if (state.phase === 'drawing' && state.drawerLeft && state.graceLeft <= 0) {
      enterIntermission(state);
    }

    const tenths = Math.ceil(state.timeLeft * 10);
    const tickChanged = tenths !== state.lastTenths;
    state.lastTenths = tenths;
    return state.phase !== prevPhase || tickChanged;
  },

  onLeave(state, playerId, ctx) {
    if (!state || state.phase === 'over') return;
    if (!findPlayer(state, playerId)) return;
    state.offline[playerId] = true;

    if (playerId === state.drawerId && (state.phase === 'intro' || state.phase === 'drawing')) {
      state.drawerLeft = true;
      if (state.phase === 'drawing') state.graceLeft = DRAWER_GRACE;
    } else if (state.phase === 'drawing' && allGuessersGuessed(state)) {
      enterIntermission(state);
    }
  },

  onRejoin(state, playerId, ctx) {
    if (!state || state.phase === 'over') return;
    delete state.offline[playerId];
    if (playerId === state.drawerId) {
      state.drawerLeft = false;
      state.graceLeft = 0;
    } else if (state.phase === 'drawing' && allGuessersGuessed(state)) {
      enterIntermission(state);
    }
  },

  view(state, playerId, room) {
    const revealAll = state.revealed || state.phase === 'intermission' || state.phase === 'over';
    const canSeeWord = revealAll || playerId === state.drawerId;
    const out = {
      type: 'sketch',
      phase: state.phase,
      roundIndex: state.roundIndex,
      totalRounds: state.totalRounds,
      drawerId: state.drawerId,
      category: state.category,
      mask: state.mask,
      timeLeft: state.timeLeft,
      phaseLimit: state.phaseLimit,
      strokes: state.strokes,
      guesses: state.guesses,
      players: state.players,
      correctOrder: state.correctOrder,
      offline: state.offline,
      drawerLeft: state.drawerLeft,
      graceLeft: state.graceLeft,
      revealed: state.revealed,
      lastRound:
        state.phase === 'intermission' || state.phase === 'over'
          ? state.lastRound
            ? {
                word: state.lastRound.word,
                category: state.lastRound.category,
                gains: { ...state.lastRound.gains },
              }
            : null
          : null,
      youAreDrawer: playerId === state.drawerId,
      viewerId: playerId,
    };
    if (canSeeWord) out.word = state.word;
    return out;
  },
};
