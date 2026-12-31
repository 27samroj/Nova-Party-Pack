// End-to-end verifier for NOVA PARTY.
// Runs all 11 games over real sockets in parallel: one host screen (laptop/TV) per room
// plus auto-playing phone bots. Also checks party rules (host never plays, mid-game
// joins blocked, host rejoin, rematch, back-to-lobby, end-party) and that the host view
// never leaks private data.
//
// Usage: node scripts/verify-all.mjs [http://localhost:3000]

import { io } from 'socket.io-client';

const SERVER = process.argv[2] || 'http://localhost:3000';
const NAMES = ['Ace', 'Blu', 'Cyd', 'Dex', 'Eve', 'Fin'];
const AVATARS = ['🦊', '🐸', '🐙', '🦄', '🤖', '🐼'];
const COLORS = ['#FF5C9A', '#11B5A4', '#F5A623', '#6C4CF1', '#3FA9FF', '#FF7A3D'];
const CLUES = [
  'Honestly kind of wild', 'Big cozy vibes', 'I would try it once', 'Weirdly familiar somehow',
  'Pretty iconic I think', 'Not my first choice', 'Very shiny indeed', 'My aunt would love it',
];
const DRAW_COLORS = ['#2B1B5A', '#6C4CF1', '#FF5C9A', '#EF3E5B', '#FF7A3D', '#F5A623', '#7BC62D', '#11B5A4', '#3FA9FF', '#9B5DE5'];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const now = () => Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let botSeed = 0;
const allBots = [];
const allHosts = [];

function makeBot(socket, name, playerId) {
  const bot = { index: botSeed++, name, playerId, socket, latest: null, mem: {}, errors: [], notices: [], closed: null, sawViewerId: new Set() };
  socket.on('room:sync', (payload) => {
    bot.latest = payload;
    const gs = payload.gameState;
    if (gs && payload.phase === 'playing' && payload.gameId) bot.sawViewerId.add(`${payload.gameId}:${gs.viewerId}`);
  });
  socket.on('notice', (n) => bot.notices.push(n));
  socket.on('party:closed', (p) => { bot.closed = p; });
  allBots.push(bot);
  const timer = setInterval(() => {
    try { autoPlay(bot); } catch (err) { bot.errors.push(String(err)); }
  }, 80);
  bot.timer = timer;
  return bot;
}

function joinBot(code, name, avatar, color) {
  return new Promise((resolve, reject) => {
    const socket = io(SERVER, { transports: ['websocket'], forceNew: true, reconnection: false });
    const fail = setTimeout(() => reject(new Error(`${name} join timeout`)), 7000);
    socket.on('connect', () => {
      socket.emit('party:join', { code, name, avatar, color }, (res) => {
        clearTimeout(fail);
        if (!res?.ok) return reject(new Error(`${name} join failed: ${res?.error || '?'}`));
        const bot = makeBot(socket, res.name, res.playerId);
        socket.emit('party:sync');
        resolve(bot);
      });
    });
    socket.on('connect_error', (err) => { /* wait for timeout */ void err; });
  });
}

function checkHostPayload(host, p) {
  if (!p.isHostView) { host.leaks.push('host got a non-host view'); return; }
  if (p.players.some((pl) => pl.id === p.hostId)) host.leaks.push('host is listed in room.players');
  if (p.phase !== 'playing' || !p.gameState) return;
  const s = p.gameState;
  const g = p.gameId;
  if (s.viewerId !== null && s.viewerId !== undefined) host.leaks.push(`${g}: host viewerId is ${s.viewerId}`);
  if (g === 'poker') {
    if (s.phase === 'playing' && (s.players || []).some((pl) => Array.isArray(pl.holeCards) && pl.holeCards.length)) host.leaks.push('poker: host sees hole cards');
    if (s.you && s.you.isTurn) host.leaks.push('poker: host thinks it is their turn');
  }
  if (g === 'uno') {
    if (s.you && Array.isArray(s.you.hand) && s.you.hand.length) host.leaks.push('uno: host hand not empty');
    if ((s.players || []).some((pl) => Array.isArray(pl.hand) || Array.isArray(pl.cards))) host.leaks.push('uno: player hands leaked');
  }
  if (g === 'sketch') {
    if (!s.revealed && s.phase !== 'intermission' && s.phase !== 'over' && s.word) host.leaks.push('sketch: word leaked before reveal');
  }
  if (g === 'imposter') {
    if (!s.you || s.you.role !== 'host') host.leaks.push(`imposter: host you.role is ${s.you && s.you.role}`);
    if ((s.phase === 'reveal' || s.phase === 'clue' || s.phase === 'vote') && s.word) host.leaks.push(`imposter: word leaked in ${s.phase}`);
    if (s.you && s.you.word && s.phase !== 'result' && s.phase !== 'over') host.leaks.push('imposter: host you.word leaked');
    if (s.phase === 'clue' && s.clues && Object.values(s.clues).some((c) => c && c.text)) host.leaks.push('imposter: clue text leaked in clue phase');
  }
  if (g === 'trivia') {
    if (s.phase === 'question' && Array.isArray(s.key)) host.leaks.push('trivia: answer key leaked');
  }
  if (g === 'micro') {
    if (s.stage !== 'reveal' && s.answerIndex !== undefined && s.answerIndex !== null) host.leaks.push('micro: answerIndex leaked before reveal');
    if ('myTaps' in s || 'myChoice' in s) host.leaks.push('micro: player-only fields in host view');
  }
}

function createHost() {
  return new Promise((resolve, reject) => {
    const socket = io(SERVER, { transports: ['websocket'], forceNew: true, reconnection: false });
    const host = { socket, code: null, hostId: null, latest: null, notices: [], closed: null, leaks: [], syncCount: 0 };
    const fail = setTimeout(() => reject(new Error('host create timeout')), 7000);
    socket.on('connect', () => {
      socket.emit('party:host', {}, (res) => {
        clearTimeout(fail);
        if (!res?.ok) return reject(new Error(`host create failed: ${res?.error || '?'}`));
        host.code = res.code;
        host.hostId = res.hostId;
        resolve(host);
      });
    });
    socket.on('room:sync', (p) => {
      host.latest = p;
      host.syncCount += 1;
      checkHostPayload(host, p);
    });
    socket.on('notice', (n) => host.notices.push(n));
    socket.on('party:closed', (p) => { host.closed = p; });
    allHosts.push(host);
  });
}

function hostEmit(host, event, payload = {}) {
  return new Promise((resolve) => {
    if (typeof payload === 'function') { payload(); return resolve(); }
    host.socket.emit(event, payload);
    resolve();
  });
}

// ---------------------------------------------------------------------------
// Bot brains
// ---------------------------------------------------------------------------

function solveMicro(kind, s) {
  const opts = s.options || [];
  const prompt = String(s.prompt || '').toUpperCase();
  if (kind === 'odd') {
    const counts = new Map();
    for (const o of opts) counts.set(o.emoji, (counts.get(o.emoji) || 0) + 1);
    const idx = opts.findIndex((o) => counts.get(o.emoji) === 1);
    return idx >= 0 ? idx : 0;
  }
  if (kind === 'arrows') {
    const map = { UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→' };
    const want = Object.keys(map).find((k) => prompt.includes(k));
    const idx = want ? opts.findIndex((o) => o.arrow === map[want]) : -1;
    return idx >= 0 ? idx : Math.floor(Math.random() * Math.max(1, opts.length));
  }
  if (kind === 'pick') {
    const colors = { BLUE: '#3FA9FF', PINK: '#FF5C9A', YELLOW: '#FFC83D', GREEN: '#7BC62D' };
    const shapes = { STAR: '★', CIRCLE: '●', TRIANGLE: '▲', SQUARE: '■' };
    const wantColor = Object.keys(colors).find((c) => prompt.includes(c));
    const wantShape = Object.keys(shapes).find((c) => prompt.includes(c));
    const idx = opts.findIndex((o) => (!wantColor || o.color === colors[wantColor]) && (!wantShape || o.shape === shapes[wantShape]));
    return idx >= 0 ? idx : Math.floor(Math.random() * Math.max(1, opts.length));
  }
  return 0;
}

function autoPlay(bot) {
  const p = bot.latest;
  if (!p || p.phase !== 'playing' || !p.gameState) return;
  const s = p.gameState;
  const id = bot.playerId;
  const m = bot.mem;
  const t = now();
  const emit = (action) => bot.socket.emit('game:action', action);

  switch (p.gameId) {
    case 'racing': {
      if (s.phase !== 'countdown' && s.phase !== 'racing') return;
      if (t - (m.raceAt || 0) < 90) return;
      m.raceAt = t;
      if (t - (m.steerAt || 0) > 700) {
        m.steerAt = t;
        m.steer = (Math.random() - 0.5) * 0.9;
      }
      const mine = (s.cars || []).find((c) => c.id === id);
      emit({ type: 'input', throttle: 1, steer: m.steer || 0, boost: Boolean(mine && mine.boost > 0.55) });
      return;
    }
    case 'arena': {
      if (s.phase !== 'playing') return;
      if (t - (m.arenaAt || 0) < 70) return;
      m.arenaAt = t;
      const mine = (s.combatants || []).find((c) => c.id === id);
      if (!mine || !mine.alive) return;
      const seed = (bot.index || 0) + 1;
      const tt = t / 1000;
      const tx = Math.cos(tt * 0.5 + seed * 2.1) * 12;
      const tz = Math.sin(tt * 0.6 + seed * 1.3) * 12;
      const dx = tx - mine.x;
      const dz = tz - mine.z;
      const dist = Math.hypot(dx, dz) || 1;
      const step = Math.min(0.55, dist);
      emit({
        type: 'move',
        x: clamp(mine.x + (dx / dist) * step, -26, 26),
        y: 0,
        z: clamp(mine.z + (dz / dist) * step, -26, 26),
        yaw: Math.atan2(-dx, -dz),
        pitch: 0,
      });
      if (t - (m.shootAt || 0) > 600) {
        m.shootAt = t;
        emit({ type: 'shoot' });
      }
      return;
    }
    case 'snap': {
      const mine = (s.players || []).find((x) => x.id === id);
      if (!mine) return;
      if (s.phase === 'playing' && s.matchActive && (mine.lockout || 0) <= 0 && m.snapFlip !== s.flipSeq) {
        m.snapFlip = s.flipSeq;
        if (Math.random() < 0.8) m.snapAt = t + 160 + Math.random() * 300;
      }
      if (m.snapAt && t >= m.snapAt) {
        m.snapAt = 0;
        if (s.matchActive && (mine.lockout || 0) <= 0) emit({ type: 'snap' });
      }
      return;
    }
    case 'poker': {
      const you = s.you || {};
      if (s.phase !== 'playing' || !you.isTurn) return;
      const lastSeq = s.log?.[s.log.length - 1]?.seq ?? 0;
      const key = `${p.round}:${s.handNumber}:${s.street}:${lastSeq}`;
      if (m.pokerKey !== key) {
        m.pokerKey = key;
        m.pokerAt = t + 200 + Math.random() * 220;
      }
      if (t < (m.pokerAt || 0)) return;
      m.pokerAt = 0;
      const roll = Math.random();
      let action;
      if (you.canCheck) {
        action = you.canRaise && roll < 0.35 ? { type: 'act', move: 'raise', raiseTo: you.minRaiseTo } : { type: 'act', move: 'check' };
      } else if (you.canCall) {
        if (you.canRaise && roll < 0.2) action = { type: 'act', move: 'raise', raiseTo: you.minRaiseTo };
        else if (you.canAllIn && roll < 0.35) action = { type: 'act', move: 'allin' };
        else action = { type: 'act', move: 'call' };
      } else {
        action = { type: 'act', move: 'fold' };
      }
      emit(action);
      return;
    }
    case 'uno': {
      const you = s.you || {};
      if (s.phase !== 'playing' || !you.isTurn) return;
      const key = `${p.round}:${s.seq}:${you.hasDrawn ? 'drawn' : 'turn'}`;
      if (m.unoKey !== key) {
        m.unoKey = key;
        m.unoAt = t + 200 + Math.random() * 260;
      }
      if (t < (m.unoAt || 0)) return;
      m.unoAt = 0;
      const hand = you.hand || [];
      const counts = { red: 0, yellow: 0, green: 0, blue: 0 };
      for (const c of hand) if (counts[c.color] !== undefined) counts[c.color] += 1;
      const pickColor = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
      const playCard = (card) => {
        const a = { type: 'play', cardId: card.id, callUno: hand.length === 2 };
        if (card.color === 'wild') a.color = pickColor;
        return a;
      };
      let action = null;
      if (you.hasDrawn && you.drawnCardId) {
        const drawn = hand.find((c) => c.id === you.drawnCardId);
        action = drawn ? playCard(drawn) : { type: 'pass' };
      } else if (you.canPlay) {
        const playable = hand.filter((c) => (you.playableIds || []).includes(c.id));
        const coloured = playable.filter((c) => c.color !== 'wild');
        const pool = coloured.length ? coloured : playable;
        const card = pool[Math.floor(Math.random() * pool.length)];
        if (card) action = playCard(card);
      } else if (you.canDraw) {
        action = { type: 'draw' };
      }
      if (action) {
        m.unoKey = `${key}:sent`;
        emit(action);
      }
      return;
    }
    case 'imposter': {
      const you = s.you || {};
      if (s.phase === 'reveal' && !you.isReady) {
        if (m.impReadyKey !== p.round) { m.impReadyKey = p.round; m.impReadyAt = t + 350 + Math.random() * 450; m.impReadySent = false; }
        if (!m.impReadySent && t >= m.impReadyAt) { m.impReadySent = true; emit({ type: 'ready' }); }
      }
      if (s.phase === 'clue' && !you.clue) {
        if (m.impClueKey !== p.round) { m.impClueKey = p.round; m.impClueAt = t + 500 + Math.random() * 600; m.impClueSent = false; }
        if (!m.impClueSent && t >= m.impClueAt) {
          m.impClueSent = true;
          const word = (you.word || '').toLowerCase();
          const cat = (you.category || '').toLowerCase();
          let pick = CLUES[Math.floor(Math.random() * CLUES.length)];
          if (pick.toLowerCase().includes(word) || pick.toLowerCase().includes(cat)) pick = 'Hmm interesting choice';
          emit({ type: 'clue', text: pick });
        }
      }
      if (s.phase === 'vote' && !you.votedFor) {
        if (m.impVoteKey !== p.round) { m.impVoteKey = p.round; m.impVoteAt = t + 500 + Math.random() * 600; m.impVoteSent = false; }
        if (!m.impVoteSent && t >= m.impVoteAt) {
          const target = (s.players || []).find((x) => x.id !== id && !(s.offline || {})[x.id]);
          if (target) { m.impVoteSent = true; emit({ type: 'vote', targetId: target.id }); }
        }
      }
      return;
    }
    case 'trivia': {
      if (s.phase !== 'question' || s.you?.answered) return;
      const key = `${p.round}:${s.questionIndex}`;
      if (m.triviaKey !== key) {
        m.triviaKey = key;
        m.triviaAt = t + 220 + Math.random() * 450;
        m.triviaChoice = Math.floor(Math.random() * 4);
      }
      if (m.triviaDone !== key && t >= (m.triviaAt || 0)) {
        m.triviaDone = key;
        emit({ type: 'answer', choice: m.triviaChoice });
      }
      return;
    }
    case 'sketch': {
      if (s.phase !== 'drawing') return;
      if (s.youAreDrawer) {
        if (t - (m.drawAt || 0) < 650) return;
        m.drawAt = t;
        m.strokeN = (m.strokeN || 0) + 1;
        const sid = `bot-${id}-${p.round}-${s.roundIndex}-${m.strokeN}`;
        const cx = 0.2 + Math.random() * 0.6;
        const cy = 0.2 + Math.random() * 0.6;
        const r = 0.05 + Math.random() * 0.15;
        const pts = [];
        for (let k = 0; k < 10; k += 1) {
          const a = k * 0.5;
          pts.push([Math.round((cx + Math.cos(a) * r) * 1000) / 1000, Math.round((cy + Math.sin(a) * r) * 1000) / 1000]);
        }
        emit({ type: 'draw', strokeId: sid, points: pts, color: DRAW_COLORS[(m.strokeN + 1) % (DRAW_COLORS.length - 2)], width: 8, complete: true });
      } else {
        const mine = (s.players || []).find((pl) => pl.id === id);
        if (mine?.guessed) return;
        const drawer = allBots.find((b) => b.playerId === s.drawerId && b.latest?.code === p.code);
        const word = drawer?.latest?.gameState?.word;
        const key = `${p.round}:${s.roundIndex}`;
        if (word && m.guessKey !== key) { m.guessKey = key; m.guessAt = t + 700 + Math.random() * 400; }
        if (word && m.guessDone !== key && t >= (m.guessAt || 0)) { m.guessDone = key; emit({ type: 'guess', text: word }); }
      }
      return;
    }
    case 'bumper': {
      if (t - (m.bumpAt || 0) < 100) return;
      m.bumpAt = t;
      const mine = (s.players || []).find((pl) => pl.id === id);
      if (!mine || !mine.alive) return;
      const others = (s.players || []).filter((pl) => pl.id !== id && pl.alive);
      let tx = 0;
      let ty = 0;
      if (others.length) {
        others.sort((a, b) => Math.hypot(a.x - mine.x, a.y - mine.y) - Math.hypot(b.x - mine.x, b.y - mine.y));
        tx = others[0].x;
        ty = others[0].y;
      }
      let dx = tx - mine.x;
      let dy = ty - mine.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const d = Math.hypot(mine.x, mine.y);
      const R = s.ringRadius || 10;
      if (d > R - 1.5 && d > 0.01) { dx = (-mine.x / d) * 0.9 + dx * 0.2; dy = (-mine.y / d) * 0.9 + dy * 0.2; }
      emit({ type: 'move', x: dx, y: dy });
      return;
    }
    case 'paint': {
      if (t - (m.paintAt || 0) < 110) return;
      m.paintAt = t;
      const tt = t / 1000 + (bot.index || 0) * 1.1;
      const a = tt * 0.9 + Math.sin(tt * 0.37 + (bot.index || 0)) * 1.2;
      let x = Math.cos(a);
      let y = Math.sin(a * 1.3);
      const mine = (s.players || []).find((pl) => pl.id === id);
      const cols = s.cols || 30;
      const rows = s.rows || 18;
      if (mine) {
        if (mine.x < 3) x += 1.2;
        if (mine.x > cols - 3) x -= 1.2;
        if (mine.y < 3) y += 1.2;
        if (mine.y > rows - 3) y -= 1.2;
      }
      emit({ type: 'move', x, y });
      return;
    }
    case 'micro': {
      if (s.stage !== 'play') return;
      const key = `${p.round}:${s.roundIndex}`;
      if (m.microKey !== key) {
        m.microKey = key;
        m.microTaps = 0;
        m.microAt = t + 180 + Math.random() * 220;
        m.microDone = false;
        m.microChoice = null;
        m.microWaitSent = false;
        m.microWaitAt = 0;
      }
      if (m.microDone) return;
      const kind = s.kind;
      if (kind === 'trap') { m.microDone = true; return; }
      if (kind === 'wait') {
        if (!s.go || m.microWaitSent) return;
        if (!m.microWaitAt) { m.microWaitAt = t + 180 + Math.random() * 260; return; }
        if (t >= m.microWaitAt) { m.microWaitSent = true; emit({ type: 'tap' }); }
        return;
      }
      if (kind === 'mash') {
        if (t >= m.microAt) { m.microAt = t + 95; emit({ type: 'tap' }); }
        return;
      }
      if (kind === 'count') {
        if (m.microTaps >= (s.targetCount || 3)) { m.microDone = true; return; }
        if (t >= m.microAt) { m.microAt = t + 120; m.microTaps += 1; emit({ type: 'tap' }); }
        return;
      }
      if (kind === 'pick' || kind === 'odd' || kind === 'arrows') {
        if (m.microChoice === null) m.microChoice = solveMicro(kind, s);
        if (t >= m.microAt) { m.microDone = true; emit({ type: 'tap', choice: m.microChoice }); }
      }
      return;
    }
    default:
  }
}

// ---------------------------------------------------------------------------
// Game runs
// ---------------------------------------------------------------------------

const GAME_RUNS = [
  { id: 'racing', players: 2, timeout: 200000 },
  { id: 'arena', players: 2, timeout: 160000 },
  { id: 'snap', players: 3, timeout: 140000 },
  { id: 'poker', players: 3, timeout: 420000 },
  { id: 'uno', players: 3, timeout: 260000 },
  { id: 'imposter', players: 4, timeout: 200000 },
  { id: 'trivia', players: 3, timeout: 200000 },
  { id: 'sketch', players: 3, timeout: 240000 },
  { id: 'bumper', players: 4, timeout: 200000 },
  { id: 'paint', players: 3, timeout: 140000 },
  { id: 'micro', players: 3, timeout: 140000 },
];

async function waitFor(fn, timeout, what) {
  const start = now();
  while (now() - start < timeout) {
    const value = fn();
    if (value) return value;
    await sleep(150);
  }
  throw new Error(`timeout waiting for ${what}`);
}

function closeRoom(host, bots) {
  for (const b of bots) {
    clearInterval(b.timer);
    try { b.socket.disconnect(); } catch { /* ignore */ }
  }
  try { host.socket.disconnect(); } catch { /* ignore */ }
}

async function runGame(cfg) {
  const started = now();
  const result = { id: cfg.id, ok: false, ms: 0, errors: [], headline: '', winners: [], results: 0, syncs: 0 };
  let host = null;
  let bots = [];
  try {
    host = await createHost();
    for (let i = 0; i < cfg.players; i += 1) {
      const b = await joinBot(host.code, `${NAMES[i]} ${cfg.id.slice(0, 3)}`, AVATARS[i], COLORS[i]);
      bots.push(b);
    }
    await waitFor(() => host.latest && host.latest.players.length === cfg.players, 5000, `${cfg.id} players in lobby`);
    host.socket.emit('lobby:select', { gameId: cfg.id });
    await sleep(120);
    host.socket.emit('game:start');
    await waitFor(() => host.latest?.phase === 'playing' && host.latest?.gameId === cfg.id, 6000, `${cfg.id} start`);
    await waitFor(() => host.latest?.phase === 'results', cfg.timeout, `${cfg.id} to finish`);
    const p = host.latest;
    const gs = p.gameState || {};
    const results = Array.isArray(gs.results) ? gs.results : [];
    result.headline = gs.headline || '';
    result.results = results.length;
    result.winners = results.slice(0, 3).map((r) => `${r.name}(${r.score})`);
    result.syncs = host.syncCount;
    if (p.phase !== 'results') result.errors.push('room did not reach results');
    if (p.hostId !== host.hostId) result.errors.push('hostId mismatch');
    if (p.players.length !== cfg.players) result.errors.push(`players changed: ${p.players.length}`);
    if (!results.length) result.errors.push('no results');
    if (!results.length || results.some((r) => !r.name || r.score === undefined || r.score === null)) result.errors.push('bad result rows');
    if (!gs.headline) result.errors.push('missing headline');
    if (results.some((r) => r.playerId === host.hostId)) result.errors.push('host appears in results');
    if (!results.some((r) => bots.some((b) => b.playerId === r.playerId))) result.errors.push('no human player in results');
    for (const b of bots) {
      if (!b.sawViewerId.has(`${cfg.id}:${b.playerId}`)) result.errors.push(`${b.name} never saw own viewerId`);
      if (b.errors.length) result.errors.push(`${b.name}: ${b.errors[0]}`);
    }
    if (host.leaks.length) result.errors.push(...new Set(host.leaks));
    result.ok = result.errors.length === 0;
  } catch (err) {
    result.errors.push(String(err.message || err));
    if (host?.leaks?.length) result.errors.push(...new Set(host.leaks));
    for (const b of bots) if (b.errors.length) result.errors.push(`${b.name}: ${b.errors[0]}`);
  }
  result.ms = now() - started;
  result.host = host;
  result.bots = bots;
  return result;
}

// ---------------------------------------------------------------------------
// Party rule checks
// ---------------------------------------------------------------------------

async function partyChecks() {
  const checks = [];
  const add = (name, ok, detail = '') => checks.push({ name, ok, detail });
  let host = null;
  const bots = [];
  try {
    host = await createHost();
    add('host creates room with 4-letter code', /^[A-Z0-9]{4}$/.test(host.code), host.code);
    add('host room has no players', host.latest.players.length === 0);

    // Bad code join
    const badJoin = await new Promise((resolve) => {
      const s = io(SERVER, { transports: ['websocket'], forceNew: true, reconnection: false });
      s.on('connect', () => s.emit('party:join', { code: 'ZZZZ', name: 'Nobody' }, (r) => { s.disconnect(); resolve(r); }));
    });
    add('join with wrong code is rejected', badJoin?.ok === false, badJoin?.error || '');

    const b1 = await joinBot(host.code, 'Solo', '🦊', COLORS[0]);
    bots.push(b1);
    await waitFor(() => host.latest.players.length === 1 && b1.latest, 3000, 'one player');
    const joinPayload = b1.latest;
    add('player view is not a host view', joinPayload.isHostView === false);
    add('player list has no host', !joinPayload.players.some((p) => p.id === host.hostId));

    // Too few players for Snap
    host.socket.emit('lobby:select', { gameId: 'snap' });
    await sleep(120);
    host.notices.length = 0;
    host.socket.emit('game:start');
    await sleep(450);
    add('game below min players does not start', host.latest.phase === 'lobby' && host.notices.some((n) => /needs at least/i.test(n.text)), host.notices.map((n) => n.text).join(' | '));

    // Start a 1-player game
    host.socket.emit('lobby:select', { gameId: 'trivia' });
    await sleep(120);
    host.socket.emit('game:start');
    await waitFor(() => host.latest.phase === 'playing' && host.latest.gameId === 'trivia', 5000, 'trivia start');

    // A new player cannot join mid-game
    const midJoin = await new Promise((resolve) => {
      const s = io(SERVER, { transports: ['websocket'], forceNew: true, reconnection: false });
      s.on('connect', () => s.emit('party:join', { code: host.code, name: 'Late' }, (r) => { s.disconnect(); resolve(r); }));
    });
    add('new player is blocked mid-game', midJoin?.ok === false && /mid-game/i.test(midJoin?.error || ''), midJoin?.error || '');

    // Host cannot send game actions (host is not a player). Pause the bot so only the host could answer.
    clearInterval(b1.timer);
    host.socket.emit('game:action', { type: 'answer', choice: 0 });
    await sleep(300);
    const soloRow = host.latest.gameState?.players?.find((pl) => pl.id === b1.playerId);
    add('host actions do nothing in-game', Boolean(soloRow) && soloRow.answered === false);

    // Host disconnect → players see host away; host rejoin works
    host.socket.disconnect();
    await waitFor(() => b1.latest && b1.latest.hostConnected === false, 4000, 'host away flag');
    add('players see host away when host screen drops', b1.latest.hostConnected === false);

    const wrongHost = await new Promise((resolve) => {
      const s = io(SERVER, { transports: ['websocket'], forceNew: true, reconnection: false });
      s.on('connect', () => s.emit('party:host', { code: host.code, hostId: 'not-the-host' }, (r) => { s.disconnect(); resolve(r); }));
    });
    add('host rejoin with wrong id is rejected', wrongHost?.ok === false);

    const host2 = await new Promise((resolve, reject) => {
      const s = io(SERVER, { transports: ['websocket'], forceNew: true, reconnection: false });
      const h = { socket: s, latest: null, notices: [], leaks: [], closed: null, code: host.code, hostId: host.hostId };
      const fail = setTimeout(() => reject(new Error('host rejoin timeout')), 5000);
      s.on('connect', () => s.emit('party:host', { code: host.code, hostId: host.hostId }, (r) => { clearTimeout(fail); if (!r?.ok) return reject(new Error(r?.error || 'rejoin failed')); resolve(h); }));
      s.on('room:sync', (payload) => { h.latest = payload; checkHostPayload(h, payload); });
      s.on('notice', (n) => h.notices.push(n));
      s.on('party:closed', (pl) => { h.closed = pl; });
      allHosts.push(h);
    });
    host = host2;
    await waitFor(() => b1.latest && b1.latest.hostConnected === true && host.latest?.phase === 'playing', 4000, 'host back');
    add('host screen can rejoin its room mid-game', host.latest.phase === 'playing' && b1.latest.hostConnected === true);

    // Host ends the party → players are told
    host.socket.emit('party:leave');
    await waitFor(() => b1.closed, 4000, 'party closed event');
    add('ending the party closes the room for players', b1.closed?.code === host.code, b1.closed?.reason || '');
  } catch (err) {
    add('party checks crashed', false, String(err.message || err));
  } finally {
    for (const b of bots) { clearInterval(b.timer); try { b.socket.disconnect(); } catch { /* ignore */ } }
    try { host?.socket?.disconnect(); } catch { /* ignore */ }
  }
  return checks;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  try {
    const res = await fetch(`${SERVER}/api/health`);
    const health = await res.json();
    console.log('HEALTH', JSON.stringify(health));
    if (!health.ok || health.games !== 11) console.log('WARN: health does not report 11 games');
  } catch (err) {
    console.log('HEALTH FAILED', String(err));
  }

  const partyOnly = process.env.PARTY_ONLY === '1';
  console.log(partyOnly ? 'PARTY_ONLY — skipping game runs' : 'Starting all 11 games in parallel…');
  const runs = partyOnly ? [] : await Promise.all(GAME_RUNS.map((cfg) => runGame(cfg)));
  let failed = 0;
  for (const r of runs) {
    const status = r.ok ? 'PASS' : 'FAIL';
    if (!r.ok) failed += 1;
    console.log(`${status} ${r.id.padEnd(9)} ${(r.ms / 1000).toFixed(1).padStart(6)}s  results=${r.results}  syncs=${r.syncs}  ${r.headline}`);
    if (r.winners.length) console.log(`      top: ${r.winners.join(', ')}`);
    for (const e of r.errors) console.log(`      ! ${e}`);
  }

  // Extra flow checks on finished rooms: rematch, back to lobby, pick + start, end party.
  const microRun = runs.find((r) => r.id === 'micro');
  const paintRun = runs.find((r) => r.id === 'paint');
  const flowErrors = [];
  try {
    if (partyOnly) {
      // no game-flow checks in party-only mode
    } else if (microRun?.ok && microRun.host?.latest?.phase === 'results') {
      const before = microRun.host.latest.round;
      microRun.host.socket.emit('party:rematch');
      await waitFor(() => microRun.host.latest.phase === 'playing' && microRun.host.latest.round === before + 1, 6000, 'rematch');
      console.log('PASS rematch           host play-again starts a new round');
    } else {
      flowErrors.push('rematch: micro room unavailable');
    }
    if (partyOnly) {
      // no lobby-flow check in party-only mode
    } else if (paintRun?.ok && paintRun.host?.latest?.phase === 'results') {
      paintRun.host.socket.emit('party:lobby');
      await waitFor(() => paintRun.host.latest.phase === 'lobby' && !paintRun.host.latest.gameState, 5000, 'back to lobby');
      paintRun.host.socket.emit('lobby:select', { gameId: 'trivia' });
      await sleep(120);
      paintRun.host.socket.emit('game:start');
      await waitFor(() => paintRun.host.latest.phase === 'playing' && paintRun.host.latest.gameId === 'trivia', 5000, 'next game start');
      console.log('PASS change game      back to lobby, pick a new game, launch works');
      const w = paintRun.bots[0];
      paintRun.host.socket.emit('party:leave');
      await waitFor(() => w.closed, 4000, 'closed after results');
      console.log('PASS end party        players get the closed notice');
    } else {
      flowErrors.push('lobby flow: paint room unavailable');
    }
  } catch (err) {
    flowErrors.push(String(err.message || err));
    console.log('FAIL flow:', String(err.message || err));
  }
  for (const e of flowErrors) console.log('      !', e);

  // Clean up all game rooms so the party checks start fresh.
  for (const r of runs) {
    if (r.host) { try { r.host.socket.emit('party:leave'); } catch { /* ignore */ } }
  }
  await sleep(300);
  for (const r of runs) closeRoom(r.host || { socket: { disconnect() {} } }, r.bots || []);

  console.log('Party rule checks…');
  const checks = await partyChecks();
  let checkFail = 0;
  for (const c of checks) {
    if (!c.ok) checkFail += 1;
    console.log(`${c.ok ? 'PASS' : 'FAIL'} ${c.name}${c.detail && !c.ok ? ` — ${c.detail}` : ''}`);
  }

  for (const h of allHosts) { try { clearInterval(h.timer); } catch { /* ignore */ } }
  const totalFail = failed + flowErrors.length + checkFail;
  console.log(`\nSUMMARY games=${runs.length} failed=${failed} flowErrors=${flowErrors.length} partyChecks=${checks.length} partyFailed=${checkFail}`);
  process.exit(totalFail ? 1 : 0);
}

main();
