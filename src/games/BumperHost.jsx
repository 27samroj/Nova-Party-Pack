import './bumper.css';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

export default function BumperHost({ state }) {
  if (!state) return null;

  const players = state.players || [];
  const ringStart = state.ringStart || 10;
  const ringMin = state.ringMin || 3.2;
  const ringRadius = state.ringRadius || ringStart;
  const ringPct = clamp(ringRadius / ringStart, 0.04, 1) * 100;
  const timeLeft = Math.max(0, state.timeLeft || 0);
  const duration = state.duration || 120;
  const timeFrac = clamp(timeLeft / duration, 0, 1);
  const elapsed = state.elapsed || 0;
  const low = timeLeft <= 10;
  const aliveCount = players.filter((p) => p.alive).length;
  const shrinking = elapsed >= 12 && elapsed <= 46 && ringRadius > ringMin + 0.02 && ringRadius < ringStart;
  const recentBump = state.lastBump && elapsed - state.lastBump.at < 0.45 ? state.lastBump : null;
  const showIntro = elapsed < 1.3;
  const winner = aliveCount === 1 ? players.find((p) => p.alive) : null;

  const roster = [...players].sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (!a.alive) return (a.place || 99) - (b.place || 99);
    return Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y);
  });

  const pct = (v) => 50 + (v / ringStart) * 50;

  return (
    <div className={`g-root bm-host ${low ? 'is-low' : ''} ${shrinking ? 'is-shrinking' : ''}`}>
      <header className="bm-host-head">
        <div className="bm-host-brand">
          <span className="bm-host-brand-icon" aria-hidden="true">
            💥
          </span>
          <div>
            <h1>Bumper Bash</h1>
            <p>Bump your friends out. Stay in the ring!</p>
          </div>
        </div>

        <div className={`bm-host-timer ${low ? 'is-low' : ''}`}>
          <span className="micro">TIME</span>
          <b>{Math.ceil(timeLeft)}s</b>
          <div className="bm-host-timer-bar" aria-hidden="true">
            <i style={{ width: `${timeFrac * 100}%` }} />
          </div>
        </div>

        <div className={`bm-host-left ${aliveCount <= 2 ? 'is-hot' : ''}`}>
          <b key={aliveCount}>{aliveCount}</b>
          <span className="micro">STILL IN</span>
        </div>
      </header>

      <div className="bm-host-body">
        <section className="bm-host-stage" aria-label="Bumper ring">
          <div className="bm-host-arena">
            <div className="bm-host-floor" style={{ width: `${ringPct}%`, height: `${ringPct}%` }}>
              <span className="bm-host-floor-ring" aria-hidden="true" />
              <span className="bm-host-floor-ring is-inner" aria-hidden="true" />
              <span className="bm-host-floor-dot bm-host-floor-dot-a" aria-hidden="true" />
              <span className="bm-host-floor-dot bm-host-floor-dot-b" aria-hidden="true" />
              <span className="bm-host-floor-dot bm-host-floor-dot-c" aria-hidden="true" />
            </div>

            <span className={`bm-host-shrink-tag ${shrinking ? 'is-on' : ''}`}>RING SHRINKING!</span>

            {players.map((p) => {
              const left = pct(p.x);
              const top = pct(p.y);
              const speed = Math.hypot(p.vx || 0, p.vy || 0);
              const moving = p.alive && speed > 0.7;
              const hit = p.alive && elapsed - (p.hitAt ?? -99) < 0.4;
              return (
                <div
                  key={p.id}
                  className={`bm-ball ${p.alive ? '' : 'is-out'} ${moving ? 'is-moving' : ''} ${hit ? 'is-hit' : ''} ${
                    p.offline ? 'is-offline' : ''
                  } ${p.id === state.viewerId ? 'is-viewer' : ''}`}
                  style={{ left: `${left}%`, top: `${top}%`, '--c': p.color }}
                >
                  <span className="bm-ball-body">
                    <span className="bm-ball-face">{p.avatar}</span>
                  </span>
                  <span className="bm-ball-name">{p.name}</span>
                </div>
              );
            })}

            {recentBump ? (
              <span
                key={recentBump.at}
                className="bm-spark"
                style={{ left: `${pct(recentBump.x)}%`, top: `${pct(recentBump.y)}%` }}
                aria-hidden="true"
              >
                💥
              </span>
            ) : null}

            {showIntro ? (
              <div className="bm-host-intro" aria-hidden="true">
                <b>BUMP!</b>
              </div>
            ) : null}

            {winner ? (
              <div className="bm-host-winner" role="status">
                <span aria-hidden="true">🏆</span> {winner.name} wins the ring!
              </div>
            ) : null}
          </div>
        </section>

        <aside className="bm-host-side" aria-label="Players">
          <div className="bm-host-side-head">
            <span className="micro">WHO IS STILL IN</span>
            <span className="bm-host-count-chip">{players.length} players</span>
          </div>
          <ol className="bm-host-board">
            {roster.map((p, i) => (
              <li
                key={p.id}
                className={`bm-host-row ${p.alive ? '' : 'is-out'} ${p.place === 1 && !p.alive ? 'is-first' : ''}`}
                style={{ '--c': p.color, '--i': i }}
              >
                <span className="bm-host-rank">
                  {p.alive ? (
                    <i className="bm-host-in-dot" aria-hidden="true" />
                  ) : p.place === 1 ? (
                    '🏆'
                  ) : (
                    `#${p.place || '–'}`
                  )}
                </span>
                <span className="bm-host-row-avatar">{p.avatar}</span>
                <span className="bm-host-row-text">
                  <b>{p.name}</b>
                  <span>
                    {p.alive
                      ? aliveCount <= 3
                        ? 'Hold the middle!'
                        : 'Still in the ring'
                      : p.place === 1
                        ? 'Last one standing!'
                        : `Knocked out · ${ordinal(p.place)} place`}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          <p className="bm-host-tip">The ring shrinks over time. Keep rolling toward the middle!</p>
        </aside>
      </div>
    </div>
  );
}

BumperHost.gameId = 'bumper';
