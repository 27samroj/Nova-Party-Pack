// MICRO MADNESS — quickfire micro-game rush (2–8 players).
// Eight tiny mini games, a few seconds each. Phones are the controllers and the
// host screen runs the show. Each round runs intro → play → reveal.
// Nothing is secret except the answer of a picking round, which only appears in
// the view once the reveal starts (view(state, null) is the public host view).

const KINDS = ['mash', 'wait', 'pick', 'count', 'trap', 'odd', 'arrows', 'mash'];
const INTRO_TIME = 1.1;
const REVEAL_TIME = 1.9;

const MASH_DURATION_A = 3.5;
const MASH_DURATION_B = 4.0;
const WAIT_DURATION = 4.4;
const PICK_DURATION = 3.5;
const COUNT_DURATION = 3.5;
const TRAP_DURATION = 3.2;
const ODD_DURATION = 3.5;
const ARROW_DURATION = 3.2;

const PICK_SHAPES = ['★', '●', '▲', '■'];
const PICK_SHAPE_NAMES = ['STAR', 'CIRCLE', 'TRIANGLE', 'SQUARE'];
const PICK_COLORS = ['#3FA9FF', '#FF5C9A', '#FFC83D', '#7BC62D'];
const PICK_COLOR_NAMES = ['BLUE', 'PINK', 'YELLOW', 'GREEN'];
const ARROWS = [
  { arrow: '↑', name: 'UP' },
  { arrow: '↓', name: 'DOWN' },
  { arrow: '←', name: 'LEFT' },
  { arrow: '→', name: 'RIGHT' },
];
const ODD_PAIRS = [
  { same: '🍕', diff: '🍔' },
  { same: '🐶', diff: '🐱' },
  { same: '🍎', diff: '🍌' },
  { same: '⭐', diff: '🌙' },
  { same: '🚗', diff: '🚀' },
  { same: '🌸', diff: '🌵' },
  { same: '🐸', diff: '🐢' },
  { same: '🎈', diff: '🎁' },
  { same: '🍩', diff: '🍪' },
  { same: '🐟', diff: '🐙' },
  { same: '☀️', diff: '☁️' },
  { same: '🍓', diff: '🍒' },
];
const ACCENTS = ['#FFC83D', '#11B5A4', '#3FA9FF', '#FF5C9A', '#EF3E5B', '#6C4CF1', '#FF7A3D', '#9B5DE5'];
const MAX_TAPS = 400;

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function randInt(n) {
  return Math.floor(Math.random() * n);
}

function nameList(names) {
  if (names.length <= 1) return names[0] || '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Build the descriptor for mini game `index`. The answer stays in `answerIndex`. */
function buildRound(index) {
  const kind = KINDS[index];
  const round = { index, kind, accent: ACCENTS[index % ACCENTS.length] };

  if (kind === 'mash') {
    round.prompt = index === 0 ? 'TAP AS FAST AS YOU CAN!' : 'LAST ONE — TAP TAP TAP!';
    round.duration = index === 0 ? MASH_DURATION_A : MASH_DURATION_B;
    return round;
  }

  if (kind === 'wait') {
    return {
      ...round,
      prompt: 'TAP WHEN IT TURNS GREEN!',
      duration: WAIT_DURATION,
      greenDelay: 1.0 + Math.random() * 1.4,
    };
  }

  if (kind === 'pick') {
    const shapeIdx = randInt(PICK_SHAPES.length);
    const colorIdx = randInt(PICK_COLORS.length);
    const target = { shape: PICK_SHAPES[shapeIdx], color: PICK_COLORS[colorIdx] };
    const others = [];
    for (let s = 0; s < PICK_SHAPES.length; s += 1) {
      for (let c = 0; c < PICK_COLORS.length; c += 1) {
        if (s === shapeIdx && c === colorIdx) continue;
        others.push({ shape: PICK_SHAPES[s], color: PICK_COLORS[c] });
      }
    }
    const options = shuffle([target, ...shuffle(others).slice(0, 3)]);
    return {
      ...round,
      prompt: `TAP THE ${PICK_COLOR_NAMES[colorIdx]} ${PICK_SHAPE_NAMES[shapeIdx]}!`,
      duration: PICK_DURATION,
      options,
      answerIndex: options.indexOf(target),
    };
  }

  if (kind === 'count') {
    const targetCount = 3 + randInt(5); // 3..7
    return {
      ...round,
      prompt: `TAP EXACTLY ${targetCount} TIMES!`,
      duration: COUNT_DURATION,
      targetCount,
    };
  }

  if (kind === 'trap') {
    return { ...round, prompt: "DON'T TAP!", duration: TRAP_DURATION };
  }

  if (kind === 'odd') {
    const pair = ODD_PAIRS[randInt(ODD_PAIRS.length)];
    const diffIdx = randInt(4);
    const options = Array.from({ length: 4 }, (_, i) => ({ emoji: i === diffIdx ? pair.diff : pair.same }));
    return {
      ...round,
      prompt: 'TAP THE ONE THAT IS DIFFERENT!',
      duration: ODD_DURATION,
      options,
      answerIndex: diffIdx,
    };
  }

  // arrows
  const targetIdx = randInt(ARROWS.length);
  const target = ARROWS[targetIdx];
  const options = shuffle(ARROWS.map((a) => ({ arrow: a.arrow })));
  return {
    ...round,
    prompt: `TAP THE ARROW POINTING ${target.name}!`,
    duration: ARROW_DURATION,
    options,
    answerIndex: options.findIndex((o) => o.arrow === target.arrow),
  };
}

function startRound(state, index) {
  state.roundIndex = index;
  state.round = buildRound(index);
  state.stage = 'intro';
  state.stageTotal = INTRO_TIME;
  state.stageLeft = INTRO_TIME;
  state.stageElapsed = 0;
  state.timeLeft = INTRO_TIME;
  state.go = false;
  state.greenAt = 0;
  state.roundGains = {};
  for (const p of state.players) {
    p.taps = 0;
    p.choice = null;
    p.tapClock = null;
    p.lastGain = 0;
    p.roundGain = 0;
  }
}

function beginPlay(state) {
  const round = state.round;
  state.stage = 'play';
  state.stageTotal = round.duration;
  state.stageLeft = round.duration;
  state.stageElapsed = 0;
  state.timeLeft = round.duration;
  if (round.kind === 'wait') {
    state.go = false;
    state.greenAt = state.clock + round.greenDelay;
  } else {
    state.go = true;
    state.greenAt = state.clock;
  }
}

/** Score the finished mini game and move to the reveal stage. */
function scoreRound(state) {
  const round = state.round;
  const gains = {};
  for (const p of state.players) {
    let gain = 0;
    if (round.kind === 'mash') {
      gain = Math.min(100, p.taps * 4);
    } else if (round.kind === 'wait') {
      if (p.tapClock !== null && p.tapClock >= state.greenAt) {
        const reaction = Math.max(0, p.tapClock - state.greenAt);
        if (reaction <= 0.25) gain = 100;
        else gain = Math.max(10, 100 - Math.ceil((reaction - 0.25) / 0.25) * 35);
        gain = Math.round(gain);
      }
    } else if (round.kind === 'pick' || round.kind === 'odd' || round.kind === 'arrows') {
      gain = p.choice !== null && p.choice === round.answerIndex ? 100 : 0;
    } else if (round.kind === 'count') {
      gain = p.taps === round.targetCount ? 100 : 0;
    } else if (round.kind === 'trap') {
      gain = p.taps === 0 ? 100 : 0;
    }
    p.lastGain = gain;
    p.roundGain = gain;
    p.score += gain;
    gains[p.id] = gain;
  }
  state.roundGains = gains;
  state.revealSeq += 1;
  state.stage = 'reveal';
  state.stageTotal = REVEAL_TIME;
  state.stageLeft = REVEAL_TIME;
  state.stageElapsed = 0;
  state.timeLeft = REVEAL_TIME;
  state.go = false;
}

function finish(state) {
  if (state.phase === 'over') return;
  state.phase = 'over';
  state.stageLeft = 0;
  state.timeLeft = 0;
  state.go = false;
  const sorted = [...state.players].sort((a, b) => b.score - a.score || a.seed - b.seed);
  state.results = sorted.map((p) => ({
    playerId: p.id,
    name: p.name,
    color: p.color,
    avatar: p.avatar,
    score: p.score,
    label: `${p.score} pts`,
  }));
  const top = sorted[0];
  if (!top || top.score <= 0) {
    state.headline = 'Micro Madness ends 0–0. Nobody scored a single point!';
    return;
  }
  const tied = sorted.filter((p) => p.score === top.score);
  if (tied.length > 1) {
    state.headline = `${nameList(tied.slice(0, 4).map((p) => p.name))} tie at the top with ${top.score} points!`;
  } else {
    state.headline = `${top.name} rules Micro Madness with ${top.score} points!`;
  }
}

export default {
  create(players) {
    const roster = (players || []).filter((p) => p && p.id);
    const state = {
      type: 'micro',
      phase: 'playing',
      roundIndex: 0,
      totalRounds: KINDS.length,
      stage: 'intro',
      stageLeft: INTRO_TIME,
      stageTotal: INTRO_TIME,
      stageElapsed: 0,
      timeLeft: INTRO_TIME,
      clock: 0,
      go: false,
      greenAt: 0,
      revealSeq: 0,
      round: null,
      roundGains: {},
      players: roster.map((p, i) => ({
        id: p.id,
        name: p.name || 'Player',
        avatar: p.avatar || '👾',
        color: p.color || '#9B5DE5',
        score: 0,
        taps: 0,
        choice: null,
        tapClock: null,
        lastGain: 0,
        roundGain: 0,
        seed: i,
      })),
      offline: {},
      results: null,
      headline: null,
    };
    startRound(state, 0);
    return state;
  },

  onAction(state, playerId, action) {
    if (!state || state.phase !== 'playing' || !action || action.type !== 'tap') return;
    if (state.stage !== 'play') return;
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return;
    const round = state.round;
    const kind = round.kind;

    // Tap-spam mini games count every tap.
    if (kind === 'mash' || kind === 'count' || kind === 'trap') {
      if (player.taps < MAX_TAPS) player.taps += 1;
      if (player.tapClock === null) player.tapClock = state.clock;
      return;
    }

    // The rest only care about the very first tap.
    if (player.tapClock !== null) return;

    if (kind === 'wait') {
      player.taps = 1;
      player.tapClock = state.clock;
      return;
    }

    if (kind === 'pick' || kind === 'odd' || kind === 'arrows') {
      const choice = action.choice;
      const count = Array.isArray(round.options) ? round.options.length : 4;
      if (!Number.isInteger(choice) || choice < 0 || choice >= count) return;
      player.choice = choice;
      player.tapClock = state.clock;
    }
  },

  onTick(state, dt) {
    if (!state || state.phase !== 'playing') return false;
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    let remaining = step;
    let guard = 0;
    while (remaining > 1e-9 && state.phase === 'playing' && guard < 64) {
      guard += 1;
      const slice = Math.min(remaining, state.stageLeft);
      state.clock += slice;
      state.stageElapsed += slice;
      state.stageLeft -= slice;
      remaining -= slice;

      if (state.stage === 'play' && state.round.kind === 'wait' && !state.go && state.clock >= state.greenAt) {
        state.go = true;
      }

      if (state.stageLeft <= 1e-6) {
        state.stageLeft = 0;
        if (state.stage === 'intro') {
          beginPlay(state);
        } else if (state.stage === 'play') {
          scoreRound(state);
        } else if (state.stage === 'reveal') {
          if (state.roundIndex + 1 >= state.totalRounds) finish(state);
          else startRound(state, state.roundIndex + 1);
        }
      }
    }
    if (state.phase === 'over') return true;
    state.timeLeft = state.stageLeft;
    return true;
  },

  onLeave(state, playerId) {
    if (state) state.offline[playerId] = true;
  },

  onRejoin(state, playerId) {
    if (state) delete state.offline[playerId];
  },

  view(state, playerId) {
    if (!state) return null;
    const round = state.round || {};
    const revealed = state.stage === 'reveal' || state.phase === 'over';
    const viewerId = playerId ?? null;

    const out = {
      type: 'micro',
      phase: state.phase,
      roundIndex: state.roundIndex,
      totalRounds: state.totalRounds,
      stage: state.stage,
      stageLeft: state.stageLeft,
      stageTotal: state.stageTotal,
      timeLeft: state.stageLeft,
      kind: round.kind || null,
      prompt: round.prompt || '',
      accent: round.accent || null,
      duration: round.duration || 0,
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        score: p.score,
        lastGain: p.lastGain,
      })),
      offline: { ...(state.offline || {}) },
      viewerId,
    };

    if (Array.isArray(round.options)) out.options = round.options.map((o) => ({ ...o }));
    if (round.kind === 'wait') out.go = Boolean(state.go);
    if (round.kind === 'count') out.targetCount = round.targetCount;
    if (round.kind === 'mash') out.maxGain = 100;

    if (revealed) {
      out.answerIndex = typeof round.answerIndex === 'number' ? round.answerIndex : null;
      out.gains = { ...(state.roundGains || {}) };
    }

    if (viewerId) {
      const own = state.players.find((p) => p.id === viewerId) || null;
      out.myTaps = own ? own.taps : 0;
      out.myChoice = own ? own.choice : null;
      out.lastGain = own ? own.lastGain : 0;
      out.score = own ? own.score : 0;
    }

    if (state.phase === 'over') {
      out.results = Array.isArray(state.results) ? state.results.map((r) => ({ ...r })) : [];
      out.headline = state.headline || '';
    }
    return out;
  },
};
