import { useEffect, useMemo, useRef, useState } from 'react';
import './paint.css';

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'];
const ACCENT = '#7BC62D';

export default function PaintHost({ room, state }) {
  const wrapRef = useRef(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  // Fit the 30×18 floor inside the space we actually have.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setBox((prev) => {
        const w = Math.max(0, Math.floor(r.width));
        const h = Math.max(0, Math.floor(r.height));
        return prev.w === w && prev.h === h ? prev : { w, h };
      });
    };
    measure();
    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
    }
    window.addEventListener('resize', measure);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const players = state?.players || [];
  const sorted = useMemo(
    () => [...players].sort((a, b) => b.tiles - a.tiles || a.slot - b.slot),
    [players]
  );
  const colorBySlot = useMemo(() => {
    const map = {};
    for (const p of players) map[p.slot] = p.color;
    return map;
  }, [players]);
  const totalTiles = players.reduce((n, p) => n + p.tiles, 0);
  const leader = sorted[0] && sorted[0].tiles > 0 ? sorted[0] : null;

  if (!state) return null;

  const { cols, rows, grid } = state;
  const over = state.phase === 'over';
  const timeLeft = Math.max(0, state.timeLeft);
  const secs = Math.ceil(timeLeft);
  const frac = Math.max(0, Math.min(1, timeLeft / (state.duration || 50)));
  const low = timeLeft <= 10 && !over;
  const ratio = cols / rows;
  const floorW = box.w > 0 && box.h > 0 ? Math.max(120, Math.floor(Math.min(box.w, box.h * ratio))) : 0;
  const floorH = floorW ? Math.floor(floorW / ratio) : 0;

  return (
    <div className="g-root painth-root" style={{ '--accent': ACCENT }}>
      <div className="painth-wrap">
        <header className="painth-head">
          <div className="painth-title">
            <span className="painth-title-icon" aria-hidden="true">
              🖌️
            </span>
            <div>
              <span className="micro">Turf battle · {players.length} players</span>
              <h1>Paint Party</h1>
            </div>
          </div>
          <div className="painth-ribbon">
            <span aria-hidden="true">🪣</span> MOST PAINT WINS!
          </div>
          <div className={`painth-clock ${low ? 'is-low' : ''}`} aria-label={`${secs} seconds left`}>
            <span className="micro">Time left</span>
            <div className="painth-clock-num">
              <b key={secs}>{secs}</b>
              <span>s</span>
            </div>
            <div className="painth-clock-bar" aria-hidden="true">
              <i style={{ width: `${frac * 100}%` }} />
            </div>
          </div>
        </header>

        <div className="painth-main">
          <div className="painth-floor-wrap" ref={wrapRef}>
            <div
              className="painth-floor"
              role="img"
              aria-label={`Paint floor: ${totalTiles} of ${cols * rows} tiles painted`}
              style={{
                width: floorW ? `${floorW}px` : '100%',
                height: floorH ? `${floorH}px` : undefined,
                '--cols': cols,
                '--rows': rows,
              }}
            >
              {grid.map((owner, i) => (
                <i
                  key={i}
                  className={`painth-cell ${owner ? 'is-painted' : ''}`}
                  style={owner ? { background: colorBySlot[owner] || '#FFC83D' } : undefined}
                />
              ))}
              {players.map((p) => (
                <span
                  key={p.id}
                  className={`painth-blob ${leader && p.id === leader.id ? 'is-leader' : ''} ${
                    p.offline ? 'is-offline' : ''
                  }`}
                  style={{
                    left: `${(p.x / cols) * 100}%`,
                    top: `${(p.y / rows) * 100}%`,
                    '--c': p.color,
                  }}
                >
                  <i className="painth-blob-avatar" aria-hidden="true">
                    {p.avatar}
                  </i>
                  <span className="painth-blob-name">{p.name}</span>
                </span>
              ))}
            </div>
            {over ? (
              <div className="painth-over g-pop">
                <span>TIME’S UP!</span>
              </div>
            ) : null}
          </div>

          <aside className="painth-side sticker" aria-label="Live scores">
            <header className="painth-side-head">
              <span className="micro">Live scores</span>
              <span className="painth-total">{totalTiles} tiles painted</span>
            </header>
            <ol className="painth-scores">
              {sorted.map((p, i) => {
                const pct = totalTiles > 0 ? (p.tiles / totalTiles) * 100 : 0;
                const isLeader = Boolean(leader && p.id === leader.id);
                return (
                  <li
                    key={p.id}
                    className={`painth-score ${isLeader ? 'is-leader' : ''} ${p.offline ? 'is-offline' : ''}`}
                    style={{ '--c': p.color }}
                  >
                    <span className="painth-rank">{isLeader ? '👑' : ORDINALS[i] || i + 1}</span>
                    <span className="painth-avatar" aria-hidden="true">
                      {p.avatar}
                    </span>
                    <div className="painth-score-body">
                      <div className="painth-score-top">
                        <b className="painth-score-name">
                          {p.name}
                          {p.offline ? ' (away)' : ''}
                        </b>
                        <span className="painth-score-num">
                          <b key={p.tiles}>{p.tiles}</b> tiles
                        </span>
                      </div>
                      <div className="painth-bar" aria-hidden="true">
                        <i style={{ width: `${Math.max(p.tiles > 0 ? 4 : 0, pct)}%` }} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            <p className="painth-side-tip">
              Roll over blank floor to claim it. Roll over a rival’s colour to paint it yours!
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}

PaintHost.gameId = 'paint';
