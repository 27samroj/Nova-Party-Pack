// Local test helper: fake players that connect to the game server, join a party and auto-play.
// Dev-only tool used for the end-to-end check. Not part of the shipped site.
// Usage: node scripts/e2e-bots.mjs [port=3999] [server=http://localhost:3000]
// API: POST /spawn {code, count, prefix, policy}; POST /policy {policy, index?}; POST /act {index, action};
//      POST /raw {index, event, payload}; POST /guess {text, index?}; POST /reset; GET /state; GET /logs

import { createServer } from 'http';
import { io } from 'socket.io-client';

const PORT = Number(process.argv[2]) || 3999;
const SERVER = process.argv[3] || 'http://localhost:3000';

const NAMES = ['Ace', 'Blu', 'Cyd', 'Dex', 'Eve', 'Fin'];
const AVATARS = ['🦊', '🐸', '🐙', '🦄', '🤖', '🐼'];
const COLORS = ['#f472b6', '#a3e635', '#fbbf24', '#60a5fa', '#e879f9', '#fb7185'];
const CLUES = [
  'Honestly kind of wild',
  'Big vibe energy',
  'I would try it once',
  'Weirdly familiar somehow',
  'Pretty iconic I think',
  'Not my first choice',
  'Very shiny indeed',
  'My aunt would love it',
];
const WRONG_GUESSES = ['is it a dog?', 'maybe pizza', 'a car?', 'looks like a house', 'no idea lol', 'spaceship?', 'is it blue?', 'a banana??'];

const bots = [];
const logs = [];
let globalPolicy = 'idle';

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 2_000_000) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function snapshot() {
  return bots.map((b) => ({
    index: b.index,
    name: b.name,
    playerId: b.playerId,
    connected: b.socket.connected,
    policy: b.policy || globalPolicy,
    phase: b.latest?.phase || null,
    gameId: b.latest?.gameId || null,
    code: b.latest?.code || null,
    round: b.latest?.round ?? null,
    hostId: b.latest?.hostId || null,
    players: b.latest?.players?.map((p) => `${p.name}${p.connected ? '' : '(offline)'}${p.isHost ? '*' : ''}`) || [],
    gameState: b.latest?.gameState || null,
  }));
}

function later(bot, ms, fn) {
  const t = setTimeout(() => {
    bot.timers.delete(t);
    if (bot.socket.connected) fn();
  }, ms);
  bot.timers.add(t);
}

function emitAction(bot, action) {
  bot.socket.emit('game:action', action);
}

function runPolicy(bot) {
  const p = bot.latest;
  if (!p || p.phase !== 'playing' || !p.gameState) return;
  const s = p.gameState;
  const id = bot.playerId;
  const policy = bot.policy || globalPolicy;
  const mem = bot.mem;
  const now = Date.now();
  const roundKey = `${p.round}:${p.gameId}`;

  if (policy === 'idle') return;

  // Every policy auto-plays the game it is given. Unknown games just idle.
  if (p.gameId === 'poker') {
    const you = s.you || {};
    if (s.phase === 'playing' && you.isTurn) {
      const lastSeq = s.log?.[s.log.length - 1]?.seq ?? 0;
      const key = `${roundKey}:${s.handNumber}:${s.street}:${lastSeq}`;
      if (mem.pokerKey !== key) {
        mem.pokerKey = key;
        let action = null;
        const roll = Math.random();
        if (you.canCheck) {
          if (you.canRaise && roll < 0.3) action = { type: 'act', move: 'raise', raiseTo: you.minRaiseTo };
          else action = { type: 'act', move: 'check' };
        } else if (you.canCall) {
          if (you.canRaise && roll < 0.25) action = { type: 'act', move: 'raise', raiseTo: you.minRaiseTo };
          else if (you.canAllIn && roll < 0.4) action = { type: 'act', move: 'allin' };
          else action = { type: 'act', move: 'call' };
        } else {
          action = { type: 'act', move: 'fold' };
        }
        later(bot, 260 + Math.random() * 320, () => {
          const l = bot.latest;
          const st = l?.gameState;
          if (l?.gameId === 'poker' && l.phase === 'playing' && st?.phase === 'playing' && st.you?.isTurn) {
            emitAction(bot, action);
          }
        });
      }
    }
    return;
  }

  if (p.gameId === 'uno') {
    const you = s.you || {};
    if (s.phase === 'playing' && you.isTurn) {
      const key = `${roundKey}:${s.seq}:${you.hasDrawn ? 'drawn' : 'turn'}`;
      if (mem.unoKey !== key) {
        mem.unoKey = key;
        const hand = you.hand || [];
        const pickColor = () => {
          const counts = { red: 0, yellow: 0, green: 0, blue: 0 };
          for (const c of hand) if (counts[c.color] !== undefined) counts[c.color] += 1;
          return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
        };
        const playCard = (card) => {
          const action = { type: 'play', cardId: card.id, callUno: hand.length === 2 };
          if (card.color === 'wild') action.color = pickColor();
          return action;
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
          const seq = s.seq;
          later(bot, 280 + Math.random() * 340, () => {
            const l = bot.latest;
            const st = l?.gameState;
            if (l?.gameId === 'uno' && l.phase === 'playing' && st?.phase === 'playing' && st.seq === seq && st.you?.isTurn) {
              emitAction(bot, action);
            }
          });
        }
      }
    }
    return;
  }

  if (p.gameId === 'snap') {
    const mine = s.players?.find((x) => x.id === id);
    if (s.phase === 'playing' && s.matchActive && mem.snapFlip !== s.flipSeq) {
      mem.snapFlip = s.flipSeq;
      if (Math.random() < 0.72) {
        later(bot, 200 + Math.random() * 430, () => {
          const l = bot.latest;
          const st = l?.gameState;
          const meNow = st?.players?.find((x) => x.id === id);
          if (l?.gameId === 'snap' && l.phase === 'playing' && st?.phase === 'playing' && st.matchActive && (meNow?.lockout ?? 0) <= 0) {
            emitAction(bot, { type: 'snap' });
          }
        });
      }
    }
    if (s.phase === 'playing' && !s.matchActive && mine && !mine.lockout && Math.random() < 0.0025) {
      emitAction(bot, { type: 'snap' });
    }
    return;
  }

  if (p.gameId === 'imposter') {
    const you = s.you || {};
    if (s.phase === 'reveal' && !you.isReady) {
      const key = `${roundKey}:ready`;
      if (mem.impReady !== key) {
        mem.impReady = key;
        later(bot, 600 + Math.random() * 900, () => {
          const l = bot.latest;
          if (l?.gameId === 'imposter' && l.phase === 'playing' && l.gameState?.phase === 'reveal') emitAction(bot, { type: 'ready' });
        });
      }
    }
    if (s.phase === 'clue' && !you.clue) {
      const key = `${roundKey}:clue`;
      if (mem.impClue !== key) {
        mem.impClue = key;
        later(bot, 1100 + Math.random() * 1500, () => {
          const l = bot.latest;
          const st = l?.gameState;
          if (l?.gameId !== 'imposter' || l.phase !== 'playing' || st?.phase !== 'clue') return;
          const y = st.you || {};
          if (y.clue) return;
          const word = (y.word || '').toLowerCase();
          const cat = (y.category || '').toLowerCase();
          const pick = CLUES[Math.floor(Math.random() * CLUES.length)];
          const safe = !word || (!pick.toLowerCase().includes(word) && !pick.toLowerCase().includes(cat));
          emitAction(bot, { type: 'clue', text: safe ? pick : 'Hmm interesting choice' });
        });
      }
    }
    if (s.phase === 'vote' && !you.votedFor) {
      const key = `${roundKey}:vote`;
      if (mem.impVote !== key) {
        mem.impVote = key;
        later(bot, 1200 + Math.random() * 1700, () => {
          const l = bot.latest;
          const st = l?.gameState;
          if (l?.gameId !== 'imposter' || l.phase !== 'playing' || st?.phase !== 'vote') return;
          if (st.you?.votedFor) return;
          const target = (st.players || []).find((x) => x.id !== id && x.id !== l.hostId && !(st.offline || {})[x.id]);
          if (target) emitAction(bot, { type: 'vote', targetId: target.id });
        });
      }
    }
    return;
  }

  if (p.gameId === 'trivia') {
    if (s.phase === 'question') {
      const key = `${roundKey}:${s.questionIndex}`;
      if (mem.triviaKey !== key) {
        mem.triviaKey = key;
        const choice = Math.floor(Math.random() * 4);
        later(bot, 1400 + Math.random() * 2600, () => {
          const l = bot.latest;
          const st = l?.gameState;
          if (l?.gameId !== 'trivia' || l.phase !== 'playing' || st?.phase !== 'question' || st.questionIndex !== s.questionIndex) return;
          const mine = st.players?.find((x) => x.id === id);
          if (mine && !mine.answered) emitAction(bot, { type: 'answer', choice });
        });
      }
    }
    return;
  }

  if (p.gameId === 'sketch') {
    if (s.phase === 'drawing') {
      const isDrawer = s.drawerId === id;
      if (isDrawer) {
        if (now >= (mem.nextDrawAt || 0)) {
          mem.nextDrawAt = now + 360;
          mem.strokeN = (mem.strokeN || 0) + 1;
          const sid = `bot-${id}-${p.round}-${s.roundIndex}-${mem.strokeN}`;
          const cx = 0.18 + Math.random() * 0.64;
          const cy = 0.18 + Math.random() * 0.64;
          const r = 0.05 + Math.random() * 0.16;
          const a0 = Math.random() * 6.28;
          const pts = [];
          for (let k = 0; k < 12; k += 1) {
            const a = a0 + k * 0.34;
            pts.push([Math.round((cx + Math.cos(a) * r) * 1000) / 1000, Math.round((cy + Math.sin(a) * r) * 1000) / 1000]);
          }
          emitAction(bot, {
            type: 'draw',
            strokeId: sid,
            points: pts,
            color: ['#2B1B5A', '#6C4CF1', '#FF5C9A', '#EF3E5B', '#FF7A3D', '#F5A623', '#7BC62D', '#11B5A4', '#3FA9FF', '#9B5DE5'][Math.floor(Math.random() * 10)],
            width: 8,
            complete: true,
          });
        }
      } else {
        const key = `${roundKey}:${s.roundIndex}`;
        const lastAt = mem.guessAt?.[key] || 0;
        mem.guessAt = mem.guessAt || {};
        if (now - lastAt > 2600) {
          mem.guessAt[key] = now;
          const text = WRONG_GUESSES[Math.floor(Math.random() * WRONG_GUESSES.length)];
          emitAction(bot, { type: 'guess', text });
        }
      }
    }
    return;
  }

  if (p.gameId === 'racing') {
    if (s.phase === 'countdown' || s.phase === 'racing') {
      if (now >= (mem.nextInputAt || 0)) {
        mem.nextInputAt = now + 90;
        if (now >= (mem.nextSteerAt || 0)) {
          mem.nextSteerAt = now + 650 + Math.random() * 700;
          mem.steer = Math.round((Math.random() - 0.5) * 60) / 100;
        }
        const mine = s.cars?.find((c) => c.id === id);
        emitAction(bot, { type: 'input', throttle: 1, steer: mem.steer || 0, boost: Boolean(mine && mine.boost > 0.55) });
      }
    }
    return;
  }

  if (p.gameId === 'arena') {
    if (s.phase === 'playing') {
      if (now >= (mem.nextMoveAt || 0)) {
        mem.nextMoveAt = now + 65;
        const mine = s.combatants?.find((c) => c.id === id);
        if (!mine || !mine.alive) return;
        const seed = bot.index + 1;
        const tt = now / 1000;
        const tx = Math.cos(tt * 0.45 + seed * 2.1) * 10;
        const tz = Math.sin(tt * 0.55 + seed * 1.3) * 10;
        const dx = tx - mine.x;
        const dz = tz - mine.z;
        const dist = Math.hypot(dx, dz) || 1;
        const step = Math.min(0.55, dist);
        const nx = Math.max(-26, Math.min(26, mine.x + (dx / dist) * step));
        const nz = Math.max(-26, Math.min(26, mine.z + (dz / dist) * step));
        const yaw = Math.atan2(-dx, -dz);
        emitAction(bot, { type: 'move', x: nx, y: 0, z: nz, yaw, pitch: 0 });
        if (now >= (mem.nextShootAt || 0)) {
          mem.nextShootAt = now + 650 + Math.random() * 550;
          emitAction(bot, { type: 'shoot' });
        }
      }
    }
  }
}

function spawnBots(code, count, prefix = 'Bot', policy = null) {
  const spawned = [];
  let chain = Promise.resolve();
  for (let i = 0; i < count; i += 1) {
    chain = chain.then(
      () =>
        new Promise((resolve) => {
          const index = bots.length + spawned.length;
          const nickname = `${prefix} ${NAMES[index % NAMES.length]}`;
          const socket = io(SERVER, { transports: ['websocket'], reconnection: true, forceNew: true });
          const bot = {
            index,
            name: nickname,
            playerId: null,
            socket,
            latest: null,
            policy: policy || null,
            mem: {},
            timers: new Set(),
          };
          const fail = setTimeout(() => resolve({ index, name: nickname, error: 'timeout joining' }), 5000);
          socket.on('connect', () => {
            socket.emit(
              'party:join',
              { code, name: nickname, avatar: AVATARS[index % AVATARS.length], color: COLORS[index % COLORS.length] },
              (res) => {
                clearTimeout(fail);
                if (res?.ok) {
                  bot.playerId = res.playerId;
                  bot.name = res.name;
                  bots.push(bot);
                  spawned.push({ index: bot.index, playerId: res.playerId, name: res.name });
                  logs.push({ t: Date.now(), bot: bot.name, event: 'joined', code });
                  resolve();
                } else {
                  socket.disconnect();
                  spawned.push({ index, name: nickname, error: res?.error || 'join failed' });
                  resolve();
                }
              }
            );
          });
          socket.on('room:sync', (payload) => {
            bot.latest = payload;
            try {
              runPolicy(bot);
            } catch (err) {
              logs.push({ t: Date.now(), bot: bot.name, event: 'policy-error', error: String(err) });
            }
          });
          socket.on('notice', (n) => logs.push({ t: Date.now(), bot: bot.name, event: 'notice', n }));
          socket.on('connect_error', (err) => logs.push({ t: Date.now(), bot: bot.name, event: 'connect_error', error: String(err?.message || err) }));
        })
    );
  }
  return chain.then(() => spawned);
}

const server = createServer(async (req, res) => {
  const send = (code, data) => {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  };
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/ping') return send(200, { ok: true, bots: bots.length, policy: globalPolicy });
    if (req.method === 'GET' && url.pathname === '/state') return send(200, snapshot());
    if (req.method === 'GET' && url.pathname === '/logs') return send(200, logs.slice(-80));
    if (req.method === 'POST') {
      const body = await readBody(req);
      if (url.pathname === '/spawn') {
        const result = await spawnBots(String(body.code || ''), Number(body.count) || 1, body.prefix || 'Bot', body.policy || null);
        return send(200, { ok: true, bots: result, state: snapshot() });
      }
      if (url.pathname === '/policy') {
        if (body.index !== undefined) {
          const b = bots.find((x) => x.index === Number(body.index));
          if (b) b.policy = body.policy;
        } else {
          globalPolicy = body.policy || 'idle';
          for (const b of bots) b.policy = null;
        }
        return send(200, { ok: true, policy: globalPolicy, bots: bots.map((b) => ({ index: b.index, policy: b.policy || globalPolicy })) });
      }
      if (url.pathname === '/act') {
        const b = bots.find((x) => x.index === Number(body.index));
        if (!b) return send(404, { error: 'no bot' });
        if (body.event) b.socket.emit(body.event, body.payload || {});
        else emitAction(b, body.action || {});
        return send(200, { ok: true });
      }
      if (url.pathname === '/guess') {
        // Send a guess from a specific bot (used when the lead reads the drawer's word).
        const targets = body.index !== undefined ? bots.filter((x) => x.index === Number(body.index)) : bots;
        for (const b of targets) emitAction(b, { type: 'guess', text: body.text || '' });
        return send(200, { ok: true, count: targets.length });
      }
      if (url.pathname === '/reset') {
        for (const b of bots) {
          for (const t of b.timers) clearTimeout(t);
          b.socket.disconnect();
        }
        bots.length = 0;
        return send(200, { ok: true });
      }
    }
    return send(404, { error: 'not found' });
  } catch (err) {
    return send(500, { error: String(err) });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`e2e bot controller on http://127.0.0.1:${PORT} → ${SERVER}`);
});
