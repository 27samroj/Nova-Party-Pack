// Laser Tag — real-time 3D first-person laser-tag deathmatch.
// Server-authoritative for hits, health, respawns, bots and the clock.
// Each client simulates its own movement locally and streams its position
// with quiet `move` actions (~20 Hz); shooting is resolved here by raycast.
import { randomUUID } from 'crypto';

const BOUNDS = 26.2;
const EYE = 1.7;
const KILLS_TO_WIN = 15;
const DURATION = 90;
const ROUND_TIME = 90;
const BOT_FILL = 4; // bots top the match up to 4 combatants (max 8 humans → 8 combatants)
const RESPAWN_TIME = 2.6;
const HUMAN_DAMAGE = 34;
const BOT_DAMAGE = 26;
const MAX_RANGE = 70;
const TARGET_RADIUS = 0.85;
const FIRE_COOLDOWN = 0.28;
const MAX_FEED = 5;

// Solid pillars — the client keeps an identical list for rendering + collision.
const PILLARS = [
  [-10, -8], [10, -8], [-10, 8], [10, 8],
  [0, 0], [-17, 0], [17, 0], [0, -15], [0, 15],
];

const SPAWNS = [
  [0, -22], [0, 22], [-22, 0], [22, 0],
  [-18, -18], [18, 18], [-18, 18], [18, -18],
];

const BOT_NAMES = ['BOT Vega', 'BOT Rex', 'BOT Nyx', 'BOT Jax'];
const BOT_COLORS = ['#FF5C9A', '#7BC62D', '#FFC83D', '#3FA9FF'];
const BOT_AVATAR = '🤖';
const FALLBACK_COLOR = '#FF5C9A';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const yawToCenter = (x, z) => Math.atan2(x, z);

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function dirFromAngles(yaw, pitch) {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}

/** Ray–sphere intersection. Returns the nearest positive t, or null. */
function raySphere(origin, dir, center, radius) {
  const ox = origin[0] - center[0];
  const oy = origin[1] - center[1];
  const oz = origin[2] - center[2];
  const b = ox * dir[0] + oy * dir[1] + oz * dir[2];
  const c = ox * ox + oy * oy + oz * oz - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  let t = -b - sq;
  if (t < 0) t = -b + sq;
  return t < 0 ? null : t;
}

function pickSpawn(state, self) {
  const scored = SPAWNS.map(([x, z]) => {
    let nearest = 999;
    for (const o of state.combatants) {
      if (o === self || !o.alive) continue;
      const d = Math.hypot(o.x - x, o.z - z);
      if (d < nearest) nearest = d;
    }
    return { x, z, score: nearest + Math.random() * 2 };
  }).sort((a, b) => b.score - a.score);
  return scored[Math.floor(Math.random() * Math.min(3, scored.length))];
}

function respawnCombatant(state, c) {
  const spawn = pickSpawn(state, c);
  c.x = spawn.x;
  c.z = spawn.z;
  c.y = 0;
  c.alive = true;
  c.hp = 100;
  c.respawnIn = 0;
  c.yaw = yawToCenter(c.x, c.z);
  c.pitch = 0;
  c.fireCooldown = 0.6 + Math.random() * 0.3;
  if (c.isBot) {
    c.tx = c.x;
    c.tz = c.z;
    c.think = 0;
  }
}

function endGame(state) {
  if (state.phase === 'over') return;
  state.phase = 'over';
  state.timeLeft = Math.max(0, Math.round(state.timeLeft * 10) / 10);
  const sorted = [...state.combatants].sort(
    (a, b) =>
      b.kills - a.kills ||
      a.deaths - b.deaths ||
      (a.isBot ? 1 : 0) - (b.isBot ? 1 : 0)
  );
  state.results = sorted.map((c) => ({
    playerId: c.id,
    name: c.name,
    color: c.color || FALLBACK_COLOR,
    avatar: c.avatar,
    score: c.kills,
    label: `${c.kills} tag${c.kills === 1 ? '' : 's'}`,
    ...(c.isBot ? { isBot: true } : {}),
  }));
  const top = sorted[0];
  state.headline =
    top && top.kills > 0
      ? `${top.name} wins Laser Tag with ${top.kills} tag${top.kills === 1 ? '' : 's'}!`
      : 'Laser Tag ends with nobody tagged. Rematch?';
}

/** Fire a hitscan shot. Mutates state; returns the victim if one was hit. */
function fireRay(state, shooter, dir, damage) {
  const origin = [shooter.x, shooter.y + EYE, shooter.z];
  let bestT = MAX_RANGE;
  let victim = null;

  for (const c of state.combatants) {
    if (c.id === shooter.id || !c.alive) continue;
    const t = raySphere(origin, dir, [c.x, c.y + 1.05, c.z], TARGET_RADIUS);
    if (t !== null && t > 0 && t < bestT) {
      bestT = t;
      victim = c;
    }
  }

  const end = victim
    ? [origin[0] + dir[0] * bestT, origin[1] + dir[1] * bestT, origin[2] + dir[2] * bestT]
    : [origin[0] + dir[0] * MAX_RANGE, origin[1] + dir[1] * MAX_RANGE, origin[2] + dir[2] * MAX_RANGE];

  if (state.shots.length > 48) state.shots.splice(0, state.shots.length - 48);
  state.shots.push({
    id: randomUUID(),
    ownerId: shooter.id,
    from: origin,
    to: end,
    color: shooter.color || FALLBACK_COLOR,
    ttl: 0.22,
    hit: Boolean(victim),
  });

  if (victim) {
    victim.hp = Math.max(0, victim.hp - damage);
    if (victim.hp <= 0) {
      victim.hp = 0;
      victim.alive = false;
      victim.respawnIn = RESPAWN_TIME;
      victim.deaths += 1;
      shooter.kills += 1;

      state.killFeed.push({
        id: randomUUID(),
        killerId: shooter.id,
        killerName: shooter.name,
        killerColor: shooter.color || FALLBACK_COLOR,
        victimId: victim.id,
        victimName: victim.name,
        victimColor: victim.color || FALLBACK_COLOR,
        ttl: 4.5,
      });
      if (state.killFeed.length > MAX_FEED) {
        state.killFeed.splice(0, state.killFeed.length - MAX_FEED);
      }

      if (shooter.kills >= KILLS_TO_WIN) endGame(state);
    }
  }

  return victim;
}

function pickWaypoint(bot, target) {
  for (let i = 0; i < 14; i += 1) {
    const baseX = target ? target.x : 0;
    const baseZ = target ? target.z : 0;
    const angle = Math.random() * Math.PI * 2;
    const radius = target ? 7 + Math.random() * 8 : 5 + Math.random() * 17;
    const x = clamp(baseX + Math.cos(angle) * radius, -BOUNDS + 1.6, BOUNDS - 1.6);
    const z = clamp(baseZ + Math.sin(angle) * radius, -BOUNDS + 1.6, BOUNDS - 1.6);
    if (PILLARS.some(([px, pz]) => Math.hypot(x - px, z - pz) < 1.3 + 1.4)) continue;
    bot.tx = x;
    bot.tz = z;
    return;
  }
  bot.tx = (Math.random() * 2 - 1) * 17;
  bot.tz = (Math.random() * 2 - 1) * 17;
}

function botTick(state, bot, dt) {
  // Pick a target: nearest alive connected human first, then any alive human.
  let target = null;
  let bestDist = Infinity;
  for (let pass = 0; pass < 2 && !target; pass += 1) {
    for (const c of state.combatants) {
      if (c.isBot || !c.alive) continue;
      if (pass === 0 && c.offline) continue;
      const d = Math.hypot(c.x - bot.x, c.z - bot.z);
      if (d < bestDist) {
        bestDist = d;
        target = c;
      }
    }
  }

  // Waypoint wandering.
  bot.think -= dt;
  let dx = (bot.tx ?? bot.x) - bot.x;
  let dz = (bot.tz ?? bot.z) - bot.z;
  const distToWp = Math.hypot(dx, dz);
  if (distToWp < 1.1 || bot.think <= 0) {
    pickWaypoint(bot, target);
    bot.think = 2.6 + Math.random() * 2.2;
  } else {
    const step = Math.min(distToWp, 5.2 * dt);
    bot.x += (dx / distToWp) * step;
    bot.z += (dz / distToWp) * step;
  }

  // Keep inside the platform and outside the pillars.
  bot.x = clamp(bot.x, -BOUNDS, BOUNDS);
  bot.z = clamp(bot.z, -BOUNDS, BOUNDS);
  for (const [px, pz] of PILLARS) {
    const ox = bot.x - px;
    const oz = bot.z - pz;
    const od = Math.hypot(ox, oz);
    const minD = 1.3 + 0.6;
    if (od < minD) {
      if (od < 1e-4) {
        bot.x = px + minD;
      } else {
        bot.x = px + (ox / od) * minD;
        bot.z = pz + (oz / od) * minD;
      }
      bot.think = 0;
    }
  }
  bot.y = 0;

  // Face the target (or the walking direction) and shoot.
  if (target) {
    const ex = target.x - bot.x;
    const ez = target.z - bot.z;
    const ey = target.y + 1.05 - (bot.y + EYE);
    const horizontal = Math.hypot(ex, ez);
    bot.yaw = Math.atan2(-ex, -ez);
    bot.pitch = clamp(Math.atan2(ey, horizontal), -1.35, 1.35);

    if (bot.fireCooldown <= 0) {
      let ax = ex;
      let ay = target.y + 1.05 - (bot.y + EYE);
      let az = ez;
      const len = Math.hypot(ax, ay, az) || 1;
      ax /= len;
      ay /= len;
      az /= len;
      const spread = 0.09;
      let dir = [
        ax + (Math.random() * 2 - 1) * spread,
        ay + (Math.random() * 2 - 1) * spread,
        az + (Math.random() * 2 - 1) * spread,
      ];
      const l2 = Math.hypot(dir[0], dir[1], dir[2]) || 1;
      dir = [dir[0] / l2, dir[1] / l2, dir[2] / l2];
      bot.fireCooldown = 1.1 + Math.random() * 0.8;
      fireRay(state, bot, dir, BOT_DAMAGE);
    }
  } else {
    dx = (bot.tx ?? bot.x) - bot.x;
    dz = (bot.tz ?? bot.z) - bot.z;
    if (Math.hypot(dx, dz) > 0.2) bot.yaw = Math.atan2(-dx, -dz);
    bot.pitch = 0;
  }
}

export default {
  create(players, ctx) {
    const humans = (players || []).slice(0, 8);
    const spawnOrder = shuffle(SPAWNS);
    const combatants = [];

    humans.forEach((p, i) => {
      const [x, z] = spawnOrder[i % spawnOrder.length];
      combatants.push({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color || FALLBACK_COLOR,
        isBot: false,
        offline: false,
        x,
        y: 0,
        z,
        yaw: yawToCenter(x, z),
        pitch: 0,
        hp: 100,
        alive: true,
        respawnIn: 0,
        kills: 0,
        deaths: 0,
        fireCooldown: 0,
      });
    });

    const botCount = Math.max(0, BOT_FILL - humans.length);
    for (let b = 0; b < botCount; b += 1) {
      const [x, z] = spawnOrder[(humans.length + b) % spawnOrder.length];
      combatants.push({
        id: `bot-${b + 1}`,
        name: BOT_NAMES[b % BOT_NAMES.length],
        avatar: BOT_AVATAR,
        color: BOT_COLORS[b % BOT_COLORS.length],
        isBot: true,
        offline: false,
        x,
        y: 0,
        z,
        yaw: yawToCenter(x, z),
        pitch: 0,
        hp: 100,
        alive: true,
        respawnIn: 0,
        kills: 0,
        deaths: 0,
        fireCooldown: 0.9 + Math.random() * 0.9,
        tx: x,
        tz: z,
        think: 0,
      });
    }

    return {
      type: 'arena',
      phase: 'playing',
      killsToWin: KILLS_TO_WIN,
      duration: DURATION,
      timeLeft: ROUND_TIME,
      combatants,
      shots: [],
      killFeed: [],
    };
  },

  onAction(state, playerId, action) {
    if (!state || state.phase !== 'playing' || !action) return;
    const c = state.combatants.find((x) => x.id === playerId && !x.isBot);
    if (!c) return;

    if (action.type === 'move') {
      if (!c.alive) return;
      const { x, y, z, yaw, pitch } = action;
      if (!isNum(x) || !isNum(y) || !isNum(z) || !isNum(yaw) || !isNum(pitch)) return;
      const nx = clamp(x, -BOUNDS, BOUNDS);
      const nz = clamp(z, -BOUNDS, BOUNDS);
      const ny = clamp(y, 0, 8);
      // Reject teleports: a legitimate update is well under 3 units.
      if (Math.hypot(nx - c.x, nz - c.z) > 3) return;
      c.x = nx;
      c.y = ny;
      c.z = nz;
      c.yaw = yaw;
      c.pitch = clamp(pitch, -1.35, 1.35);
      return;
    }

    if (action.type === 'shoot') {
      if (!c.alive || c.fireCooldown > 0) return;
      c.fireCooldown = FIRE_COOLDOWN;
      const dir = dirFromAngles(c.yaw, c.pitch);
      fireRay(state, c, dir, HUMAN_DAMAGE);
    }
  },

  onTick(state, dt) {
    if (!state || state.phase !== 'playing') return false;

    state.timeLeft = Math.max(0, state.timeLeft - dt);

    for (const c of state.combatants) {
      if (c.fireCooldown > 0) c.fireCooldown = Math.max(0, c.fireCooldown - dt);
      if (!c.alive) {
        c.respawnIn = Math.max(0, c.respawnIn - dt);
        if (c.respawnIn <= 0) respawnCombatant(state, c);
      }
    }

    for (let i = state.shots.length - 1; i >= 0; i -= 1) {
      state.shots[i].ttl -= dt;
      if (state.shots[i].ttl <= 0) state.shots.splice(i, 1);
    }
    for (let i = state.killFeed.length - 1; i >= 0; i -= 1) {
      state.killFeed[i].ttl -= dt;
      if (state.killFeed[i].ttl <= 0) state.killFeed.splice(i, 1);
    }

    for (const bot of state.combatants) {
      if (state.phase !== 'playing') break;
      if (!bot.isBot || !bot.alive) continue;
      botTick(state, bot, dt);
    }

    if (state.phase === 'playing' && state.timeLeft <= 0) endGame(state);
    return true;
  },

  onLeave(state, playerId) {
    if (!state) return;
    const c = state.combatants.find((x) => x.id === playerId && !x.isBot);
    if (c) c.offline = true;
  },

  onRejoin(state, playerId) {
    if (!state) return;
    const c = state.combatants.find((x) => x.id === playerId && !x.isBot);
    if (c) c.offline = false;
  },

  view(state, playerId) {
    // Public data only (positions, health, tags, shots) — safe for the host screen too.
    return { ...state, youId: playerId || null, viewerId: playerId || null };
  },
};
