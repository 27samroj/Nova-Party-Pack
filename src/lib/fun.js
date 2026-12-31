import { AVATARS, PLAYER_COLORS } from '../../shared/games.js';

export const RANDOM_NAMES = [
  'Sunny', 'Pickles', 'Mochi', 'Biscuit', 'Ziggy', 'Peach', 'Waffles', 'Noodle',
  'Sprout', 'Disco', 'Pebble', 'Taco', 'Bubbles', 'Kiwi', 'Dizzy', 'Pogo',
  'Mango', 'Gizmo', 'Cupcake', 'Fizz', 'Jelly', 'Rocket', 'Sox', 'Panda',
];

export function pickRandom(list, avoid) {
  if (list.length === 0) return undefined;
  if (list.length === 1) return list[0];
  let value = avoid;
  let guard = 0;
  while (value === avoid && guard < 20) {
    value = list[Math.floor(Math.random() * list.length)];
    guard += 1;
  }
  return value;
}

export function randomIdentity(avoid = {}) {
  return {
    name: pickRandom(RANDOM_NAMES, avoid.name),
    avatar: pickRandom(AVATARS, avoid.avatar),
    color: pickRandom(PLAYER_COLORS, avoid.color),
  };
}

export function avatarFor(room, playerId) {
  const p = room?.players?.find((x) => x.id === playerId);
  return p?.avatar || '👾';
}

export function colorFor(room, playerId) {
  const p = room?.players?.find((x) => x.id === playerId);
  return p?.color || '#FF5C9A';
}

export function cleanCode(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}
