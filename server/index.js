import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';
import { Server } from 'socket.io';
import { GAME_BY_ID, AVATARS, PLAYER_COLORS, MAX_PLAYERS } from '../shared/games.js';
import { GAME_MODULES } from './games/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 3000;
const TICK_MS = 33;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const AWARD_POINTS = [5, 3, 2, 1, 1, 1, 1, 1, 1, 1];

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true, credentials: true },
  pingInterval: 10000,
  pingTimeout: 8000,
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size, games: Object.keys(GAME_BY_ID).length, up: Math.round(process.uptime()) });
});

const distDir = path.join(ROOT, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^(?!\/socket\.io|\/api\/).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// ---------------------------------------------------------------------------
// Room store (in memory — a party lives while people are in it)
// A room has ONE host screen (laptop / TV) and 0..MAX_PLAYERS players (phones).
// The host is NOT a player: it never appears in room.players and never plays.
// ---------------------------------------------------------------------------

/** @type {Map<string, any>} */
const rooms = new Map();

function newCode() {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    let code = '';
    for (let i = 0; i < 4; i += 1) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    if (!rooms.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 6).toUpperCase();
}

function cleanName(raw) {
  const name = String(raw ?? '').replace(/[<>{}\[\]\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  return name || 'Player';
}

function uniqueName(room, name) {
  const taken = new Set(room.players.map((p) => p.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let i = 2; i < 100; i += 1) {
    const candidate = `${name.slice(0, 12)} ${i}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return name;
}

function makePlayer({ name, avatar, color, id }) {
  return {
    id: id || randomUUID(),
    name,
    avatar: AVATARS.includes(avatar) ? avatar : AVATARS[0],
    color: PLAYER_COLORS.includes(color) ? color : PLAYER_COLORS[0],
    connected: true,
    partyScore: 0,
    joinedAt: Date.now(),
  };
}

function pushSystem(room, text) {
  room.messages.push({ id: randomUUID(), system: true, text, at: Date.now() });
  if (room.messages.length > 60) room.messages.splice(0, room.messages.length - 60);
}

function pushChat(room, player, text) {
  room.messages.push({
    id: randomUUID(),
    system: false,
    playerId: player.id,
    name: player.name,
    color: player.color,
    avatar: player.avatar,
    text,
    at: Date.now(),
  });
  if (room.messages.length > 60) room.messages.splice(0, room.messages.length - 60);
}

function clearTimer(room, key) {
  const t = room._timers.get(key);
  if (t) {
    clearTimeout(t);
    room._timers.delete(key);
  }
}

function schedule(room, key, ms, fn) {
  clearTimer(room, key);
  const t = setTimeout(() => {
    room._timers.delete(key);
    if (rooms.get(room.code) === room) fn();
  }, ms);
  room._timers.set(key, t);
}

function clearRoomTimers(room) {
  for (const t of room._timers.values()) clearTimeout(t);
  room._timers.clear();
}

function notifyPlayer(room, playerId, text, kind = 'info') {
  const sid = room.sockets.get(playerId);
  if (sid) io.to(sid).emit('notice', { kind, text });
}

function notifyHost(room, text, kind = 'info') {
  if (room.hostSocket) io.to(room.hostSocket).emit('notice', { kind, text, host: true });
}

function makeCtx(room) {
  return {
    room,
    code: room.code,
    now: () => Date.now(),
    notice: (playerId, text, kind = 'info') => notifyPlayer(room, playerId, text, kind),
    system: (text) => pushSystem(room, text),
    players: () =>
      room.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color, connected: p.connected })),
  };
}

// ---------------------------------------------------------------------------
// Serialization
// ---------------------------------------------------------------------------

function playerPayload(room, forPlayerId, isHost) {
  const mod = room.gameId ? GAME_MODULES[room.gameId] : null;
  let gameState = null;
  if (room.state && mod) {
    try {
      // The host screen gets the public view: view(state, null, room).
      gameState = mod.view ? mod.view(room.state, isHost ? null : forPlayerId, room) : room.state;
    } catch (err) {
      console.error(`[view ${room.gameId}]`, err);
      gameState = { type: room.gameId, phase: 'error', message: 'State error' };
    }
    // The shared results screen always needs the final standings, even when a
    // game's view() builds a fresh object for each player.
    if (gameState && typeof gameState === 'object' && room.state.phase === 'over') {
      gameState = {
        ...gameState,
        phase: 'over',
        results: room.state.results || gameState.results || [],
        headline: room.state.headline || gameState.headline || '',
      };
    }
  }
  return {
    code: room.code,
    hostId: room.hostId,
    isHostView: isHost,
    hostConnected: Boolean(room.hostConnected),
    phase: room.phase,
    selectedGame: room.selectedGame,
    gameId: room.gameId,
    round: room.round,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      connected: p.connected,
      partyScore: p.partyScore,
    })),
    messages: room.messages,
    gameState,
    serverNow: Date.now(),
  };
}

function syncRoom(room) {
  if (rooms.get(room.code) !== room) return;
  room.lastActive = Date.now();
  if (room.hostSocket) {
    io.to(room.hostSocket).emit('room:sync', playerPayload(room, null, true));
  }
  for (const p of room.players) {
    const sid = room.sockets.get(p.id);
    if (!sid) continue;
    io.to(sid).emit('room:sync', playerPayload(room, p.id, false));
  }
}

function endRoom(room, reason = 'The host ended the party.') {
  if (rooms.get(room.code) !== room) return;
  clearRoomTimers(room);
  rooms.delete(room.code);
  io.to(room.code).emit('party:closed', { code: room.code, reason });
}

// ---------------------------------------------------------------------------
// Game lifecycle
// ---------------------------------------------------------------------------

function playerView(p) {
  return { id: p.id, name: p.name, avatar: p.avatar, color: p.color };
}

function normalizeResults(room, state) {
  let results = Array.isArray(state.results) ? state.results : [];
  if (results.length === 0) {
    const source = Array.isArray(state.players) ? state.players : room.players;
    results = [...source]
      .filter((p) => p && !p.isBot)
      .map((p) => ({ playerId: p.id, score: 0 }))
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  }
  return results.map((r, i) => {
    const p = room.players.find((x) => x.id === r.playerId);
    return {
      rank: r.rank ?? i + 1,
      playerId: r.playerId ?? null,
      name: r.name ?? p?.name ?? 'Player',
      avatar: r.avatar ?? p?.avatar ?? '👾',
      color: r.color ?? p?.color ?? PLAYER_COLORS[i % PLAYER_COLORS.length],
      score: r.score ?? '',
      label: r.label ?? '',
      isBot: !p,
      gained: 0,
    };
  });
}

function finalizeGame(room, state) {
  if (room.phase !== 'playing' || rooms.get(room.code) !== room) return;
  if (!state || state.phase !== 'over') return;
  state.endedAt = Date.now();
  const results = normalizeResults(room, state);
  const seen = new Set();
  let place = 0;
  for (const r of results) {
    if (!r.playerId || seen.has(r.playerId)) continue;
    seen.add(r.playerId);
    const p = room.players.find((x) => x.id === r.playerId);
    if (p) {
      const pts = AWARD_POINTS[Math.min(place, AWARD_POINTS.length - 1)];
      p.partyScore += pts;
      r.gained = pts;
      place += 1;
    }
  }
  state.results = results;
  room.phase = 'results';
  room.state = state;
  if (state.headline) pushSystem(room, state.headline);
  for (const p of room.players) {
    if (!p.connected) {
      schedule(room, `prune:${p.id}`, 60000, () => {
        const r = rooms.get(room.code);
        if (!r || r.phase === 'playing') return;
        const still = r.players.find((x) => x.id === p.id);
        if (still && !still.connected) removePlayer(r, p.id);
      });
    }
  }
  syncRoom(room);
}

function pruneOffline(room) {
  for (const p of [...room.players]) {
    if (!p.connected) removePlayer(room, p.id);
  }
}

function startGame(room, gameId) {
  const def = GAME_BY_ID[gameId];
  const mod = GAME_MODULES[gameId];
  if (!def || !mod) {
    notifyHost(room, 'That game is not ready yet.', 'error');
    return false;
  }
  pruneOffline(room);
  if (room.players.length === 0) {
    notifyHost(room, 'Wait for at least one player to join, then launch the game.', 'error');
    return false;
  }
  if (room.players.length < def.minPlayers) {
    notifyHost(room, `${def.name} needs at least ${def.minPlayers} player${def.minPlayers > 1 ? 's' : ''}.`, 'error');
    return false;
  }
  if (room.players.length > def.maxPlayers) {
    notifyHost(room, `${def.name} allows up to ${def.maxPlayers} players. Ask someone to sit out or pick another game.`, 'error');
    return false;
  }
  const ctx = makeCtx(room);
  let state;
  try {
    state = mod.create(
      room.players.map(playerView),
      { ...ctx, gameId, round: room.round + 1 }
    );
  } catch (err) {
    console.error(`[create ${gameId}]`, err);
    notifyHost(room, 'Could not start that game. Try again.', 'error');
    return false;
  }
  if (!state || typeof state !== 'object') {
    notifyHost(room, 'Could not start that game. Try again.', 'error');
    return false;
  }
  state.type = state.type || gameId;
  state.phase = state.phase || 'playing';
  room.state = state;
  room.gameId = gameId;
  room.selectedGame = gameId;
  room.phase = 'playing';
  room.round += 1;
  for (const [key] of [...room._timers]) {
    if (key.startsWith('prune:')) clearTimer(room, key);
  }
  pushSystem(room, `${def.name} is on! Round ${room.round}.`);
  syncRoom(room);
  return true;
}

/** Remove a player from the room completely (left, or reconnect grace expired). */
function removePlayer(room, playerId) {
  const idx = room.players.findIndex((p) => p.id === playerId);
  if (idx === -1) return;
  const [player] = room.players.splice(idx, 1);
  clearTimer(room, `prune:${playerId}`);

  if (room.phase === 'playing' && room.state) {
    const mod = GAME_MODULES[room.gameId];
    if (mod?.onLeave) {
      try {
        mod.onLeave(room.state, playerId, makeCtx(room));
      } catch (err) {
        console.error(`[onLeave ${room.gameId}]`, err);
      }
    }
  }

  if (room.players.length === 0 && !room.hostConnected) {
    clearRoomTimers(room);
    rooms.delete(room.code);
    return;
  }

  if (room.phase === 'playing' && room.state?.phase === 'over') {
    finalizeGame(room, room.state);
    return;
  }
  if (room.phase !== 'playing') {
    pushSystem(room, `${player.name} left the party.`);
    if (room.phase === 'results' && room.state?.phase === 'over') {
      // Results changed player list; keep going.
    }
    syncRoom(room);
  } else {
    syncRoom(room);
  }
}

function leaveSocket(socket) {
  const data = socket.data || {};
  if (!data.code) return;
  const room = rooms.get(data.code);
  socket.leave(data.code);
  socket.data = {};
  if (!room) return;
  if (data.role === 'host') {
    if (room.hostSocket !== socket.id) return;
    // The host pressed "End party": the party closes for everyone.
    endRoom(room, 'The host ended the party.');
    return;
  }
  if (data.role === 'player' && room.sockets.get(data.playerId) === socket.id) {
    room.sockets.delete(data.playerId);
    removePlayer(room, data.playerId);
  }
}

function bindHostSocket(socket, room) {
  if (socket.data?.code) leaveSocket(socket);
  socket.join(room.code);
  socket.data = { code: room.code, role: 'host' };
  room.hostSocket = socket.id;
  room.hostConnected = true;
  room.lastActive = Date.now();
}

function bindSocket(socket, room, player) {
  if (socket.data?.code) leaveSocket(socket);
  socket.join(room.code);
  socket.data = { code: room.code, role: 'player', playerId: player.id };
  room.sockets.set(player.id, socket.id);
  clearTimer(room, `prune:${player.id}`);
  player.connected = true;
  room.lastActive = Date.now();
}

function hostRoom(socket) {
  const data = socket.data || {};
  if (data.role !== 'host' || !data.code) return null;
  const room = rooms.get(data.code);
  if (!room || room.hostSocket !== socket.id) return null;
  return room;
}

function playerSeat(socket) {
  const data = socket.data || {};
  if (data.role !== 'player' || !data.code || !data.playerId) return null;
  const room = rooms.get(data.code);
  if (!room || room.sockets.get(data.playerId) !== socket.id) return null;
  return { room, playerId: data.playerId };
}

// ---------------------------------------------------------------------------
// Socket handlers
// ---------------------------------------------------------------------------

function safeAck(ack, payload) {
  if (typeof ack === 'function') ack(payload);
}

io.on('connection', (socket) => {
  // Host screen: creates a room, or re-attaches to its own room after a reload.
  socket.on('party:host', (payload = {}, ack) => {
    try {
      const wantedHostId = typeof payload.hostId === 'string' ? payload.hostId : '';
      if (wantedHostId) {
        const code = String(payload.code ?? '').trim().toUpperCase();
        const room = rooms.get(code);
        if (room && room.hostId === wantedHostId) {
          bindHostSocket(socket, room);
          if (room.phase === 'playing' && room.state?.phase === 'over') finalizeGame(room, room.state);
          else syncRoom(room);
          const mod = room.gameId ? GAME_MODULES[room.gameId] : null;
          if (room.phase === 'playing') {
            // Host screen came back mid-round: nothing to resume, players keep playing.
            void mod;
          }
          return safeAck(ack, { ok: true, code: room.code, hostId: room.hostId, rejoined: true });
        }
        return safeAck(ack, { ok: false, error: 'That party has ended. Start a new one.' });
      }
      const hostId = randomUUID();
      const code = newCode();
      const room = {
        code,
        hostId,
        hostSocket: null,
        hostConnected: false,
        players: [],
        phase: 'lobby',
        selectedGame: 'racing',
        gameId: null,
        state: null,
        round: 0,
        messages: [],
        sockets: new Map(),
        _timers: new Map(),
        createdAt: Date.now(),
        lastActive: Date.now(),
      };
      rooms.set(code, room);
      bindHostSocket(socket, room);
      pushSystem(room, 'Party started! Share the code so your friends can join.');
      syncRoom(room);
      safeAck(ack, { ok: true, code, hostId });
    } catch (err) {
      console.error('[party:host]', err);
      safeAck(ack, { ok: false, error: 'Could not start the party. Try again.' });
    }
  });

  // Player phone: joins a room with the code, or reconnects to an existing seat.
  socket.on('party:join', (payload = {}, ack) => {
    try {
      const code = String(payload.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (!code) return safeAck(ack, { ok: false, error: 'Type the party code first.' });
      const room = rooms.get(code);
      if (!room) return safeAck(ack, { ok: false, error: `No party with code ${code}. Check the code on the big screen.` });

      // Reconnect to an existing seat.
      if (payload.playerId) {
        const existing = room.players.find((p) => p.id === payload.playerId);
        if (existing) {
          bindSocket(socket, room, existing);
          if (room.phase === 'playing' && room.state?.phase === 'over') finalizeGame(room, room.state);
          else syncRoom(room);
          const mod = room.gameId ? GAME_MODULES[room.gameId] : null;
          if (room.phase === 'playing' && mod?.onRejoin) {
            try {
              mod.onRejoin(room.state, existing.id, makeCtx(room));
              syncRoom(room);
            } catch (err) {
              console.error('[onRejoin]', err);
            }
          }
          return safeAck(ack, { ok: true, code, playerId: existing.id, name: existing.name, rejoined: true });
        }
      }

      if (room.phase === 'playing') {
        return safeAck(ack, { ok: false, error: 'That party is mid-game. Wait for the round to end and try again.' });
      }
      if (room.players.length >= MAX_PLAYERS) {
        return safeAck(ack, { ok: false, error: 'That party is full (10 players max).' });
      }
      const name = uniqueName(room, cleanName(payload.name));
      const player = makePlayer({ name, avatar: payload.avatar, color: payload.color });
      room.players.push(player);
      bindSocket(socket, room, player);
      pushSystem(room, `${player.name} joined the party.`);
      syncRoom(room);
      safeAck(ack, { ok: true, code, playerId: player.id, name: player.name });
    } catch (err) {
      console.error('[party:join]', err);
      safeAck(ack, { ok: false, error: 'Could not join that party. Try again.' });
    }
  });

  socket.on('party:leave', () => {
    leaveSocket(socket);
  });

  socket.on('party:sync', () => {
    const data = socket.data || {};
    const room = rooms.get(data.code);
    if (room) syncRoom(room);
  });

  socket.on('lobby:select', (payload = {}) => {
    const room = hostRoom(socket);
    if (!room || room.phase !== 'lobby') return;
    const gameId = String(payload.gameId ?? '');
    if (!GAME_BY_ID[gameId]) return;
    if (room.selectedGame === gameId) return;
    room.selectedGame = gameId;
    syncRoom(room);
  });

  socket.on('game:start', () => {
    const room = hostRoom(socket);
    if (!room) return;
    if (room.phase !== 'lobby' && room.phase !== 'results') return;
    startGame(room, room.selectedGame);
  });

  socket.on('party:rematch', () => {
    const room = hostRoom(socket);
    if (!room || room.phase !== 'results') return;
    const gameId = room.selectedGame || room.gameId || 'racing';
    startGame(room, gameId);
  });

  socket.on('party:lobby', () => {
    const room = hostRoom(socket);
    if (!room || room.phase !== 'results') return;
    clearRoomTimers(room);
    pruneOffline(room);
    if (rooms.get(room.code) !== room) return;
    room.phase = 'lobby';
    room.state = null;
    room.gameId = null;
    pushSystem(room, 'Back in the lobby. Pick the next game!');
    syncRoom(room);
  });

  socket.on('game:action', (payload = {}) => {
    const seat = playerSeat(socket);
    if (!seat) return;
    const { room, playerId } = seat;
    if (room.phase !== 'playing' || !room.state) return;
    const mod = GAME_MODULES[room.gameId];
    if (!mod) return;
    const action = payload && typeof payload === 'object' ? payload : {};
    try {
      mod.onAction(room.state, playerId, action, makeCtx(room));
    } catch (err) {
      console.error(`[onAction ${room.gameId}:${action.type}]`, err);
      return;
    }
    if (room.state.phase === 'over') {
      finalizeGame(room, room.state);
      return;
    }
    const quiet = action.type === 'input' || action.type === 'move';
    if (!quiet) syncRoom(room);
  });

  socket.on('chat:send', (payload = {}) => {
    const seat = playerSeat(socket);
    if (!seat) return;
    const { room, playerId } = seat;
    const player = room.players.find((p) => p.id === playerId);
    if (!player) return;
    const text = String(payload.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!text) return;
    pushChat(room, player, text);
    syncRoom(room);
  });

  socket.on('disconnect', () => {
    const data = socket.data || {};
    const room = rooms.get(data.code);
    if (!room) return;

    if (data.role === 'host') {
      if (room.hostSocket !== socket.id) return;
      room.hostSocket = null;
      room.hostConnected = false;
      // Players stay in the room. The host screen can rejoin with its saved id.
      if (rooms.get(room.code) === room) syncRoom(room);
      return;
    }

    if (data.role !== 'player' || room.sockets.get(data.playerId) !== socket.id) return;
    room.sockets.delete(data.playerId);
    const player = room.players.find((p) => p.id === data.playerId);
    if (!player) return;
    player.connected = false;

    if (room.phase === 'playing' && room.state) {
      const mod = GAME_MODULES[room.gameId];
      if (mod?.onLeave) {
        try {
          mod.onLeave(room.state, data.playerId, makeCtx(room));
        } catch (err) {
          console.error(`[onLeave ${room.gameId}]`, err);
        }
      }
    }

    if (room.phase === 'playing' && room.state?.phase === 'over') {
      finalizeGame(room, room.state);
    } else {
      syncRoom(room);
    }

    if (room.phase !== 'playing') {
      schedule(room, `prune:${data.playerId}`, 30000, () => {
        const r = rooms.get(room.code);
        if (!r || r.phase === 'playing') return;
        const p = r.players.find((x) => x.id === data.playerId);
        if (p && !p.connected) removePlayer(r, data.playerId);
      });
    }
  });
});

// ---------------------------------------------------------------------------
// Game tick loop + housekeeping
// ---------------------------------------------------------------------------

setInterval(() => {
  for (const room of rooms.values()) {
    if (room.phase !== 'playing' || !room.state) continue;
    const mod = GAME_MODULES[room.gameId];
    if (!mod) continue;
    let changed = false;
    if (mod.onTick) {
      try {
        changed = Boolean(mod.onTick(room.state, TICK_MS / 1000, makeCtx(room)));
      } catch (err) {
        console.error(`[onTick ${room.gameId}]`, err);
      }
    }
    if (room.phase !== 'playing') continue; // a tick may have ended the game via ctx
    if (room.state.phase === 'over') finalizeGame(room, room.state);
    else if (changed) syncRoom(room);
  }
}, TICK_MS).unref?.();

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    const anyOnline = room.hostConnected || room.players.some((p) => p.connected);
    if (!anyOnline && now - room.lastActive > 120000) {
      clearRoomTimers(room);
      rooms.delete(room.code);
      continue;
    }
    if (room.phase === 'results' && room.state?.endedAt && now - room.state.endedAt > 15 * 60 * 1000) {
      clearRoomTimers(room);
      rooms.delete(room.code);
    }
  }
}, 15000).unref?.();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`NOVA PARTY server running on http://localhost:${PORT}`);
});
