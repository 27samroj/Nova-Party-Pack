// Auto-discovers every `src/games/*Game.jsx` (player/phone view) and
// `src/games/*Host.jsx` (big-screen host view) and maps them by static `gameId`.
const playerModules = import.meta.glob('./*Game.jsx', { eager: true });
const hostModules = import.meta.glob('./*Host.jsx', { eager: true });

export const GAME_COMPONENTS = {};

function entry(id) {
  if (!GAME_COMPONENTS[id]) GAME_COMPONENTS[id] = { Player: null, Host: null };
  return GAME_COMPONENTS[id];
}

for (const mod of Object.values(playerModules)) {
  const comp = mod?.default;
  const id = comp?.gameId || mod?.gameId;
  if (comp && id) entry(id).Player = comp;
}

for (const mod of Object.values(hostModules)) {
  const comp = mod?.default;
  const id = comp?.gameId || mod?.gameId;
  if (comp && id) entry(id).Host = comp;
}
