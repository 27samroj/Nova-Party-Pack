// Shared track geometry for Turbo Dash. Used by the server (lap length) and the client (3D rendering).
// One lap = one race to the checkered flag.

export const RACE_LAPS = 1;
export const TRACK_HALF_WIDTH = 152;
export const TRACK_TAU = Math.PI * 2;

/** Centreline point at normalised track position t (0..1, wraps for any t). */
export function centerAt(t) {
  const a = TRACK_TAU * t;
  const r = 980 + 170 * Math.sin(2 * a + 0.6) + 85 * Math.sin(3 * a + 1.3);
  return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.86 };
}

/** Position, tangent, left normal and heading angle at track position t. */
export function frameAt(t) {
  const eps = 0.0007;
  const c = centerAt(t);
  const a = centerAt(t - eps);
  const b = centerAt(t + eps);
  let tx = b.x - a.x;
  let ty = b.y - a.y;
  const len = Math.hypot(tx, ty) || 1;
  tx /= len;
  ty /= len;
  return { x: c.x, y: c.y, tx, ty, nx: -ty, ny: tx, heading: Math.atan2(ty, tx) };
}

/** World position of a car at (t, u) where u is lane offset in [-1, 1]. */
export function trackToWorld(t, u) {
  const f = frameAt(t);
  return { x: f.x + f.nx * u * TRACK_HALF_WIDTH, y: f.y + f.ny * u * TRACK_HALF_WIDTH };
}

function computeLapLength() {
  const N = 1440;
  let total = 0;
  let prev = centerAt(0);
  for (let i = 1; i <= N; i += 1) {
    const p = centerAt(i / N);
    total += Math.hypot(p.x - prev.x, p.y - prev.y);
    prev = p;
  }
  return total;
}

export const LAP_LENGTH = computeLapLength();

/** Compact time string: 0:31.4 */
export function formatRaceTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '--';
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const tenth = Math.floor((s * 10) % 10);
  return `${m}:${String(sec).padStart(2, '0')}.${tenth}`;
}
