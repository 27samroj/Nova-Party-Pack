// Real-browser UI play-test for NOVA PARTY (dev-only).
// Needs Playwright installed somewhere; point PLAYWRIGHT_DIR at that folder (default /tmp/ui-check).
// For each game: host creates a party on a 1440x900 "TV" page, phone pages (390x844) join,
// the host picks + launches the game from the lobby, then phone bots play using the real controls.
// Checks: no React crash boundary, no page errors, host screen shows no phone controls, results appear.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(path.join(process.env.PLAYWRIGHT_DIR || '/tmp/ui-check', 'package.json'));
const { chromium } = require('playwright');

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const OUT = process.env.OUT || path.resolve('shots/ui');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',').map((s) => s.trim()) : null;
const CONCURRENCY = Number(process.env.CONCURRENCY || 3);
fs.mkdirSync(OUT, { recursive: true });

const GAMES = [
  { id: 'trivia', name: 'Brain Blast', players: 2, timeout: 70 },
  { id: 'snap', name: 'Snap!', players: 2, timeout: 85 },
  { id: 'poker', name: 'Poker Night', players: 3, timeout: 75 },
  { id: 'uno', name: 'UNO Night', players: 3, timeout: 75 },
  { id: 'imposter', name: 'Imposter', players: 3, timeout: 75 },
  { id: 'sketch', name: 'Doodle Dash', players: 3, timeout: 90 },
  { id: 'micro', name: 'Micro Madness', players: 2, timeout: 85 },
  { id: 'paint', name: 'Paint Party', players: 2, timeout: 80 },
  { id: 'bumper', name: 'Bumper Bash', players: 3, timeout: 145 },
  { id: 'racing', name: 'Turbo Dash', players: 2, timeout: 150 },
  { id: 'arena', name: 'Laser Tag', players: 2, timeout: 120 },
].filter((g) => !ONLY || ONLY.includes(g.id));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- phone bot ticks (run inside the page) ----------

const tickTrivia = () => {
  const b = document.querySelector('.tq-opt:not([disabled])');
  if (b) b.click();
};

const tickSnap = () => {
  const btn = document.querySelector('.snap-snap-btn.is-hot:not(.is-locked)');
  if (!btn) return;
  btn.dispatchEvent(
    new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 11, pointerType: 'touch', isPrimary: true, clientX: 1, clientY: 1 }),
  );
};

const tickPoker = () => {
  const $ = (s) => document.querySelector(s);
  const allin = $('.poker-act-allin');
  const call = $('.poker-act-call');
  const fold = $('.poker-act-fold');
  if (allin && !allin.disabled) {
    allin.click();
    return;
  }
  if (call && !call.disabled) {
    call.click();
    return;
  }
  if (fold && !fold.disabled) {
    fold.click();
    return;
  }
  const next = [...document.querySelectorAll('button:not([disabled])')].find((b) =>
    /^(ready|i.?m ready|next|next hand|continue|deal|got it)/i.test(b.textContent.trim()),
  );
  if (next) next.click();
};

const tickUno = () => {
  const $ = (s) => document.querySelector(s);
  const uno = $('.uo-uno');
  if (uno && !uno.disabled && !uno.classList.contains('is-armed')) {
    uno.click();
    return;
  }
  const pick = $('.uo-pick:not([disabled])');
  if (pick) {
    pick.click();
    return;
  }
  const card = $('.uo-card-btn.is-playable:not([disabled])');
  if (card) {
    card.click();
    return;
  }
  const draw = $('.uo-draw.is-drawable:not([disabled])') || $('.uo-draw-btn:not([disabled])');
  if (draw) {
    draw.click();
    return;
  }
  const pass = $('.uo-pass-btn:not([disabled])');
  if (pass) pass.click();
};

const tickImposter = () => {
  const $ = (s) => document.querySelector(s);
  const ready = $('.imp-ready-btn:not([disabled])');
  if (ready) {
    ready.click();
    return;
  }
  const input = $('.imp-clue-form input');
  if (input) {
    const btn = $('.imp-clue-btn');
    if (input.value.trim()) {
      if (btn && !btn.disabled) btn.click();
      return;
    }
    if (!input.disabled) {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(input, 'little green thing');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return;
  }
  const vote = $('.imp-vote-btn:not([disabled])');
  if (vote) {
    vote.click();
    return;
  }
  const card = $('.imp-clue-card:not([disabled])');
  if (card) {
    card.click();
    return;
  }
  const next = [...document.querySelectorAll('button:not([disabled])')].find((b) => {
    const t = b.textContent.trim();
    return /next|continue|go on|play again|rematch|got it|show/i.test(t) && !/leave|end/i.test(t);
  });
  if (next) next.click();
};

const tickMicro = () => {
  const $ = (s) => document.querySelector(s);
  const pe = (el, type) => {
    const r = el.getBoundingClientRect();
    el.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: 15,
        pointerType: 'touch',
        isPrimary: true,
        clientX: r.left + r.width / 2,
        clientY: r.top + r.height / 2,
        buttons: type === 'pointerup' ? 0 : 1,
      }),
    );
  };
  const big = $('.mm-bigbtn');
  if (big) {
    const root = $('.mm-play');
    const kindClass = root ? [...root.classList].find((c) => c.startsWith('mm-k-')) : '';
    const kind = kindClass ? kindClass.slice(5) : '';
    if (big.classList.contains('is-locked') || kind === 'trap') return;
    if (kind === 'wait') {
      if (big.classList.contains('is-go') || /TAP NOW/.test(big.textContent)) {
        pe(big, 'pointerdown');
        pe(big, 'pointerup');
        big.click();
      }
      return;
    }
    if (kind === 'count') {
      const m = (big.querySelector('.mm-bigbtn-main')?.textContent || '').match(/(\d+)\s*\/\s*(\d+)/);
      if (m && Number(m[1]) >= Number(m[2])) return;
      pe(big, 'pointerdown');
      pe(big, 'pointerup');
      big.click();
      return;
    }
    pe(big, 'pointerdown');
    pe(big, 'pointerup');
    big.click();
    return;
  }
  const choice = [...document.querySelectorAll('.mm-choice-btn:not([disabled]), [class*="mm-arrow"]:not([disabled])')];
  if (choice.length) {
    choice[Math.floor(Math.random() * choice.length)].click();
    return;
  }
  const extra = [...document.querySelectorAll('.g-root button:not([disabled])')].filter(
    (b) => !/leave|exit|end|menu/i.test(b.textContent),
  );
  if (extra.length) extra[Math.floor(Math.random() * extra.length)].click();
};

const tickJoyCircle = () => {
  const B = (window.__bot ||= { a: 0, down: false });
  B.a += 1;
  const pad = document.querySelector('.joystick-pad');
  if (!pad) return;
  const r = pad.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const R = r.width * 0.36;
  const ang = B.a * 0.75;
  const x = cx + Math.cos(ang) * R;
  const y = cy + Math.sin(ang) * R;
  pad.dispatchEvent(
    new PointerEvent(B.down ? 'pointermove' : 'pointerdown', {
      bubbles: true,
      cancelable: true,
      pointerId: 21,
      pointerType: 'touch',
      isPrimary: true,
      clientX: x,
      clientY: y,
      buttons: 1,
    }),
  );
  B.down = true;
};

const tickArena = () => {
  const B = (window.__bot ||= { a: 0, down: false });
  B.a += 1;
  const pad = document.querySelector('.joystick-pad');
  if (pad) {
    const r = pad.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const R = r.width * 0.36;
    const ang = Math.sin(B.a * 0.22) * 1.35;
    const x = cx + Math.cos(ang) * R;
    const y = cy + Math.sin(ang) * R;
    pad.dispatchEvent(
      new PointerEvent(B.down ? 'pointermove' : 'pointerdown', {
        bubbles: true,
        cancelable: true,
        pointerId: 22,
        pointerType: 'touch',
        isPrimary: true,
        clientX: x,
        clientY: y,
        buttons: 1,
      }),
    );
    B.down = true;
  }
  const pe = (el, type, id) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: id,
        pointerType: 'touch',
        isPrimary: true,
        clientX: r.left + r.width / 2,
        clientY: r.top + r.height / 2,
        buttons: type === 'pointerup' ? 0 : 1,
      }),
    );
  };
  const fire = document.querySelector('.arena-fire');
  if (fire) {
    pe(fire, 'pointerdown', 41);
    pe(fire, 'pointerup', 41);
  }
  const jump = document.querySelector('.arena-jump');
  if (jump && B.a % 9 === 0) {
    pe(jump, 'pointerdown', 42);
    pe(jump, 'pointerup', 42);
  }
};

const tickRacing = () => {
  const B = (window.__bot ||= { step: 0, gas: false, steer: null, steerEl: null });
  B.step += 1;
  const pe = (el, type, id) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: id,
        pointerType: 'touch',
        isPrimary: true,
        clientX: r.left + r.width / 2,
        clientY: r.top + r.height / 2,
        buttons: type === 'pointerup' ? 0 : 1,
      }),
    );
  };
  const gas = document.querySelector('.rg-pad-gas');
  if (gas && !B.gas) {
    pe(gas, 'pointerdown', 31);
    B.gas = true;
  }
  const phase = Math.floor(B.step / 3) % 4;
  const want = phase === 0 ? 'Steer left' : phase === 2 ? 'Steer right' : null;
  if (B.steer !== want) {
    if (B.steerEl) pe(B.steerEl, 'pointerup', 32);
    B.steerEl = null;
    B.steer = want;
    if (want) {
      const el = document.querySelector(`[aria-label="${want}"]`);
      if (el) {
        pe(el, 'pointerdown', 32);
        B.steerEl = el;
      }
    }
  }
  if (B.step % 12 === 0) {
    const n = document.querySelector('.rg-pad-nitro');
    if (n) {
      pe(n, 'pointerdown', 33);
      pe(n, 'pointerup', 33);
    }
  }
};

const tickSketch = ({ word }) => {
  const $ = (s) => document.querySelector(s);
  const B = (window.__bot ||= { a: 0 });
  B.a += 1;
  const live = $('.sketch-board-canvas.is-live');
  if (live) {
    const r = live.getBoundingClientRect();
    const pe = (type, x, y) =>
      live.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 51,
          pointerType: 'touch',
          isPrimary: true,
          clientX: x,
          clientY: y,
          buttons: type === 'pointerup' ? 0 : 1,
        }),
      );
    const t = B.a * 0.8;
    pe('pointerdown', r.left + r.width * 0.5, r.top + r.height * 0.5);
    for (let i = 1; i <= 8; i += 1) {
      pe('pointermove', r.left + r.width * (0.5 + 0.35 * Math.cos(t + i * 0.5)), r.top + r.height * (0.5 + 0.35 * Math.sin(t + i * 0.5)));
    }
    pe('pointerup', r.left + r.width * 0.5, r.top + r.height * 0.5);
    const w = $('.sk-wordcard.is-drawer .sk-word-big');
    return { word: w ? w.textContent.trim() : null };
  }
  const input = $('.sk-guess input:not([disabled])');
  if (input && word) {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(input, word);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const btn = $('.sk-send');
    if (btn && !btn.disabled) btn.click();
  }
  return { word: null };
};

const TICKS = {
  trivia: tickTrivia,
  snap: tickSnap,
  poker: tickPoker,
  uno: tickUno,
  imposter: tickImposter,
  micro: tickMicro,
  bumper: tickJoyCircle,
  paint: tickJoyCircle,
  arena: tickArena,
  racing: tickRacing,
};

const TICK_MS = { trivia: 240, snap: 80, poker: 300, uno: 220, imposter: 260, micro: 110, bumper: 200, paint: 200, arena: 240, racing: 260 };

// ---------- flow ----------

async function runGame(browser, cfg) {
  const bag = [];
  const contexts = [];
  const players = [];
  let host = null;
  const res = { id: cfg.id, name: cfg.name, ok: false, ended: false, notes: [], errors: bag };
  const t0 = Date.now();

  const newPage = async (tag, isHost) => {
    const ctx = await browser.newContext(
      isHost
        ? { viewport: { width: 1440, height: 900 } }
        : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    );
    contexts.push(ctx);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => bag.push(`[${tag}] pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') bag.push(`[${tag}] console: ${m.text().slice(0, 200)}`);
    });
    page.on('crash', () => bag.push(`[${tag}] PAGE CRASHED`));
    return page;
  };
  const who = () => [['host', host], ...players.map((p, i) => [`p${i + 1}`, p])];

  try {
    host = await newPage('host', true);
    await host.goto(BASE, { waitUntil: 'domcontentloaded' });
    await host.waitForSelector('.landing', { timeout: 10000 });
    await host.click('.host-card .btn-primary');
    await host.waitForSelector('.hostlobby', { timeout: 8000 });
    const code = (await host.textContent('.hl-code')).replace(/\s+/g, '');
    res.code = code;

    for (let i = 0; i < cfg.players; i += 1) {
      const p = await newPage(`p${i + 1}`, false);
      await p.goto(BASE, { waitUntil: 'domcontentloaded' });
      await p.waitForSelector('.landing', { timeout: 10000 });
      await p.fill('#party-code', code);
      await p.click('.join-card .btn-primary');
      await p.waitForSelector('.playerlobby', { timeout: 8000 });
      players.push(p);
    }
    await sleep(400);

    const card = host.locator('.hl-game', { hasText: cfg.name }).first();
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await host.waitForFunction(
      () => {
        const b = document.querySelector('.launch-btn');
        return Boolean(b) && !b.disabled;
      },
      null,
      { timeout: 6000 },
    );
    await host.click('.launch-btn');

    await host.waitForSelector('.stage-body .g-root, .stage-body .results, .stage-body .game-crash', { timeout: 9000 });
    await players[0].waitForSelector('.stage-body .g-root, .stage-body .results, .stage-body .game-crash', { timeout: 9000 });
    await sleep(2600);

    for (const [tag, p] of who()) {
      const crash = await p.locator('.game-crash').count();
      if (crash) {
        const text = (await p.locator('.game-crash').first().innerText()).replace(/\s+/g, ' ').slice(0, 100);
        res.notes.push(`CRASH BOUNDARY on ${tag}: ${text}`);
      }
      const root = await p.locator('.stage-body .g-root').count();
      if (!root) res.notes.push(`no .g-root on ${tag} while playing`);
      const body = await p.evaluate(() => {
        const el = document.querySelector('.stage-body');
        return el ? el.innerHTML.length : 0;
      });
      if (body < 60) res.notes.push(`empty stage on ${tag}`);
    }

    const leak = await host.evaluate(() => {
      const bad = [
        '.joystick-pad', '.rg-dock', '.mm-bigbtn', '.mm-choice-btn', '.tq-opt', '.snap-snap-btn', '.uo-hand',
        '.poker-actionbar', '.imp-clue-form', '.imp-vote-btn', '.sk-guess', '.sk-tools', '.arena-controls',
        '.sketch-board-canvas.is-live',
      ];
      return bad.filter((s) => document.querySelector(s));
    });
    if (leak.length) res.notes.push(`HOST shows phone controls: ${leak.join(', ')}`);

    // Phone layout: no visible control may stick out past the left/right screen edge.
    for (const [tag, p] of who().slice(1)) {
      const over = await p.evaluate(() => {
        const clipped = (el) => {
          let n = el.parentElement;
          while (n && n !== document.body) {
            const cs = getComputedStyle(n);
            if (/(auto|scroll|hidden)/.test(cs.overflowX) || /(auto|scroll|hidden)/.test(cs.overflow)) return true;
            n = n.parentElement;
          }
          return false;
        };
        return [...document.querySelectorAll('.stage-body button, .stage-body canvas, .joystick-pad')]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            if (r.width < 4 || r.height < 4) return false;
            const cs = getComputedStyle(el);
            if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false;
            if (r.right <= innerWidth + 1 && r.left >= -1) return false;
            return !clipped(el);
          })
          .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} right=${Math.round(el.getBoundingClientRect().right)} left=${Math.round(el.getBoundingClientRect().left)}`);
      });
      if (over.length) res.notes.push(`${tag} control sticks out of the phone screen: ${over.slice(0, 3).join(' | ')}`);
    }

    await host.screenshot({ path: `${OUT}/host-${cfg.id}.png` });
    await players[0].screenshot({ path: `${OUT}/phone-${cfg.id}.png` });

    const shared = {};
    let stop = false;
    const busy = players.map(() => false);
    const timers = players.map((p, i) =>
      setInterval(async () => {
        if (stop || busy[i]) return;
        busy[i] = true;
        try {
          if (cfg.id === 'sketch') {
            const r = await p.evaluate(tickSketch, { word: shared.word || '' });
            if (r && r.word) shared.word = r.word;
          } else {
            await p.evaluate(TICKS[cfg.id]);
          }
        } catch {
          /* page busy or closing */
        }
        busy[i] = false;
      }, TICK_MS[cfg.id] || 250),
    );

    const deadline = Date.now() + cfg.timeout * 1000;
    let ended = false;
    while (Date.now() < deadline) {
      await sleep(500);
      const done = await host.locator('.stage-body .results').count().catch(() => 0);
      if (done) {
        ended = true;
        break;
      }
      const crash = await host.locator('.game-crash').count().catch(() => 0);
      if (crash) break;
    }
    stop = true;
    timers.forEach(clearInterval);

    res.ended = ended;
    res.seconds = Math.round((Date.now() - t0) / 1000);
    if (ended) {
      await sleep(900);
      res.headline = (await host.locator('.stage-body .results-title').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 110);
      res.winner = (await host.locator('.stage-body .results-winner').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 110);
      const again = host.locator('.stage-body .results button', { hasText: /play again|rematch|again/i });
      res.playAgainButtons = await again.count();
      const pRoot = await players[0].locator('.stage-body .results').count();
      res.phoneResults = pRoot > 0;
      await host.screenshot({ path: `${OUT}/host-results-${cfg.id}.png` });
      await players[0].screenshot({ path: `${OUT}/phone-results-${cfg.id}.png` });
      if (!res.playAgainButtons) res.notes.push('no Play again button on host results');
      if (!res.phoneResults) res.notes.push('phone did not show results');
    } else {
      res.notes.push(`no results within ${cfg.timeout}s`);
      await host.screenshot({ path: `${OUT}/host-timeout-${cfg.id}.png` });
      await players[0].screenshot({ path: `${OUT}/phone-timeout-${cfg.id}.png` });
    }
    for (const [tag, p] of who()) {
      const crash = await p.locator('.game-crash').count().catch(() => 0);
      if (crash) res.notes.push(`CRASH BOUNDARY on ${tag} at end`);
    }
    res.ok = res.ended && res.notes.length === 0 && bag.length === 0;
  } catch (e) {
    res.notes.push(`driver error: ${String(e.message || e).split('\n')[0].slice(0, 160)}`);
    try {
      await host?.screenshot({ path: `${OUT}/host-fail-${cfg.id}.png` });
    } catch {
      /* ignore */
    }
  } finally {
    for (const c of contexts) await c.close().catch(() => {});
    res.ms = Date.now() - t0;
  }
  return res;
}

const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
console.log(`UI play-test against ${BASE} — ${GAMES.length} games, concurrency ${CONCURRENCY}`);
const queue = [...GAMES];
const results = [];
const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
  while (queue.length) {
    const cfg = queue.shift();
    const r = await runGame(browser, cfg);
    results.push(r);
    console.log(
      `${r.ok ? 'PASS' : 'FAIL'} ${r.id.padEnd(9)} ${String(r.seconds ?? '?').padStart(3)}s code=${r.code || '-'} ended=${r.ended}` +
        `${r.headline ? `  "${r.headline}"` : ''}${r.winner && !r.headline ? `  "${r.winner}"` : ''}`,
    );
    for (const n of r.notes) console.log(`      ! ${n}`);
    for (const e of r.errors.slice(0, 6)) console.log(`      ! ${e}`);
  }
});
await Promise.all(workers);
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\nSUMMARY uiGames=${results.length} uiFailed=${failed.length}`);
process.exit(failed.length ? 1 : 0);
