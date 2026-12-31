import { useCallback, useEffect, useMemo, useRef } from 'react';
import Joystick from '../components/Joystick.jsx';
import './paint.css';

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'];
const BLANK = '#FFFBF2';
const GRID_SCALE = 12;
const ACCENT = '#7BC62D';

export default function PaintGame({ room, me, state, send }) {
  const canvasRef = useRef(null);
  const sendRef = useRef(send);
  sendRef.current = send;
  const vecRef = useRef({ x: 0, y: 0 });

  const playing = Boolean(state && state.phase === 'playing' && state.timeLeft > 0);
  const playingRef = useRef(playing);
  playingRef.current = playing && Boolean(me?.id);

  // Re-send the held direction so the server keeps rolling us even if a packet drops.
  useEffect(() => {
    const id = setInterval(() => {
      if (!playingRef.current) return;
      const v = vecRef.current;
      if (v.x !== 0 || v.y !== 0) sendRef.current({ type: 'move', x: v.x, y: v.y });
    }, 120);
    return () => clearInterval(id);
  }, []);

  // Let go of the stick when the round ends.
  useEffect(() => {
    if (playing) return;
    vecRef.current = { x: 0, y: 0 };
  }, [playing]);

  const handleMove = useCallback((x, y) => {
    vecRef.current = { x, y };
    if (playingRef.current) sendRef.current({ type: 'move', x, y });
  }, []);

  const players = state?.players || [];
  const mine = players.find((p) => p.id === me?.id) || null;
  const sorted = useMemo(
    () => [...players].sort((a, b) => b.tiles - a.tiles || a.slot - b.slot),
    [players]
  );
  const myRank = mine ? sorted.findIndex((p) => p.id === mine.id) + 1 : 0;
  const totalTiles = players.reduce((n, p) => n + p.tiles, 0);

  // Live mini floor preview on a small canvas.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !state || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { cols, rows, grid } = state;
    const w = cols * GRID_SCALE;
    const h = rows * GRID_SCALE;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;

    ctx.fillStyle = BLANK;
    ctx.fillRect(0, 0, w, h);

    const colors = {};
    for (const p of state.players) colors[p.slot] = p.color;
    for (let i = 0; i < grid.length; i += 1) {
      const owner = grid[i];
      if (!owner) continue;
      ctx.fillStyle = colors[owner] || '#FFC83D';
      const cx = i % cols;
      const cy = (i / cols) | 0;
      ctx.fillRect(cx * GRID_SCALE, cy * GRID_SCALE, GRID_SCALE + 0.5, GRID_SCALE + 0.5);
    }

    const sx = w / cols;
    const sy = h / rows;
    for (const p of state.players) {
      if (p.offline || p.id === me.id) continue;
      ctx.beginPath();
      ctx.arc(p.x * sx, p.y * sy, 6, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#2B1B5A';
      ctx.stroke();
    }
    if (mine) {
      ctx.beginPath();
      ctx.arc(mine.x * sx, mine.y * sy, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = mine.color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(mine.x * sx, mine.y * sy, 9.5, 0, Math.PI * 2);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#2B1B5A';
      ctx.stroke();
    }
  }, [state, mine, me]);

  if (!state || !mine) return null;

  const timeLeft = Math.max(0, state.timeLeft);
  const frac = Math.max(0, Math.min(1, timeLeft / (state.duration || 50)));
  const secs = Math.ceil(timeLeft);
  const low = timeLeft <= 10 && state.phase === 'playing';
  const rankWord = ORDINALS[myRank - 1] || `#${myRank}`;
  const rankText = myRank === 1 ? 'You lead the floor!' : `You’re ${rankWord} of ${players.length}`;
  const pct = totalTiles > 0 ? Math.round((mine.tiles / totalTiles) * 100) : 0;

  return (
    <div className="g-root paintp-root" style={{ '--accent': ACCENT }}>
      <span className="paintp-splotch paintp-splotch-a" aria-hidden="true" />
      <span className="paintp-splotch paintp-splotch-b" aria-hidden="true" />

      <div className="paintp-wrap">
        <header className="paintp-top">
          <span className="paintp-badge">
            <span aria-hidden="true">🖌️</span> Paint Party
          </span>
          <div className={`paintp-clock ${low ? 'is-low' : ''}`} aria-label={`${secs} seconds left`}>
            <span className="paintp-clock-num" key={secs}>
              {secs}
            </span>
            <span className="paintp-clock-unit">s</span>
          </div>
        </header>
        <div className={`paintp-timerbar ${low ? 'is-low' : ''}`} aria-hidden="true">
          <i style={{ width: `${frac * 100}%` }} />
        </div>

        <section className="paintp-hero sticker" style={{ '--c': mine.color }}>
          <span className="paintp-blob" aria-hidden="true">
            {me.avatar}
          </span>
          <div className="paintp-hero-text">
            <span className="micro">Your paint</span>
            <div className="paintp-count">
              <b key={mine.tiles}>{mine.tiles}</b>
              <span>tiles</span>
            </div>
          </div>
          <div className="paintp-rankbox">
            <span className="paintp-rank">{rankText}</span>
            <span className="paintp-share">{pct}% of the floor</span>
          </div>
        </section>

        <section className="paintp-map sticker">
          <canvas ref={canvasRef} className="paintp-canvas" aria-label="Live preview of the floor" />
          <span className="paintp-map-tag micro">Live floor</span>
        </section>

        <ul className="paintp-roster" aria-label="Scores">
          {sorted.map((p, i) => (
            <li
              key={p.id}
              className={`paintp-chip ${p.id === me.id ? 'is-me' : ''} ${p.offline ? 'is-offline' : ''}`}
              style={{ '--c': p.color }}
            >
              <span className="paintp-chip-rank">{i === 0 && p.tiles > 0 ? '👑' : i + 1}</span>
              <span className="paintp-chip-avatar" aria-hidden="true">
                {p.avatar}
              </span>
              <span className="paintp-chip-name">{p.id === me.id ? 'You' : p.name}</span>
              <b className="paintp-chip-tiles">{p.tiles}</b>
            </li>
          ))}
        </ul>

        <div className="paintp-pad">
          <Joystick
            onChange={handleMove}
            color={ACCENT}
            label={playing ? 'Roll to paint' : "Time's up"}
            disabled={!playing}
          />
          <p className="paintp-tip">
            {playing
              ? 'Push the stick. Every tile you roll over turns your colour.'
              : 'Time’s up! Check the big screen for the winner.'}
          </p>
        </div>
      </div>

      {!playing ? (
        <div className="paintp-over" role="status">
          <div className="paintp-over-card sticker">
            <span className="paintp-over-emoji" aria-hidden="true">
              🎨
            </span>
            <h2>TIME’S UP!</h2>
            <p>
              You painted <b>{mine.tiles}</b> tiles and finished <b>{rankWord}</b>.
            </p>
            <p className="paintp-over-sub">Results are rolling in on the big screen…</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

PaintGame.gameId = 'paint';
