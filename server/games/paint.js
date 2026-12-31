// Paint Party — turf battle for 2–8 players.
// Players roll around a blank 30×18 floor and cover tiles in their own colour.
// Most tiles when the 50-second clock runs out wins.
// Server-authoritative, 30 Hz. `move` is a quiet action: the tick broadcasts.

const COLS = 30;
const ROWS = 18;
const DURATION = 50;
const SPEED = 7.2; // cells per second
const BRUSH = 1.6; // paint radius in cells
const BRUSH_SQ = BRUSH * BRUSH;
const EDGE = 0.4; // keep blobs inside the floor
const MAX_STEP = 0.2;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function endGame(state) {
  if (state.phase === 'over') return;
  state.phase = 'over';
  state.timeLeft = 0;

  const order = [...state.players].sort((a, b) => b.tiles - a.tiles || a.slot - b.slot);
  state.results = order.map((p) => ({
    playerId: p.id,
    name: p.name,
    color: p.color,
    avatar: p.avatar,
    score: p.tiles,
    label: `${p.tiles} tile${p.tiles === 1 ? '' : 's'}`,
  }));

  const top = order[0];
  if (!top || top.tiles === 0) {
    state.headline = 'Not a single tile got painted. Bold strategy!';
    return;
  }
  const tied = order.filter((p) => p.tiles === top.tiles);
  if (tied.length > 1) {
    const names = tied.slice(0, 3).map((p) => p.name);
    const list = names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    state.headline = `${list} share the paint crown with ${top.tiles} tiles each!`;
  } else {
    state.headline = `${top.name} splats the floor and wins with ${top.tiles} tiles!`;
  }
}

/** Paint every tile whose centre is within BRUSH of the player. */
function paintAt(state, player) {
  const minC = Math.max(0, Math.floor(player.x - BRUSH));
  const maxC = Math.min(state.cols - 1, Math.floor(player.x + BRUSH));
  const minR = Math.max(0, Math.floor(player.y - BRUSH));
  const maxR = Math.min(state.rows - 1, Math.floor(player.y + BRUSH));

  for (let r = minR; r <= maxR; r += 1) {
    const cy = r + 0.5;
    const dy = cy - player.y;
    for (let c = minC; c <= maxC; c += 1) {
      const dx = c + 0.5 - player.x;
      if (dx * dx + dy * dy > BRUSH_SQ) continue;
      const idx = r * state.cols + c;
      const owner = state.grid[idx];
      if (owner === player.slot) continue;
      if (owner !== 0) {
        const prev = state.players[owner - 1];
        if (prev) prev.tiles = Math.max(0, prev.tiles - 1);
      }
      state.grid[idx] = player.slot;
      player.tiles += 1;
    }
  }
}

function spawnPoint(index, count) {
  const cx = COLS / 2;
  const cy = ROWS / 2;
  if (count <= 1) return { x: cx, y: cy };
  // Ellipse around the middle so every player starts with room to move.
  const rx = Math.min(7.5, COLS * 0.24);
  const ry = Math.min(5, ROWS * 0.27);
  const angle = -Math.PI / 2 + (index * Math.PI * 2) / count;
  return {
    x: clamp(cx + Math.cos(angle) * rx, 1.4, COLS - 1.4),
    y: clamp(cy + Math.sin(angle) * ry, 1.4, ROWS - 1.4),
  };
}

export default {
  create(players) {
    const roster = (players || []).filter((p) => p && p.id);
    const cols = COLS;
    const rows = ROWS;
    const list = roster.map((p, i) => {
      const pos = spawnPoint(i, roster.length);
      return {
        id: p.id,
        name: p.name || 'Player',
        avatar: p.avatar || '👾',
        color: p.color || '#FF5C9A',
        slot: i + 1,
        x: pos.x,
        y: pos.y,
        input: { x: 0, y: 0 },
        offline: false,
        tiles: 0,
      };
    });

    const state = {
      type: 'paint',
      phase: 'playing',
      timeLeft: DURATION,
      duration: DURATION,
      cols,
      rows,
      grid: new Array(cols * rows).fill(0),
      players: list,
      playerCount: list.length,
      results: null,
      headline: null,
    };

    // Give everyone a little starting splat so the floor is alive from frame one.
    for (const p of state.players) paintAt(state, p);
    return state;
  },

  onAction(state, playerId, action) {
    if (!state || state.phase !== 'playing' || !action || action.type !== 'move') return;
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return;
    let x = Number(action.x);
    let y = Number(action.y);
    if (!Number.isFinite(x)) x = 0;
    if (!Number.isFinite(y)) y = 0;
    x = clamp(x, -1, 1);
    y = clamp(y, -1, 1);
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    player.input = { x, y };
  },

  onTick(state, dt) {
    if (!state || state.phase !== 'playing') return false;
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, MAX_STEP) : 0;
    state.timeLeft = Math.max(0, state.timeLeft - step);

    const minX = Math.min(EDGE, state.cols / 2);
    const maxX = Math.max(state.cols - EDGE, state.cols / 2);
    const minY = Math.min(EDGE, state.rows / 2);
    const maxY = Math.max(state.rows - EDGE, state.rows / 2);

    for (const p of state.players) {
      if (p.offline) continue;
      const ix = clamp(Number(p.input?.x) || 0, -1, 1);
      const iy = clamp(Number(p.input?.y) || 0, -1, 1);
      if (ix !== 0 || iy !== 0) {
        p.x = clamp(p.x + ix * SPEED * step, minX, maxX);
        p.y = clamp(p.y + iy * SPEED * step, minY, maxY);
      }
      paintAt(state, p);
    }

    const anyoneOnline = state.players.some((p) => !p.offline);
    if (state.timeLeft <= 0 || !anyoneOnline) {
      endGame(state);
      return true;
    }
    return true;
  },

  onLeave(state, playerId) {
    if (!state) return;
    const p = state.players.find((x) => x.id === playerId);
    if (!p) return;
    p.offline = true;
    p.input = { x: 0, y: 0 };
  },

  onRejoin(state, playerId) {
    if (!state) return;
    const p = state.players.find((x) => x.id === playerId);
    if (!p) return;
    p.offline = false;
    p.input = { x: 0, y: 0 };
  },

  view(state, playerId) {
    if (!state) return null;
    const out = {
      type: 'paint',
      phase: state.phase,
      timeLeft: state.timeLeft,
      duration: state.duration,
      cols: state.cols,
      rows: state.rows,
      grid: state.grid.slice(),
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        slot: p.slot,
        x: Math.round(p.x * 100) / 100,
        y: Math.round(p.y * 100) / 100,
        tiles: p.tiles,
        offline: Boolean(p.offline),
      })),
      playerCount: state.playerCount,
      viewerId: playerId ?? null,
    };
    if (state.phase === 'over') {
      out.results = (state.results || []).map((r) => ({ ...r }));
      out.headline = state.headline || '';
    }
    return out;
  },
};
