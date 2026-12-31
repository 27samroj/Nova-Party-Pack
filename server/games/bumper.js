// Bumper Bash — a sumo-style bumper ring for 2–8 players.
// Everyone rolls around a round ring. Ram your friends to bounce them off the
// edge. The ring starts shrinking after 12 s and keeps closing in. Last
// player in the ring wins.

const DURATION = 120;
const RING_START = 10;
const RING_MIN = 3.2;
const SHRINK_START = 12;
const SHRINK_END = 45;
const BALL_R = 0.58;
const ACCEL = 14;
const MAX_SPEED = 11;
const DRAG = 0.8;
const RESTITUTION = 1.3;
const SPAWN_R = RING_START - 3.4;
const EDGE_MARGIN = 0.15;
const FALLEN_PLACEHOLDER = 999;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function ringAt(elapsed) {
  const t = clamp((elapsed - SHRINK_START) / (SHRINK_END - SHRINK_START), 0, 1);
  return RING_START - (RING_START - RING_MIN) * t;
}

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function distFromCenter(p) {
  return Math.hypot(p.x, p.y);
}

function endGame(state, timedOut = false) {
  if (state.phase === 'over') return;
  // Anyone still alive gets a place: closest to the middle is first.
  const alive = state.players.filter((p) => p.alive).sort((a, b) => distFromCenter(a) - distFromCenter(b));
  alive.forEach((p, i) => {
    p.place = i + 1;
  });
  for (const p of state.players) {
    if (!Number.isFinite(p.place) || p.place <= 0) p.place = state.players.length;
    p.alive = false;
  }
  const sorted = [...state.players].sort(
    (a, b) => a.place - b.place || (b.outAt ?? 0) - (a.outAt ?? 0)
  );
  const n = state.players.length;
  state.phase = 'over';
  state.timeLeft = Math.max(0, state.timeLeft);
  state.results = sorted.map((p) => ({
    playerId: p.id,
    name: p.name,
    color: p.color,
    avatar: p.avatar,
    score: Math.max(1, n - p.place + 1),
    label: p.place === 1 ? (timedOut ? 'Closest to the middle!' : 'Last one standing!') : `${ordinal(p.place)} place`,
  }));
  const top = sorted[0];
  if (top) {
    state.headline = timedOut
      ? `${top.name} holds the middle when the buzzer sounds and wins the ring!`
      : `${top.name} bounces the whole crew out and takes the ring!`;
  } else {
    state.headline = 'Bumper Bash ends with an empty ring!';
  }
}

export default {
  create(players) {
    const list = (players || []).filter((p) => p && p.id);
    const n = list.length;
    const spin = Math.random() * Math.PI * 2;
    return {
      type: 'bumper',
      phase: 'playing',
      duration: DURATION,
      timeLeft: DURATION,
      elapsed: 0,
      ringStart: RING_START,
      ringMin: RING_MIN,
      ringRadius: RING_START,
      lastBump: null,
      offline: {},
      players: list.map((p, i) => {
        // Slightly uneven spacing keeps two-player rounds from locking into a
        // perfect head-on loop at the centre.
        const angle = spin + (i / Math.max(1, n)) * Math.PI * 2 + (Math.random() - 0.5) * 1.1;
        const spawnR = SPAWN_R - Math.random() * 1.0;
        return {
          id: p.id,
          name: p.name || 'Player',
          avatar: p.avatar || '👾',
          color: p.color || '#F2545B',
          x: Math.cos(angle) * spawnR,
          y: Math.sin(angle) * spawnR,
          vx: 0,
          vy: 0,
          input: { x: 0, y: 0 },
          radius: BALL_R,
          alive: true,
          place: FALLEN_PLACEHOLDER,
          outAt: null,
          hitAt: -99,
          offline: false,
        };
      }),
    };
  },

  onAction(state, playerId, action) {
    if (!state || state.phase !== 'playing' || !action || action.type !== 'move') return;
    const p = state.players.find((x) => x.id === playerId);
    if (!p || !p.alive) return;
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
    p.input = { x, y };
  },

  onTick(state, dt) {
    if (!state || state.phase !== 'playing') return false;
    const step = Math.min(0.25, Math.max(0, Number(dt) || 0));
    if (step <= 0) return false;

    state.elapsed += step;
    state.timeLeft = Math.max(0, state.timeLeft - step);
    state.ringRadius = ringAt(state.elapsed);

    const alivePlayers = () => state.players.filter((p) => p.alive);

    // 1. Accelerate + drag + move.
    for (const p of state.players) {
      if (!p.alive) continue;
      const ix = p.input?.x || 0;
      const iy = p.input?.y || 0;
      p.vx += ix * ACCEL * step;
      p.vy += iy * ACCEL * step;
      // Drag (exponential so it stays stable for any dt).
      const damping = Math.exp(-DRAG * step);
      p.vx *= damping;
      p.vy *= damping;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > MAX_SPEED) {
        p.vx = (p.vx / speed) * MAX_SPEED;
        p.vy = (p.vy / speed) * MAX_SPEED;
      }
      p.x += p.vx * step;
      p.y += p.vy * step;
    }

    // 2. Ball-vs-ball bumps (equal mass, bouncy).
    const alive = alivePlayers();
    const minD = BALL_R * 2;
    for (let i = 0; i < alive.length; i += 1) {
      for (let j = i + 1; j < alive.length; j += 1) {
        const a = alive[i];
        const b = alive[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= minD) continue;
        if (d < 1e-6) {
          // Perfectly stacked balls: push along a fixed diagonal.
          dx = 1;
          dy = 0;
          d = 1;
        }
        const nx = dx / d;
        const ny = dy / d;
        // Separate so they do not stick together.
        const overlap = minD - d;
        a.x -= nx * overlap * 0.5;
        a.y -= ny * overlap * 0.5;
        b.x += nx * overlap * 0.5;
        b.y += ny * overlap * 0.5;
        // Bounce along the normal if they are moving toward each other.
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rv < 0) {
          const jimp = (-(1 + RESTITUTION) * rv) / 2;
          a.vx -= jimp * nx;
          a.vy -= jimp * ny;
          b.vx += jimp * nx;
          b.vy += jimp * ny;
          // A little sideways swirl on every bump keeps collisions lively and
          // stops two players from locking into a perfect head-on loop.
          const power = Math.abs(rv);
          const swirl = (Math.random() * 2 - 1) * Math.min(7.5, power * 0.4);
          a.vx += -ny * swirl;
          a.vy += nx * swirl;
          b.vx -= -ny * swirl;
          b.vy -= nx * swirl;
          if (power > 1.2) {
            a.hitAt = state.elapsed;
            b.hitAt = state.elapsed;
            state.lastBump = {
              x: (a.x + b.x) / 2,
              y: (a.y + b.y) / 2,
              at: state.elapsed,
              power: Math.min(1, power / 12),
            };
          }
        }
      }
    }

    // 3. Falling out of the ring.
    const ring = state.ringRadius;
    for (const p of alivePlayers()) {
      const d = distFromCenter(p);
      if (d > ring + EDGE_MARGIN) {
        p.alive = false;
        p.outAt = state.elapsed;
        const stillAlive = state.players.filter((q) => q.alive).length;
        p.place = stillAlive + 1;
        p.vx = 0;
        p.vy = 0;
        p.input = { x: 0, y: 0 };
        // A little outward drift so the host animation looks like a fall.
        if (d > 0) {
          p.fallX = p.x / d;
          p.fallY = p.y / d;
        }
      }
    }

    // 4. End conditions.
    const aliveNow = alivePlayers().length;
    if (aliveNow <= 1 || state.timeLeft <= 0) {
      endGame(state, aliveNow > 1);
      return true;
    }
    return true;
  },

  onLeave(state, playerId) {
    if (!state) return;
    state.offline = state.offline || {};
    state.offline[playerId] = true;
    const p = state.players.find((x) => x.id === playerId);
    if (p) {
      p.offline = true;
      p.input = { x: 0, y: 0 };
    }
  },

  onRejoin(state, playerId) {
    if (!state) return;
    if (state.offline) delete state.offline[playerId];
    const p = state.players.find((x) => x.id === playerId);
    if (p) p.offline = false;
  },

  view(state, playerId) {
    if (!state) return null;
    return {
      type: 'bumper',
      phase: state.phase,
      duration: state.duration,
      timeLeft: state.timeLeft,
      elapsed: state.elapsed,
      ringStart: state.ringStart,
      ringMin: state.ringMin,
      ringRadius: state.ringRadius,
      lastBump: state.lastBump ? { ...state.lastBump } : null,
      viewerId: playerId ?? null,
      players: state.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        radius: p.radius,
        alive: p.alive,
        place: p.place === FALLEN_PLACEHOLDER ? null : p.place,
        offline: Boolean(p.offline),
        hitAt: p.hitAt,
      })),
      ...(state.phase === 'over' ? { results: state.results, headline: state.headline } : {}),
    };
  },
};
