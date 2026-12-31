import { useEffect, useRef } from 'react';
import { formatRaceTime } from '../../shared/racing.js';
import { createRaceView } from './racing-3d.js';
import './racing.css';

const GAME_CODES = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']);

function sortCars(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishOrder || 99) - (b.finishOrder || 99);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.t - a.t;
  });
}

export default function RacingGame({ me, state, send }) {
  const wrapRef = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const sendRef = useRef(send);
  sendRef.current = send;
  const meRef = useRef(me.id);
  meRef.current = me.id;
  const keysRef = useRef(new Set());
  const touchRef = useRef({ left: false, right: false, gas: false, brake: false, boost: false });

  // 3D chase-cam render loop (runs once for the lifetime of the round).
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const view = createRaceView(wrap, {
      mode: 'player',
      meId: meRef.current,
      label: 'Turbo Dash 3D race track',
    });
    let raf = 0;
    let last = performance.now();
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      view.render(stateRef.current, dt, now / 1000);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      view.dispose();
    };
  }, []);

  // Keyboard controls + input streaming to the server.
  useEffect(() => {
    const keyDown = (event) => {
      const t = event.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (!GAME_CODES.has(event.code)) return;
      event.preventDefault();
      keysRef.current.add(event.code);
    };
    const keyUp = (event) => {
      keysRef.current.delete(event.code);
    };
    const onBlur = () => keysRef.current.clear();

    window.addEventListener('keydown', keyDown, { passive: false });
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', onBlur);

    const id = setInterval(() => {
      const k = keysRef.current;
      const t = touchRef.current;
      const throttle =
        (k.has('KeyW') || k.has('ArrowUp') || t.gas ? 1 : 0) -
        (k.has('KeyS') || k.has('ArrowDown') || t.brake ? 1 : 0);
      const steer =
        (k.has('KeyD') || k.has('ArrowRight') || t.right ? 1 : 0) -
        (k.has('KeyA') || k.has('ArrowLeft') || t.left ? 1 : 0);
      const boost = k.has('Space') || t.boost;
      sendRef.current({ type: 'input', throttle, steer, boost });
    }, 70);

    return () => {
      clearInterval(id);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', onBlur);
      keysRef.current.clear();
    };
  }, []);

  const hold = (key) => ({
    onPointerDown: (event) => {
      event.preventDefault();
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        /* pointer capture not available */
      }
      touchRef.current[key] = true;
    },
    onPointerUp: () => {
      touchRef.current[key] = false;
    },
    onPointerCancel: () => {
      touchRef.current[key] = false;
    },
    onLostPointerCapture: () => {
      touchRef.current[key] = false;
    },
    onContextMenu: (event) => event.preventDefault(),
  });

  if (!state) return null;

  const cars = state.cars || [];
  const myCar = cars.find((c) => c.id === me.id);
  const sorted = sortCars(cars);
  const position = Math.max(1, sorted.findIndex((c) => c.id === me.id) + 1);
  const boostPct = Math.round(Math.max(0, Math.min(1, myCar?.boost ?? 0)) * 100);
  const speed = Math.round((myCar?.speed ?? 0) * 0.5);
  const racing = state.phase === 'racing';
  const countdownDigit = state.phase === 'countdown' ? Math.min(3, Math.max(1, Math.ceil(state.countdown))) : null;
  const showGo = racing && (state.raceTime ?? 0) < 1.05;
  const finished = Boolean(myCar?.finished) && racing;
  const place = myCar?.finishOrder || position;
  const placeLabel = ['1st', '2nd', '3rd', '4th', '5th', '6th'][Math.min(5, Math.max(0, place - 1))];

  return (
    <div className="g-root racing-root rg-root">
      <div className="rg-canvas-wrap" ref={wrapRef} />

      <div className="rg-hud">
        <div className="rg-top">
          <div className="rg-stat rg-stat-pos">
            <span className="micro">PLACE</span>
            <b key={position} className="g-bump">
              {position}
              <small>/{cars.length}</small>
            </b>
          </div>
          <div className="rg-stat rg-stat-time">
            <span className="micro">TIME</span>
            <b className="rg-clock">{formatRaceTime(state.raceTime ?? 0)}</b>
          </div>
        </div>

        <div className="rg-board" aria-label="Race order">
          {sorted.map((c, i) => {
            const isMe = c.id === me.id;
            return (
              <div
                key={c.id}
                className={`rg-board-row ${isMe ? 'is-me' : ''} ${c.offline ? 'is-offline' : ''}`}
                style={{ '--c': c.color }}
              >
                <span className="rg-board-rank">{i === 0 ? '👑' : i + 1}</span>
                <span className="rg-board-avatar">{c.avatar}</span>
                <span className="rg-board-name">{isMe ? 'YOU' : c.name}</span>
                <span className="rg-board-state">
                  {c.finished ? '🏁' : `${Math.max(0, Math.round((c.t || 0) * 100))}%`}
                </span>
              </div>
            );
          })}
        </div>

        <div className="rg-speedo">
          <div className="rg-speed-row">
            <b key={Math.round(speed / 10)}>{speed}</b>
            <span>KM/H</span>
          </div>
          <div className="rg-boost">
            <span className="micro">NITRO</span>
            <div className={`rg-boost-bar ${myCar?.boosting ? 'is-on' : ''}`}>
              <i style={{ width: `${boostPct}%` }} />
            </div>
          </div>
        </div>

        {countdownDigit !== null ? (
          <div className="rg-center">
            <div key={countdownDigit} className="rg-count">
              {countdownDigit}
            </div>
            <span className="rg-center-label">Get ready!</span>
          </div>
        ) : null}

        {showGo ? (
          <div className="rg-center">
            <div key="go" className="rg-go">
              GO!
            </div>
          </div>
        ) : null}

        {finished ? (
          <div className="rg-finish">
            <span className="rg-finish-flag" aria-hidden="true">
              🏁
            </span>
            <b>You finished {placeLabel}!</b>
            <span className="rg-finish-sub">
              {formatRaceTime(myCar.finishTime)} · waiting for the others…
            </span>
          </div>
        ) : null}

        <p className="rg-hint">W / ↑ gas · S / ↓ brake · A D / ← → steer · SPACE nitro</p>

        <div className="rg-dock">
          <div className="rg-dock-side rg-steer">
            <button type="button" className="rg-pad rg-pad-steer" {...hold('left')} aria-label="Steer left">
              <span aria-hidden="true">◀</span>
              <small>LEFT</small>
            </button>
            <button type="button" className="rg-pad rg-pad-steer" {...hold('right')} aria-label="Steer right">
              <span aria-hidden="true">▶</span>
              <small>RIGHT</small>
            </button>
          </div>
          <div className="rg-dock-side rg-actions">
            <button
              type="button"
              className={`rg-pad rg-pad-nitro ${myCar?.boosting ? 'is-on' : ''}`}
              style={{ '--boost': `${boostPct}%` }}
              {...hold('boost')}
              aria-label="Nitro boost"
            >
              <span aria-hidden="true">⚡</span>
              <small>NITRO</small>
            </button>
            <button type="button" className="rg-pad rg-pad-brake" {...hold('brake')} aria-label="Brake">
              <span aria-hidden="true">▼</span>
              <small>BRAKE</small>
            </button>
            <button type="button" className="rg-pad rg-pad-gas" {...hold('gas')} aria-label="Accelerate">
              <span aria-hidden="true">▲</span>
              <small>GAS</small>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

RacingGame.gameId = 'racing';
