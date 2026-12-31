# NOVA PARTY — game module contract

This is the exact interface between the room server, a game's server module, and its two client
views. Read [`DESIGN_GUIDE.md`](DESIGN_GUIDE.md) first for the colours, type, shared classes and copy
rules.

## The host / phone split

- The **host screen** (laptop or TV) is not a player. It never sends game actions. It receives the
  room with `isHostView: true`, `me: null`, and `gameState = view(state, null, room)` — the public
  "big screen" view.
- **Players** join from phones. Each phone receives the room with `isHostView: false`, its own `me`,
  and `gameState = view(state, playerId, room)` — the per‑player view with secrets kept safe.
- Every game therefore ships **two** components: a phone controller and a host show.

## Files each game owns

| Server module | Phone component | Big‑screen component | Client CSS |
| --- | --- | --- | --- |
| `server/games/<id>.js` | `src/games/<Name>Game.jsx` | `src/games/<Name>Host.jsx` | `src/games/<name>.css` |

Shared files (`server/index.js`, `server/games/index.js`, `src/App.jsx`, `src/screens/*`,
`src/styles.css`, `src/game-shared.css`, `src/games/registry.js`, `shared/games.js`, `package.json`)
are maintained by the lead. Do not edit them as part of a game; report problems instead.

## Server module — `server/games/<id>.js`

Default-export an object:

```js
export default {
  create(players, ctx) { /* return initial state */ },
  onAction(state, playerId, action, ctx) { /* mutate state; validate everything */ },
  onTick(state, dt, ctx) { /* optional; return true when clients must receive a sync */ },
  onLeave(state, playerId, ctx) { /* optional; player disconnected or left */ },
  onRejoin(state, playerId, ctx) { /* optional; player reconnected */ },
  view(state, playerId, room) { /* optional; return a per-viewer copy for the wire (playerId is null for the host) */ },
};
```

### Inputs

- `players`: array of `{ id, name, avatar, color }` — the connected players at start, in join order.
  There is no host in this list.
- `ctx`: `{ room, code, now(), notice(playerId, text, kind), system(text), players() }`.
  - `ctx.notice(playerId, 'text', 'error' | 'info')` sends a toast to one player only.
  - `ctx.system('text')` posts a system line to the room feed.
  - Do **not** mutate `ctx.room`.
  - `ctx.now()` is `Date.now()` (ms). Prefer tick-counted timers stored in state.

### State rules

- The state object must be plain JSON (no functions, `Map`, `Set`, class instances, cycles).
- Include `type: '<id>'`. The server adds `phase: 'playing'` and `type` if missing.
- Keep snapshots small. Action games (30 Hz) should stay well under 20 KB; turn games much smaller.
- `view(state, playerId, room)` is called for **every viewer on every sync**: once per player with
  their id, and once for the host with `playerId === null`. It MUST return a fresh object with
  secrets removed for that viewer and never mutate `state`.
  - Player view (`playerId` set): may include `you` (or `my*`) fields and `viewerId: playerId`.
  - Host view (`playerId === null`): only what may be shown on a TV. Never leak: the sketch word or
    the drawing word list, quiz answer keys before the reveal, poker hole cards, UNO hands, other
    players' secret picks, imposter word/role. `you` is `{ role: 'host' }` or omitted; `viewerId`
    is `null`; player `choice`/`answer` fields are hidden until a reveal.
  - If your game has no secrets, you can still provide `view` to keep the `viewerId`/`you`
    convention (see `server/games/trivia.js` for a compact example).
- Do not use `setTimeout`/`setInterval` in modules. Timers belong in state and count down in `onTick`.

### Ending a game

When the game is decided (inside `onAction` or `onTick`):

```js
state.phase = 'over';
state.results = [
  // best first
  { playerId: 'p-id', name: 'Nova', color: '#FF5C9A', avatar: '👾', score: 12, label: '12 tags' },
  // bots have ids that are not room players; the server tags them as BOT and gives no party points
  { playerId: 'bot-1', name: 'BOT Rex', color: '#3FA9FF', avatar: '🤖', score: 5, label: '5 tags' },
];
state.headline = 'Nova wins with 12 tags!'; // shown as the big results title
```

After `phase = 'over'`, the server freezes the game, awards party points, stores the state and shows
the shared results screen on the host and on every phone. Do not set `phase = 'over'` for
intermediate reveals — use your own phase names (e.g. `state.phase = 'reveal'`) and set `'over'`
only at the very end.

### Syncing

- After `onAction`, the server broadcasts state automatically — **except** for actions of type
  `'input'` or `'move'` (and micro‑game `'tap'`). Use those names only for high-frequency actions
  that your `onTick` will broadcast anyway (return `true` from `onTick`).
- After `onTick(state, dt, ctx)`, the server broadcasts only when the function returns `true`.
  `dt` is seconds (~0.033).
- If `onTick` sets `state.phase = 'over'`, the server handles the finish.
- Clients read timers directly from state, so refresh displayed timer fields whenever their rounded
  value changes and return `true` that tick.

### Players leaving / reconnecting

- A disconnected player **stays** in your state and in `room.players` (with `connected: false`) so
  they can reconnect. `onLeave` is your cue to pause their input, skip their turn, etc. The game
  must keep running with the remaining players; auto‑play stalled turns and set `offline[playerId]`
  so views can show who is away.
- `onRejoin` is called when they come back. Clear any "offline auto‑skip" state for them if needed.
- Bots are not room players. Add `isBot: true` to your bot entries.

## Phone component — `src/games/<Name>Game.jsx`

```jsx
import { useEffect, useState } from 'react';
import './snap.css';

export default function SnapGame({ room, me, state, send }) {
  // state is the sanitized per-player view; guard: if (!state) return null;
  // send({ type: 'snap' })  ->  server onAction(state, playerId, {type:'snap'}, ctx)
  return <div className="g-root">...</div>;
}
SnapGame.gameId = 'snap'; // REQUIRED — the registry maps components by this id
```

- Props: `room` (`code, phase, round, gameId, selectedGame, players, hostConnected, …`), `me`
  (`id, name, avatar, color`), `state` (my sanitized view), `send(action)`.
- `room.players` is the roster for avatars/names/colours/party scores; `state` carries the game.
- The component mounts only while the round is live. When the game ends the shared `Results` screen
  replaces it — do **not** build your own final standings. In‑game phases (role peek, countdowns,
  round reveals) are yours to render.
- Clean up timers, listeners, animation frames, Three.js renderer, pointer capture, etc. on unmount.
- Root: `<div className="g-root">` fills the stage body (absolute, inset 0). Use `.g-scroll` inside
  for scrollable layouts. The phone stage is roughly `100vw × (100vh − ~90px)`; it must work at
  **360–430 px wide** (no control may stick out of the screen) and look fine on tablets.
- Use the shared `Joystick` (`src/components/Joystick.jsx`) for movement games: `<Joystick onChange={(x, y) => send(...)} color label />`.
- Make it feel alive: springy presses, counters that bump, timers that pulse, clear "what do I do
  now" states, big touch targets (≥ 44 px), disabled states, and a short confirmation when an
  action locks in.

## Host component — `src/games/<Name>Host.jsx`

```jsx
import './snap.css';

export default function SnapHost({ room, state }) {
  // Big screen only. Never reads `me`, never sends actions, never renders phone controls.
  return <div className="g-root host-show">...</div>;
}
SnapHost.gameId = 'snap'; // REQUIRED
```

- Props: `room`, `state` (the host view — `view(state, null, room)`; `state.you` is absent or
  `{ role: 'host' }`, `state.viewerId` is `null`).
- Draw the shared show: track, ring, floor, table, cards on the table, question, clues, drawing
  canvas (without the word), countdowns, scoreboard, live scores, round winner banners. Big, bold
  and readable from across a room: large type, clear names/avatars/colours, glanceable scores.
- It must work at `1440 × 900` (TV/laptop) **and** at narrow widths (≤ 760 px), with no horizontal
  overflow. Use `clamp()` for sizes, `canvas` (2D or Three.js) for action games when it helps.
- Never show anything that is supposed to be secret (the host view is also what gets projected on
  the TV). If the host view would need a secret to render, the server view must not include it.
- Host animations and sound‑free flair are welcome: countdowns, bursts, pop‑ins, confetti on the
  round winner.

### Visual language (summary — full details in `DESIGN_GUIDE.md`)

- Sticker‑book palette: cream `#FFF3DC`, ink `#2B1B5A`, grape `#6C4CF1`, pink `#FF5C9A`, sun
  `#FFC83D`, teal `#11B5A4`, sky `#3FA9FF`, tangerine `#FF7A3D`, lime `#7BC62D`, red `#EF3E5B`.
- Fredoka for display (`.g-title`, `.micro`), Nunito for body. Thick ink borders (3 px), offset
  hard shadows (`0 4px 0 var(--ink)`), round corners (18–26 px), dotted "paper" thumbs.
- Reuse globals: `.btn .btn-primary .btn-ghost .btn-lg .btn-sm .btn-danger`, `.chip-btn`, `.sticker`,
  `.micro`, `.eyebrow`; and `src/game-shared.css`: `.g-root .g-scroll .g-row .g-between .g-center
  .g-eyebrow .g-title .g-sub .g-panel .g-chip(.is-accent) .g-input .g-avatar .g-timer(.is-low)
  .g-overlay .g-score-list .g-score-row(.is-me) .g-name .g-score-val .g-pop .g-shake .g-bump
  .g-pulse .g-badge-float .g-avatar .joystick`.
- Add your own CSS in your own file with a unique prefix (e.g. `.trivia-…`, `.imp-…`). Do not edit
  other games' files or global CSS. No external images, no network calls; emoji, inline SVG and CSS
  are fine. No new npm dependencies (`three` is installed and allowed for 3D).
- Copy: plain, playful, short sentences. No corporate filler, no "unleash / elevate / seamless /
  dive in", no walls of instructions. One clear verb per button.

### Input handling (phone)

- Keyboard listeners go on `window` inside `useEffect` and must be removed on cleanup. Call
  `preventDefault()` for game keys (space, arrows). Never intercept typing while an `<input>` is
  focused (snap/quiz phone shortcuts must ignore inputs).
- Pointer/joystick handlers must work for both touch and mouse (use Pointer Events).

## Testing your work

- **Server logic:** run a Node script against your module, e.g.
  `node --input-type=module -e "import g from './server/games/uno.js'; ..."` — simulate create,
  actions and ticks, assert the game reaches `phase:'over'` with valid `results`, and check that
  `g.view(state, null)` (the host view) contains no secret fields while `g.view(state, playerId)`
  has the player's own ones.
- **Whole app:** `node scripts/verify-all.mjs http://localhost:3100` (socket bots, all 11 games +
  party rules) and `node scripts/ui-playtest.mjs` (Playwright, real host screen + phone pages; set
  `ONLY=snap,poker` to run a subset). `npx vite build` must pass.
- **Report:** files changed, how you tested, what the host view shows, what secrets are hidden, and
  anything the lead must know.
