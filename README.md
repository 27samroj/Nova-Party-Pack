# NOVA PARTY

A sunset-billboard party game for the browser. One screen hosts, everyone else plays on their
phone. Start a party on a laptop or TV, share the 4‑letter code (or invite link), and play eleven
games together in real time — no accounts, no downloads. Menus look like a skyline of game
billboards at sunset, each one showing artwork of the game it launches.

![Landing page](shots/landing.png)

## Host screen + phones

- **The host screen only hosts.** Open the page on a laptop or TV, press **Start a party on this
  screen**, and that screen runs the show: it shows the code, picks games and launches them, and
  shows the big‑screen view of each game and the results. It never joins as a player and has no
  game controls.
- **Players use their phones.** Friends open the same address on their phone, type the code and
  their name, and every game is played from the phone (joystick, tap buttons, cards, keyboard).
- Up to 10 players per party. If the host screen drops, the room stays open and players wait until
  it reconnects. **End party** closes the room for everyone.

## What is inside

| Game | Type | Players | What you do |
| --- | --- | --- | --- |
| **Turbo Dash** | 3D kart race | 1–6 | A 3D kart race like a mini Mario Kart. Hold GAS, steer and tap NITRO on a winding 3D track. One race, one lap. Bots fill empty seats. |
| **Laser Tag** | 3D shooter | 1–8 | First‑person laser tag on your phone: drag to look, joystick to move, FIRE and JUMP. First to 15 tags. Bots fill to 4 players. |
| **Snap!** | Card game | 2–8 | Cards flip onto a pile. When the new card matches the last one in number or colour, be first to smash SNAP and take the pot. |
| **Poker Night** | Poker | 2–6 | Texas Hold'em with 1,000 chips, 50/100 blinds and up to 8 hands. Check, bet, raise or go all‑in. Most chips wins. |
| **UNO Night** | Card game | 2–8 | Match colour or number, use Skip, Reverse, Draw Two and Wild cards, and shout UNO before your last card. |
| **Imposter** | Social deduction | 3–10 | Everyone gets a secret word except the imposter. Give one clue each, then vote out the fake. |
| **Brain Blast** | Quiz show | 1–10 | Six multiple‑choice questions, 15 seconds each. Faster correct answers score more (up to 1,000). |
| **Doodle Dash** | Draw & guess | 2–10 | One player draws on their phone, everyone else types guesses. Correct guesses score. |
| **Bumper Bash** | Party brawler (new) | 2–8 | Roll around a shrinking sumo ring and bump your friends off the edge. Last one in the ring wins. |
| **Paint Party** | Turf battle (new) | 2–8 | Roll over blank floor and over rival colours to claim tiles. Biggest colour patch after 50 seconds wins. |
| **Micro Madness** | Quickfire chaos (new) | 2–8 | Eight tiny games in under a minute: mash, wait for green, count taps, pick the odd one out, dodge the trap and more. |

Party points (5 / 3 / 2 / 1 …) carry across rounds on the party leaderboard.

## Run it

Requirements: Node.js 18+ (tested on Node 24).

```bash
npm install
npm run build      # builds the React client into dist/
npm start          # serves the game + client on http://localhost:3000
```

For development with hot reload:

```bash
npm run dev        # game server on :3000, Vite dev client on :5173 (proxies /socket.io)
```

Open `http://localhost:3000` on the host screen, press **Start a party on this screen**, then have
players open the same address on their phones and enter the 4‑letter code (or scan the invite link
`/?join=CODE`). The host picks a game, hits **LAUNCH** when enough players are in, and the phones
become controllers.

## Put it online (so friends on other networks can play)

NOVA PARTY is one Node process with live connections, so it needs a host that runs Node servers
(not a static host such as Netlify, Vercel or Cloudflare Pages). The easiest free way is **Render**,
which reads the included `render.yaml`.

1. **Put the code on GitHub.** Create an empty repository on GitHub, then push this folder:
   ```bash
   git remote add origin https://github.com/YOUR-NAME/nova-party.git
   git push -u origin HEAD:main
   ```
2. **Create the service on Render.** Sign in at [dashboard.render.com](https://dashboard.render.com),
   click **New → Blueprint**, and pick the repository. Render reads `render.yaml` and fills in:
   runtime Node, build `npm ci --include=dev && npm run build`, start `npm start`,
   health check `/api/health`, plan Free. Click **Apply**.
3. **Share the URL.** After the first deploy turns green you get an address like
   `https://nova-party-xxxx.onrender.com`. Open it on the TV or laptop, start a party, and tell
   everyone to open the same address on their phone.

No code changes are needed: `server/index.js` already listens on `0.0.0.0` and uses `PORT`.

Good to know on the free plan:

- The service sleeps after 15 minutes without traffic. The first visit after that takes about a minute to wake it.
  Open the link yourself a minute before the party starts.
- Parties live in server memory. A redeploy or a sleep clears open parties; the page then shows the landing
  screen and you start a new party.
- 750 free instance hours per month. A paid instance (a few dollars a month) never sleeps.

Other hosts that work: Railway (`railway up` from this folder after `railway login`), Fly.io (needs a Dockerfile),
or any server with Node (`npm ci --include=dev && npm run build`, then `PORT=3000 npm start` behind a reverse proxy
that supports WebSockets).

## How a party works

1. **Host screen** → press **Start a party on this screen**. A 4‑letter room code appears with the
   join address and a copy‑invite button. The host never appears in the player list.
2. **Phones** → open the address (or the invite link), pick a name, avatar and colour, and join the
   code. The phone lobby shows the roster and what the host picked.
3. **Host picks and launches** → game cards show player counts and a short briefing; **LAUNCH**
   unlocks when enough players are in. Below the minimum the server refuses to start.
4. **Game** → the phone is the controller; the host screen shows the shared view (track, ring, floor,
   cards on the table, questions, clues…). Per‑player views keep secrets secret (quiz answers, sketch
   word, poker hole cards, UNO hands, imposter roles).
5. **Results** → shared podium, party leaderboard, and host controls: **Play again** or **Back to lobby**
   (pick a new game). Phones show the same results and wait for the next round.
6. **Reconnects** → players and the host screen rejoin automatically after a refresh or network blip.
   If the host screen drops, players see “Host screen is reconnecting…” and the room stays alive
   until the host returns or the host ends the party. **End party** closes the room for everyone.

## Controls (phone)

- **Turbo Dash** — hold **GAS**, steer with **LEFT / RIGHT**, tap **NITRO** on straights, **BRAKE** for tight corners. Boost pads push you; cones slow you down.
- **Laser Tag** — drag on the scene to look around, move with the joystick, **FIRE** to shoot, **JUMP** to hop. On a desktop browser it also works with mouse lock + `WASD`, `SPACE`, click.
- **Snap!** — tap the big **SNAP!** button (or press `SPACE`) while the match window is open. A wrong snap costs points and locks you out briefly.
- **Poker Night** — **Fold**, **Check / Call**, **All‑in**, or pick a raise with the presets, `−/＋` and **Raise**.
- **UNO Night** — tap a glowing card, tap the draw pile when nothing fits, then **PASS** or play the drawn card. Tap **UNO!** before playing your second‑to‑last card. Wilds open a colour picker.
- **Imposter** — **I'm ready**, type one clue and **LOCK IT IN**, then pick a suspect and **VOTE**.
- **Brain Blast** — tap an answer.
- **Doodle Dash** — the artist draws on the canvas (colours, brush sizes, **Clear**, **Skip**); guessers type a guess and **Send**.
- **Bumper Bash** — push the joystick to roll; shove rivals out while the ring shrinks.
- **Paint Party** — push the joystick to roll and paint. Rival colours can be painted over.
- **Micro Madness** — read the prompt and tap: mash the big button, wait for green, count the exact taps, or pick the right choice. Don't tap the trap!

## Tech

- **Client:** React 18 + Vite. three.js 3D for Turbo Dash and Laser Tag; Canvas 2D for the turf map; SVG/CSS for everything else. Fonts bundled through `@fontsource` (Anton + Lilita One for the billboard titles, Fredoka + Nunito for the rest), so the site needs no CDN. One sunset-billboard theme and shared design tokens in `src/styles.css`. Game billboard artwork lives in `public/art/<gameId>.jpg` and is shown through `src/components/GameArt.jsx`.
- **Server:** Node.js + Express + Socket.IO. Rooms live in memory; the server runs all game logic in a 30 Hz tick loop and broadcasts 30 Hz snapshots for action games. The room stores `hostId` / `hostSocket` separately from `players`, and the host gets the full (non‑player) view of each game.
- **Protocol:** `party:host`, `party:join`, `party:leave`, `party:sync`, `lobby:select`, `game:start`, `game:action`, `party:rematch`, `party:lobby`, `chat:send`; the server sends `room:sync` (per‑player serialized room + game view, with `isHostView: true` on the host view), `party:closed` and `notice` toasts.

### Project layout

```
index.html
src/                  React client
  App.jsx             connection, host vs player session, routing
  screens/            Landing, HostLobby, PlayerLobby, GameStage, Results
  components/         Logo, Background, GameArt, Joystick, Toasts
  games/              Per game: <Name>Game.jsx (phone) + <Name>Host.jsx (big screen) + CSS; registry.js
                      racing-3d.js is the three.js 3D kart renderer
  lib/                fun.js (names, codes), art.js (billboard art URLs)
  styles.css …        design tokens + page styles + game-shared.css helpers
public/art/           gameplay artwork for each game billboard (11 JPGs)
server/
  index.js            Express + Socket.IO rooms, host logic, timers, results, party points
  games/              One server module per game (11) + index.js
shared/
  games.js            catalog metadata shared by client and server
  racing.js           track geometry shared by racing server and renderer
docs/
  GAME_MODULE_CONTRACT.md   how to add a game (host + phone views)
  DESIGN_GUIDE.md           colours, type, components and copy rules
scripts/
  verify-all.mjs      dev helper: socket bots play all 11 games + party rule checks
  ui-playtest.mjs     dev helper: Playwright bots play all 11 games through the real UI
  e2e-bots.mjs        dev helper: fake players for manual multiplayer testing
```

### Add a game

Read [`docs/GAME_MODULE_CONTRACT.md`](docs/GAME_MODULE_CONTRACT.md). In short: add `server/games/<id>.js`
(`create`, `onAction`, `onTick`, `onLeave`, `view`) and two client components —
`src/games/<Name>Game.jsx` (phone, props `{room, me, state, send}`) and `src/games/<Name>Host.jsx`
(big screen, props `{room, state}`, never reads `me`) — each with `.gameId = '<id>'` (auto‑discovered
by the registry), add the metadata to `shared/games.js`, then register the server module in
`server/games/index.js`.

## Notes and limits

- Rooms are in memory: restarting the server clears all parties. That is fine for a single‑node party server; add Redis or similar for multi‑instance hosting.
- Every game is playable on a phone; Laser Tag also supports keyboard + mouse on desktop.
- No accounts, no database, no external services. Chat messages live only as long as the room.
- If a player drops mid‑game their seat stays open for a reconnect; timers and auto‑plays keep turn‑based games moving.

## Screenshots

| Host screen lobby | Phone lobby | Brain Blast (host) |
| --- | --- | --- |
| ![Host lobby](shots/host-lobby.png) | ![Phone lobby](shots/player-lobby.png) | ![Brain Blast host](shots/host-trivia.png) |

| Turbo Dash | Laser Tag | Snap! |
| --- | --- | --- |
| ![Turbo Dash host](shots/host-racing.png) | ![Laser Tag host](shots/host-arena.png) | ![Snap host](shots/host-snap.png) |

| Poker Night | UNO Night | Imposter |
| --- | --- | --- |
| ![Poker Night host](shots/host-poker.png) | ![UNO Night host](shots/host-uno.png) | ![Imposter host](shots/host-imposter.png) |

| Doodle Dash | Bumper Bash | Paint Party |
| --- | --- | --- |
| ![Doodle Dash host](shots/host-sketch.png) | ![Bumper Bash host](shots/host-bumper.png) | ![Paint Party host](shots/host-paint.png) |

| Micro Madness | Phone controllers | Results |
| --- | --- | --- |
| ![Micro Madness host](shots/host-micro.png) | ![Phone controller](shots/phone-racing.png) | ![Results](shots/host-results-racing.png) |
