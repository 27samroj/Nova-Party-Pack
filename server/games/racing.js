// TURBO DASH — server-authoritative 3D kart race. One race, one lap.
// Cars live in track space: t = distance along the lap (0..RACE_LAPS), u = lane (-1..1).

import { LAP_LENGTH, RACE_LAPS, formatRaceTime } from '../../shared/racing.js';

const COUNTDOWN = 3.1;
const RACE_TIME_LIMIT = 100;
const MAX_SPEED = 455;
const BOOST_SPEED = 610;
const ACCEL = 265;
const BRAKE = 420;
const DRAG = 0.58;
const STEER_RATE = 1.62;
const BOOST_DRAIN = 0.34;
const BOOST_REFILL = 0.15;
const PAD_BOOST = 0.5;
const CONE_SLOW = 0.58;
const CONE_STUN = 0.6;

const HUMAN_LANES = [-0.4, 0.4, -0.15, 0.15, -0.6, 0.6];
const BOT_NAMES = ['BOT Vega', 'BOT Rex', 'BOT Nyx', 'BOT Jax'];
const BOT_COLORS = ['#FF5C9A', '#7BC62D', '#F5A623', '#3FA9FF'];
const BOT_SKILLS = [0.9, 0.935, 0.965, 0.995];

const ITEMS = [
  // boost pads
  { kind: 'boost', t: 0.12, u: 0.35 },
  { kind: 'boost', t: 0.3, u: -0.4 },
  { kind: 'boost', t: 0.52, u: 0.0 },
  { kind: 'boost', t: 0.7, u: 0.48 },
  { kind: 'boost', t: 0.9, u: -0.3 },
  // cones
  { kind: 'cone', t: 0.06, u: -0.45 },
  { kind: 'cone', t: 0.2, u: 0.55 },
  { kind: 'cone', t: 0.38, u: 0.15 },
  { kind: 'cone', t: 0.46, u: -0.55 },
  { kind: 'cone', t: 0.62, u: -0.1 },
  { kind: 'cone', t: 0.8, u: 0.3 },
  { kind: 'cone', t: 0.86, u: -0.65 },
].map((item, i) => ({ ...item, id: i, kind: item.kind }));

const ZERO_INPUT = { throttle: 0, steer: 0, boost: false };

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function wrapDist(a, b) {
  const d = Math.abs((((a - b) % 1) + 1) % 1);
  return Math.min(d, 1 - d);
}

function makeCar(player, index, isBot) {
  return {
    id: player.id,
    name: player.name,
    avatar: player.avatar,
    color: player.color,
    isBot,
    u: isBot ? HUMAN_LANES[index % HUMAN_LANES.length] * 0.8 + 0.1 : HUMAN_LANES[index % HUMAN_LANES.length],
    t: -index * 0.0045,
    speed: 0,
    boost: 1,
    boosting: false,
    lap: 1,
    finished: false,
    finishTime: null,
    finishOrder: 0,
    stun: 0,
    padCooldown: 0,
    hitCooldown: 0,
    offline: false,
    input: { ...ZERO_INPUT },
    skill: isBot ? BOT_SKILLS[index % BOT_SKILLS.length] : 1,
    botSeed: index * 1.7 + 0.4,
    botBoost: false,
  };
}

function endGame(state) {
  if (state.phase === 'over') return;
  state.phase = 'over';
  const sorted = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishOrder || 99) - (b.finishOrder || 99);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.t - a.t;
  });
  state.results = sorted.map((c) => {
    const progress = c.finished ? RACE_LAPS : Math.max(0, c.t);
    return {
      playerId: c.id,
      name: c.name,
      color: c.color,
      avatar: c.avatar,
      score: Math.max(1, Math.round(progress * 100)),
      label: c.finished ? `Finished · ${formatRaceTime(c.finishTime)}` : 'Did not finish',
      isBot: c.isBot || undefined,
    };
  });
  const top = sorted[0];
  if (!top) {
    state.headline = 'Turbo Dash ends before anyone takes the flag!';
  } else if (top.finished) {
    state.headline = `${top.name} takes the checkered flag in ${formatRaceTime(top.finishTime)}!`;
  } else {
    state.headline = `${top.name} leads when the flag drops!`;
  }
}

function updateBot(state, car, dt) {
  if (car.finished) return;
  let targetU = Math.sin(state.raceTime * 0.42 + car.botSeed) * 0.5;
  const laneNow = ((car.t % 1) + 1) % 1;
  for (const item of ITEMS) {
    if (item.kind !== 'cone') continue;
    const ahead = ((item.t - laneNow) % 1 + 1) % 1;
    if (ahead < 0.05 && Math.abs(car.u - item.u) < 0.34) {
      targetU = item.u > 0 ? item.u - 0.6 : item.u + 0.6;
    }
  }
  targetU = clamp(targetU, -0.86, 0.86);
  const steer = clamp((targetU - car.u) * 5.5, -1, 1);
  const wantBoost = car.botBoost ? car.boost > 0.12 : car.boost > 0.58;
  car.botBoost = wantBoost;
  car.input = { throttle: 1, steer, boost: wantBoost };
}

function simulateCar(state, car, dt) {
  if (car.finished) return;
  const input = car.offline || !car.isBot ? car.input : car.input;
  const rawThrottle = car.offline ? 0 : clamp(Number(input?.throttle) || 0, -1, 1);
  const rawSteer = car.offline ? 0 : clamp(Number(input?.steer) || 0, -1, 1);
  const throttle = rawThrottle > 0 ? 1 : rawThrottle < 0 ? -1 : 0;
  const steer = clamp(rawSteer, -1, 1);

  const skill = car.skill || 1;
  const wantBoost = Boolean(input?.boost) && throttle > 0 && car.boost > 0.02 && !car.offline;
  car.boosting = wantBoost;

  const offroad = Math.abs(car.u) > 0.82;
  let maxSpeed = (wantBoost ? BOOST_SPEED : MAX_SPEED) * skill;
  if (offroad) maxSpeed *= 0.62;

  if (throttle > 0) {
    car.speed += ACCEL * skill * (wantBoost ? 1.85 : 1) * throttle * (offroad ? 0.55 : 1) * dt;
  } else if (throttle < 0) {
    car.speed += BRAKE * throttle * dt;
  }
  car.speed -= DRAG * car.speed * (offroad ? 1.6 : 1) * dt;

  if (car.padCooldown > 0) car.padCooldown = Math.max(0, car.padCooldown - dt);
  if (car.hitCooldown > 0) car.hitCooldown = Math.max(0, car.hitCooldown - dt);
  if (car.stun > 0) car.stun = Math.max(0, car.stun - dt);

  if (car.speed < 0) car.speed = 0;
  if (car.speed > maxSpeed) car.speed = Math.max(maxSpeed, car.speed - 620 * dt);

  // Steering scales with speed so a parked car cannot slide sideways.
  const grip = 0.3 + 0.7 * Math.min(1, car.speed / 200);
  car.u += steer * STEER_RATE * grip * dt * (car.stun > 0 ? 0.45 : 1);
  if (car.u > 1) {
    car.u = 1;
    if (steer > 0) car.speed *= 0.985;
  } else if (car.u < -1) {
    car.u = -1;
    if (steer < 0) car.speed *= 0.985;
  }

  if (wantBoost) car.boost = Math.max(0, car.boost - BOOST_DRAIN * dt);
  else car.boost = Math.min(1, car.boost + BOOST_REFILL * dt);

  car.t += (car.speed * dt) / LAP_LENGTH;
  car.lap = clamp(Math.floor(Math.max(0, car.t)) + 1, 1, RACE_LAPS);

  // Track items (pads and cones) are checked by wrapped track distance.
  for (const item of ITEMS) {
    if (item.kind === 'boost') {
      if (car.padCooldown > 0) continue;
      if (wrapDist(car.t, item.t) < 0.0095 && Math.abs(car.u - item.u) < 0.22) {
        car.boost = Math.min(1, car.boost + PAD_BOOST);
        car.padCooldown = 2;
      }
    } else {
      if (car.hitCooldown > 0) continue;
      if (wrapDist(car.t, item.t) < 0.0085 && Math.abs(car.u - item.u) < 0.17) {
        car.speed *= CONE_SLOW;
        car.stun = CONE_STUN;
        car.hitCooldown = 1.6;
      }
    }
  }

  if (car.t >= RACE_LAPS) {
    car.t = RACE_LAPS;
    car.finished = true;
    car.finishTime = state.raceTime;
    state.finishCount += 1;
    car.finishOrder = state.finishCount;
    car.speed = 0;
    car.boosting = false;
    car.lap = RACE_LAPS;
    car.lapDone = RACE_LAPS;
  }
}

export default {
  create(players) {
    const humanCars = players.map((p, i) => makeCar(p, i, false));
    const botCount = Math.max(0, 4 - players.length);
    const botCars = [];
    for (let i = 0; i < botCount; i += 1) {
      botCars.push(
        makeCar(
          {
            id: `bot-${i + 1}`,
            name: BOT_NAMES[i % BOT_NAMES.length],
            avatar: '🤖',
            color: BOT_COLORS[i % BOT_COLORS.length],
          },
          100 + i,
          true
        )
      );
    }
    // Spread the starting grid: humans first, then bots.
    const cars = [...humanCars, ...botCars];
    cars.forEach((car, i) => {
      car.gridIndex = i;
    });
    // Assign unique-ish lanes by grid slot.
    cars.forEach((car, i) => {
      if (!car.isBot) car.u = HUMAN_LANES[i % HUMAN_LANES.length];
    });

    return {
      type: 'racing',
      phase: 'countdown',
      countdown: COUNTDOWN,
      raceTime: 0,
      timeLimit: RACE_TIME_LIMIT,
      laps: RACE_LAPS,
      finishCount: 0,
      items: ITEMS.map((it) => ({ ...it })),
      cars,
      offline: {},
    };
  },

  onAction(state, playerId, action) {
    if (action.type !== 'input') return;
    const car = state.cars.find((c) => c.id === playerId && !c.isBot);
    if (!car || car.finished) return;
    const throttle = Math.sign(Number(action.throttle) || 0);
    let steer = Number(action.steer) || 0;
    if (!Number.isFinite(steer)) steer = 0;
    car.input = {
      throttle: clamp(throttle, -1, 1),
      steer: clamp(steer, -1, 1),
      boost: Boolean(action.boost),
    };
  },

  onTick(state, dt) {
    if (state.phase === 'over') return false;

    if (state.phase === 'countdown') {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.countdown = 0;
        state.phase = 'racing';
        state.raceTime = 0;
      }
      return true;
    }

    state.raceTime += dt;

    for (const car of state.cars) {
      if (car.isBot) updateBot(state, car, dt);
      simulateCar(state, car, dt);
    }

    const onlineHumans = state.cars.filter((c) => !c.isBot && !c.offline);
    const allHumansFinished = onlineHumans.length > 0 && onlineHumans.every((c) => c.finished);
    const nobodyOnline = onlineHumans.length === 0 && state.raceTime > 8;
    if (allHumansFinished || nobodyOnline || state.raceTime >= RACE_TIME_LIMIT) {
      endGame(state);
      return true;
    }
    return true;
  },

  onLeave(state, playerId) {
    const car = state.cars.find((c) => c.id === playerId && !c.isBot);
    if (!car) return;
    car.offline = true;
    car.input = { ...ZERO_INPUT };
    state.offline[playerId] = true;
  },

  onRejoin(state, playerId) {
    const car = state.cars.find((c) => c.id === playerId && !c.isBot);
    delete state.offline[playerId];
    if (car) {
      car.offline = false;
      car.input = { ...ZERO_INPUT };
    }
  },

  view(state, playerId) {
    return {
      type: 'racing',
      phase: state.phase,
      countdown: state.countdown,
      raceTime: state.raceTime,
      timeLimit: state.timeLimit,
      laps: state.laps,
      items: state.items,
      viewerId: playerId,
      ...(state.phase === 'over' ? { results: state.results, headline: state.headline } : {}),
      cars: state.cars.map((c) => ({
        id: c.id,
        name: c.name,
        avatar: c.avatar,
        color: c.color,
        isBot: c.isBot,
        u: c.u,
        t: c.t,
        speed: c.speed,
        boost: c.boost,
        boosting: c.boosting,
        lap: c.lap,
        finished: c.finished,
        finishTime: c.finishTime,
        finishOrder: c.finishOrder,
        stun: c.stun,
        offline: c.offline,
      })),
    };
  },
};
