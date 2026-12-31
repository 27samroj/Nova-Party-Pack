import { useEffect, useRef } from 'react';
import Joystick from '../components/Joystick.jsx';
import './bumper.css';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

export default function BumperGame({ room, me, state, send }) {
  const vecRef = useRef({ x: 0, y: 0 });
  const sendRef = useRef(send);
  sendRef.current = send;
  const playing = state?.phase === 'playing';

  // Keep the server fed with the current stick direction while the round is live.
  useEffect(() => {
    const id = setInterval(() => {
      const v = vecRef.current;
      if (v.x !== 0 || v.y !== 0) sendRef.current({ type: 'move', x: v.x, y: v.y });
    }, 120);
    return () => clearInterval(id);
  }, []);

  // Stop rolling when the round ends.
  useEffect(() => {
    if (playing) return undefined;
    vecRef.current = { x: 0, y: 0 };
    sendRef.current({ type: 'move', x: 0, y: 0 });
    return undefined;
  }, [playing]);

  if (!state) return null;

  const players = state.players || [];
  const mine = players.find((p) => p.id === me.id) || null;
  const aliveList = players.filter((p) => p.alive);
  const timeLeft = Math.max(0, state.timeLeft || 0);
  const duration = state.duration || 120;
  const timeFrac = clamp(timeLeft / duration, 0, 1);
  const low = timeLeft <= 10;
  const alive = mine ? mine.alive : true;
  const ringStart = state.ringStart || 10;
  const ringPct = clamp((state.ringRadius || ringStart) / ringStart, 0.05, 1) * 100;

  const onMove = (x, y) => {
    vecRef.current = { x, y };
    sendRef.current({ type: 'move', x, y });
  };

  const roster = [...players].sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (!a.alive) return (a.place || 99) - (b.place || 99);
    return Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y);
  });

  return (
    <div className={`g-root bm-phone ${alive ? '' : 'is-out'} ${low ? 'is-low' : ''}`} style={{ '--c': me.color }}>
      <div className="g-scroll bm-phone-scroll">
        <header className="bm-phone-head">
          <div className="bm-phone-timer">
            <div className="bm-phone-timer-row">
              <span className="micro">TIME LEFT</span>
              <b className={low ? 'is-low' : ''}>{Math.ceil(timeLeft)}s</b>
            </div>
            <div className="g-timer">
              <i style={{ width: `${timeFrac * 100}%` }} />
            </div>
          </div>
          <div className={`bm-phone-alive ${aliveList.length <= 2 ? 'is-hot' : ''}`}>
            <span className="micro">STILL IN</span>
            <b key={aliveList.length}>{aliveList.length}</b>
          </div>
        </header>

        <div className="bm-radar" aria-hidden="true">
          <span className="bm-radar-ring" style={{ width: `${ringPct}%`, height: `${ringPct}%` }} />
          <span className="bm-radar-dot bm-radar-dot-a" />
          <span className="bm-radar-dot bm-radar-dot-b" />
          <span className="bm-radar-dot bm-radar-dot-c" />
          {players.map((p) =>
            p.alive ? (
              <i
                key={p.id}
                className={`bm-radar-ball ${p.id === me.id ? 'is-me' : ''}`}
                style={{
                  left: `${50 + (p.x / ringStart) * 46}%`,
                  top: `${50 + (p.y / ringStart) * 46}%`,
                  '--c': p.color,
                }}
              >
                {p.avatar}
              </i>
            ) : null
          )}
        </div>

        {alive ? (
          <>
            <div className="bm-phone-callout g-pop" key="in">
              <span className="bm-phone-avatar" style={{ '--c': me.color }}>
                {me.avatar}
              </span>
              <div>
                <b>You&apos;re in the ring!</b>
                <span>Push the stick and ram your friends. Stay away from the edge!</span>
              </div>
            </div>
            <div className="bm-phone-controls">
              <Joystick onChange={onMove} color="#F2545B" label="ROLL" disabled={!playing} />
            </div>
            <p className="bm-phone-hint">Tip: bump friends from the side to send them flying. The ring gets smaller!</p>
          </>
        ) : (
          <div className="bm-phone-out g-pop" key="out">
            <span className="bm-phone-out-emoji" aria-hidden="true">
              💫
            </span>
            <b>You bounced out!</b>
            <span className="bm-phone-out-place">
              {mine?.place && mine.place > 1 ? `${ordinal(mine.place)} place` : 'Watching the ring…'}
            </span>
            <p>{playing ? 'Cheer for the last one still in!' : 'What a round!'}</p>
          </div>
        )}

        <ul className="bm-phone-roster" aria-label="Players">
          {roster.map((p) => (
            <li
              key={p.id}
              className={`bm-phone-row ${p.alive ? '' : 'is-out'} ${p.id === me.id ? 'is-me' : ''}`}
              style={{ '--c': p.color }}
            >
              <span className="bm-phone-row-avatar">{p.avatar}</span>
              <span className="bm-phone-row-name">
                {p.name}
                {p.id === me.id ? <em className="you-tag">YOU</em> : null}
              </span>
              <span className="bm-phone-row-tag">
                {p.alive ? 'IN' : p.place ? `${ordinal(p.place)} place` : 'OUT'}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

BumperGame.gameId = 'bumper';
