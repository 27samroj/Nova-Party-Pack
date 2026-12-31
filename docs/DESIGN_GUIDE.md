# NOVA PARTY — design guide (host + player split)

Read this before you touch any game file. The shared files are already done. **Do not edit shared files** (`server/index.js`, `server/games/index.js`, `shared/games.js`, `src/App.jsx`, `src/screens/*`, `src/components/*`, `src/styles.css`, `src/game-shared.css`, `src/landing.css`, `src/lobby.css`, `src/stage.css`, `src/games/registry.js`, `package.json`, `scripts/*`). If a shared file looks wrong, report it — the lead will fix it.

## How a party works now

- One device is the **host screen** (laptop or TV). It creates the room through `party:host`. The host is **not a player**: it has no name, avatar or seat. It never sends game actions. It picks games, launches rounds and shows the big-screen view.
- Every other device is a **player** (phone). Players join with the 4-letter code, a name, an avatar and a colour. They see the controller view and send actions.
- `room.players` contains **only players**. The host id is `room.hostId` and is NOT in `room.players`.
- On every sync the server calls `mod.view(state, playerId, room)`:
  - for a player, `playerId` is that player's id;
  - for the host screen, `playerId` is `null`. **`view(state, null)` must never leak private data** (no secret words, no other players' cards, no imposter ids, no answers before the reveal).
- Do not try to identify the host inside a game; a game only ever sees real players in `players`.

## Files each game owns

| Server module | Player component (phone) | Host component (big screen) | CSS |
| --- | --- | --- | --- |
| `server/games/<id>.js` | `src/games/<Name>Game.jsx` | `src/games/<Name>Host.jsx` | `src/games/<id>.css` |

- Player component: default export, static `Player.gameId = '<id>'`. Props: `{ room, me, state, send }`.
  - `me` = `{ id, name, avatar, color, partyScore }` (a player from `room.players`).
  - `send(action)` sends `game:action` to the server.
- Host component: default export, static `Host.gameId = '<id>'`. Props: `{ room, state }`. It never sends actions and must never read `me`.
- `src/games/registry.js` auto-discovers `*Game.jsx` and `*Host.jsx` by their `.gameId`. Do not edit it.
- New games also add an icon/colour entry in `shared/games.js` — the lead already added the 3 new catalog entries (`bumper`, `paint`, `micro`); read `shared/games.js` for names, copy and accents.

## Server rules (same as before, plus host view)

`export default { create(players, ctx), onAction(state, playerId, action, ctx), onTick(state, dt, ctx), onLeave, onRejoin, view(state, playerId, room) }`

- State is plain JSON. Timers live in state and count down in `onTick`.
- `onTick` returns `true` when the wire state changed. Those names `'input'` and `'move'` are quiet actions: the server does not broadcast after `onAction`; `onTick` does.
- End by setting `state.phase = 'over'`, `state.results = [{ playerId, name, color, avatar, score, label }]` (best first) and `state.headline` (plain, fun sentence). Bots have ids that are not room players; mark them `isBot: true`.
- `view(state, null)` — host view. Sanitize secrets. Keep it complete enough to draw the big screen.
- Copy: short, plain, friendly. No sci-fi jargon, no "protocol", "signal", "link", "classified", "neon", "zero-G". Sound like a friend hosting game night.

## Look and feel — one fun colour scheme

The whole app uses a bright "sticker book" look: cream background, white cards, thick deep-purple outlines, chunky offset shadows, rounded corners, rounded Fredoka headings and Nunito body text.

Tokens from `src/styles.css` (`:root`):

```
--bg #FFF3DC  --paper #FFFFFF  --ink #2B1B5A  --ink-soft #5B4B86  --ink-dim #857AA8
--grape #6C4CF1  --pink #FF5C9A  --sun #FFC83D  --amber #F5A623  --tangerine #FF7A3D
--teal #11B5A4  --sky #3FA9FF  --lime #7BC62D  --red #EF3E5B  --violet #9B5DE5  --magenta #D946C8
--line #2B1B5A  --font-display 'Fredoka'  --font-body 'Nunito'
```

- Each game gets `--accent` (the game colour from `shared/games.js`). Use it for the main accent, highlights, timer bars and key panels — never for long body text on white (use `--ink` / `--ink-soft`).
- Cards/panels: `background: var(--paper); border: 3px solid var(--ink); border-radius: 20px; box-shadow: 0 5px 0 var(--ink);` (or use `.glass` / `.g-panel`).
- Buttons: `.btn .btn-primary` = grape fill, white text; `.btn-ghost` = paper fill, ink outline; `.btn-lg`, `.btn-sm`, `.btn-xl`; `.chip-btn` = small pill. All have chunky borders and press-down motion.
- Inputs: white fill, ink border, rounded; focus ring in accent/grape.
- Do not use dark navy/black backgrounds for the whole panel anymore. Game boards may use **one** strong colour block from the palette (e.g. a deep-purple board or a bright felt) as a hero stage area, but frames, text and controls stay light with ink text. Cards/felt can use the palette's dark tones (`--grape-dark` `#4F32C9` or `--ink`) with white text when needed, e.g. real playing cards.
- Available shared classes: `.glass .micro .grad-text .eyebrow .avatar-dot .you-tag .bot-tag .hint .waiting-box .waiting-dots .count-pill .g-root .g-scroll .g-col .g-row .g-between .g-grow .g-center .g-eyebrow .g-title .g-sub .g-panel .g-chip(.is-accent) .g-input .g-avatar .g-timer(.is-low) .g-overlay .g-score-list .g-score-row(.is-me) .g-score-val .g-pop .g-shake .g-badge-float .g-wiggle .g-bounce-in .g-pulse .g-bump`. Read `src/game-shared.css` for the exact definitions.
- Icons: emoji + inline SVG + CSS only. No external images, no network calls, no new npm packages (`three` is installed for the 3D player view only).

## Two screens per game

**Player (phone) — `*Game.jsx`**: the controller. Thumb-friendly. The important buttons must be reachable and big (min ~48 px). Show only what *this* player needs: their hand, their role, their buttons, plus a small score/timer. Never duplicate the whole host board. Guard `if (!state) return null;`.

**Host (big screen) — `*Host.jsx`**: the show. Viewers are sitting a few metres from a laptop/TV. Big type (`clamp()`), big cards, live scores, timers, reveals and winner moments. No inputs, no buttons except none (host controls live in the top bar). Must fill the stage frame: root `<div className="g-root xxx-host-host">` with `position:absolute; inset:0`. Design for 1280×720 up to 1920×1080, and stay usable on narrow laptop windows (≥ 900 px wide is the main target; make it scroll rather than clip below that).

**Micro-animations (every game, both screens)**: add playful motion with CSS keyframes and small React state:
- card deals / flips, button press bounce, score count bump, timer pulse when low, pop-in for prompts, shake on wrong answers, confetti burst for winners, wiggle/pulse for "it's your turn", slide-in for chat/clues.
- Keep them short (120–500 ms) and smooth. Avoid infinite fast flashing. Global `prefers-reduced-motion` already disables animations.
- Do not add sound.

## Testing

- Server: write a quick throwaway Node script (outside `scripts/`, e.g. `/tmp/`) or inline `node --input-type=module -e "..."` that imports your module, creates the game with fake players, drives actions/ticks until `phase === 'over'`, and checks `results` and `view(state, null)`. Never leave test files in the repo.
- Client: run `npx vite build` (it compiles every game via `import.meta.glob`; an unfinished sibling game might fail the build — if the failure is not in your files, report it instead of fixing siblings). Do not start servers on port 3000 or install packages.
- Report: files changed, how you tested, what the player sees, what the host sees, any caveats.
