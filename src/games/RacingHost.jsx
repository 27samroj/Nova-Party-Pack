import { useEffect, useRef } from 'react';
import { formatRaceTime } from '../../shared/racing.js';
import { createRaceView } from './racing-3d.js';
import './racing.css';

function sortCars(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishOrder || 99) - (b.finishOrder || 99);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.t - a.t;
  });
}

export default function RacingHost({ state }) {
  const wrapRef = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  // 3D overview render loop. No inputs here: the host screen only watches.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const view = createRaceView(wrap, {
      mode: 'host',
      meId: null,
      label: 'Turbo Dash 3D race track, all karts',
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

  if (!state) return null;

  const cars = state.cars || [];
  const sorted = sortCars(cars);
  const leader = sorted[0];
  const racing = state.phase === 'racing';
  const countdownDigit = state.phase === 'countdown' ? Math.min(3, Math.max(1, Math.ceil(state.countdown))) : null;
  const showGo = racing && (state.raceTime ?? 0) < 1.15;
  const firstHome = racing ? cars.find((c) => c.finished && c.finishOrder === 1) : null;
  const lowTime = racing && (state.timeLimit || 100) - (state.raceTime ?? 0) <= 15;
  const leaderPct = Math.max(0, Math.min(100, Math.round((leader?.t || 0) * 100)));

  return (
    <div className="g-root racing-root rg-host">
      <div className="rg-host-canvas" ref={wrapRef} />

      <div className="rg-host-top">
        <div className="rg-host-brand">
          <span className="rg-host-icon" aria-hidden="true">
            🏎️
          </span>
          <div>
            <span className="micro">TURBO DASH · 3D KART RACE</span>
            <b>ONE RACE · FIRST OVER THE LINE WINS</b>
          </div>
        </div>
        <div className="rg-host-clock">
          <span className="micro">RACE TIME</span>
          <b className={lowTime ? 'is-low' : ''}>{formatRaceTime(state.raceTime ?? 0)}</b>
        </div>
      </div>

      <aside className="rg-host-board" aria-label="Race standings">
        <header>
          <span className="micro">RACE ORDER</span>
          <span className="rg-host-lap-pill">{leader?.finished ? 'FINISHED' : `${leaderPct}% RACE`}</span>
        </header>
        <ol>
          {sorted.map((c, i) => {
            const progress = Math.max(0, Math.min(1, c.t || 0));
            return (
              <li
                key={c.id}
                className={`rg-host-row ${i === 0 ? 'is-first' : ''} ${c.finished ? 'is-done' : ''} ${
                  c.offline ? 'is-offline' : ''
                }`}
                style={{ '--c': c.color }}
              >
                <span className="rg-host-rank">{c.finished ? '🏁' : i + 1}</span>
                <span className="rg-host-avatar" aria-hidden="true">
                  {c.avatar}
                </span>
                <div className="rg-host-who">
                  <span className="rg-host-name">
                    {c.name}
                    {c.isBot ? <em className="bot-tag">BOT</em> : null}
                  </span>
                  <span className="rg-host-bar">
                    <i style={{ width: `${Math.max(5, progress * 100)}%` }} />
                  </span>
                </div>
                <span className="rg-host-meta">
                  {c.finished ? formatRaceTime(c.finishTime) : `${Math.round(progress * 100)}%`}
                </span>
              </li>
            );
          })}
        </ol>
      </aside>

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

      {firstHome ? (
        <div className="rg-host-banner g-pop" style={{ '--c': firstHome.color }}>
          <span className="rg-host-banner-flag" aria-hidden="true">
            🏁
          </span>
          <span>
            <b>{firstHome.name}</b> takes the checkered flag!
          </span>
          <em>{formatRaceTime(firstHome.finishTime)}</em>
        </div>
      ) : null}

      <div className="rg-host-foot" aria-hidden="true">
        <span>🟩 Boost pads give you a push</span>
        <span>🟧 Dodge the cones</span>
        <span>{cars.length} karts on the grid</span>
      </div>
    </div>
  );
}

RacingHost.gameId = 'racing';
