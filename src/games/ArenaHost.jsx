import { useId } from 'react';
import './arena.css';

// Must match the server's pillar list (x, z).
const PILLARS = [
  [-10, -8], [10, -8], [-10, 8], [10, 8],
  [0, 0], [-17, 0], [17, 0], [0, -15], [0, 15],
];
const PILLAR_ACCENTS = ['#FF5C9A', '#11B5A4', '#FFC83D', '#6C4CF1', '#FF7A3D', '#3FA9FF'];
const MAX_SHOT_TTL = 0.22;

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function hpColor(hp) {
  if (hp <= 34) return '#EF3E5B';
  if (hp <= 66) return '#F5A623';
  return '#7BC62D';
}

function fmtTime(seconds) {
  const t = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

export default function ArenaHost({ state }) {
  const uid = useId().replace(/:/g, '');
  if (!state || !Array.isArray(state.combatants)) return null;

  const combatants = state.combatants;
  const shots = Array.isArray(state.shots) ? state.shots : [];
  const feed = [...(state.killFeed || [])].reverse().slice(0, 5);
  const killsToWin = state.killsToWin || 15;
  const duration = state.duration || 90;
  const timeLeft = Math.max(0, state.timeLeft ?? 0);
  const lowTime = timeLeft <= 10;
  const timePct = clamp((timeLeft / Math.max(1, duration)) * 100, 0, 100);

  const board = [...combatants].sort(
    (a, b) => b.kills - a.kills || a.deaths - b.deaths || (a.isBot ? 1 : 0) - (b.isBot ? 1 : 0)
  );
  const topKills = Math.max(1, board[0]?.kills || 1);
  const aliveCount = combatants.filter((c) => c.alive).length;

  return (
    <div className="g-root arena-host">
      <div className="arena-host-mapwrap">
        <div className="arena-host-mapcard">
          <svg
            className="arena-host-map"
            viewBox="-27.5 -27.5 55 55"
            role="img"
            aria-label="Live map of the Laser Tag arena"
          >
            <defs>
              <pattern id={`${uid}-grid`} width="4" height="4" patternUnits="userSpaceOnUse">
                <path d="M 4 0 L 0 0 0 4" fill="none" stroke="rgba(43,27,90,0.09)" strokeWidth="0.16" />
              </pattern>
              <clipPath id={`${uid}-clip`}>
                <rect x="-26.4" y="-26.4" width="52.8" height="52.8" rx="2.4" />
              </clipPath>
            </defs>

            {/* Arena floor */}
            <rect x="-26.6" y="-26.6" width="53.2" height="53.2" rx="3" fill="#FFF8E8" stroke="#2B1B5A" strokeWidth="0.7" />
            <rect x="-26.4" y="-26.4" width="52.8" height="52.8" rx="2.4" fill={`url(#${uid}-grid)`} />
            <rect
              x="-26"
              y="-26"
              width="52"
              height="52"
              rx="2"
              fill="none"
              stroke="var(--accent, #FF5C9A)"
              strokeWidth="0.5"
              strokeDasharray="1.8 1.4"
              strokeLinecap="round"
              opacity="0.9"
            />
            <circle cx="0" cy="0" r="12" fill="none" stroke="rgba(43,27,90,0.08)" strokeWidth="0.35" />
            <circle cx="0" cy="0" r="5.5" fill="rgba(17,181,164,0.12)" stroke="#11B5A4" strokeWidth="0.35" strokeDasharray="1.1 0.8" />
            <text x="0" y="-3.8" textAnchor="middle" className="arena-host-mapmark">
              CENTRE
            </text>

            {/* Pillars */}
            {PILLARS.map(([px, pz], i) => {
              const accent = PILLAR_ACCENTS[i % PILLAR_ACCENTS.length];
              return (
                <g key={`${px}:${pz}`} transform={`translate(${px} ${pz})`}>
                  <circle cx="0.28" cy="0.36" r="1.35" fill="rgba(43,27,90,0.16)" />
                  <circle r="1.35" fill="#E9E1FF" stroke="#2B1B5A" strokeWidth="0.3" />
                  <circle r="0.72" fill={accent} stroke="#2B1B5A" strokeWidth="0.2" />
                  <circle cx="-0.34" cy="-0.38" r="0.2" fill="rgba(255,255,255,0.75)" />
                </g>
              );
            })}

            {/* Shots + impacts */}
            <g clipPath={`url(#${uid}-clip)`}>
              {shots.map((shot) => {
                if (!shot?.from || !shot?.to) return null;
                const k = clamp((shot.ttl ?? MAX_SHOT_TTL) / MAX_SHOT_TTL, 0, 1);
                const color = shot.color || '#FF5C9A';
                const [fx, , fz] = shot.from;
                const [tx, , tz] = shot.to;
                const opacity = 0.25 + k * 0.75;
                return (
                  <g key={shot.id} opacity={opacity}>
                    <line x1={fx} y1={fz} x2={tx} y2={tz} stroke={color} strokeWidth="1.15" strokeLinecap="round" opacity="0.28" />
                    <line x1={fx} y1={fz} x2={tx} y2={tz} stroke={color} strokeWidth="0.34" strokeLinecap="round" />
                    {shot.hit ? (
                      <>
                        <circle cx={tx} cy={tz} r={1.3 + (1 - k) * 1.8} fill="none" stroke={color} strokeWidth="0.34" />
                        <circle cx={tx} cy={tz} r={0.55 + (1 - k) * 0.7} fill={color} opacity="0.7" />
                      </>
                    ) : null}
                  </g>
                );
              })}
            </g>

            {/* Combatants */}
            {combatants.map((c, idx) => {
              if (!c.alive) {
                return (
                  <g key={c.id} transform={`translate(${c.x} ${c.z})`} className="arena-host-out">
                    <circle r="1.25" fill="rgba(255,255,255,0.82)" stroke="#2B1B5A" strokeWidth="0.24" strokeDasharray="0.55 0.45" />
                    <text y="0.1" textAnchor="middle" dominantBaseline="central" className="arena-host-count">
                      {Math.max(0, c.respawnIn || 0).toFixed(1)}
                    </text>
                    <text y="2.75" textAnchor="middle" className="arena-host-name">
                      {c.name}
                    </text>
                  </g>
                );
              }
              const hp = clamp(c.hp, 0, 100);
              const yaw = c.yaw || 0;
              const fx = -Math.sin(yaw);
              const fz = -Math.cos(yaw);
              const color = c.color || '#FF5C9A';
              return (
                <g key={c.id} transform={`translate(${c.x} ${c.z})`} opacity={c.offline ? 0.4 : 1}>
                  <g className="arena-host-bob" style={{ '--i': idx }}>
                    <circle r="2.15" fill={color} opacity="0.16" />
                    <line
                      x1={fx * 0.7}
                      y1={fz * 0.7}
                      x2={fx * 2.15}
                      y2={fz * 2.15}
                      stroke="#2B1B5A"
                      strokeWidth="0.34"
                      strokeLinecap="round"
                    />
                    <circle cx={fx * 2.3} cy={fz * 2.3} r="0.3" fill="#2B1B5A" />
                    {hp <= 34 ? <circle className="arena-host-hurt" r="1.65" fill="none" stroke="#EF3E5B" strokeWidth="0.24" /> : null}
                    <circle r="1.2" fill={color} stroke="#2B1B5A" strokeWidth="0.34" />
                    <circle cx="-0.36" cy="-0.38" r="0.3" fill="rgba(255,255,255,0.5)" />
                    <text y="0.1" textAnchor="middle" dominantBaseline="central" className="arena-host-emoji">
                      {c.avatar || '🙂'}
                    </text>
                    <rect x="-1.3" y="-2.25" width="2.6" height="0.46" rx="0.23" fill="rgba(43,27,90,0.2)" />
                    <rect
                      x="-1.3"
                      y="-2.25"
                      width={Math.max(0.1, (2.6 * hp) / 100)}
                      height="0.46"
                      rx="0.23"
                      fill={hpColor(hp)}
                      stroke="#2B1B5A"
                      strokeWidth="0.09"
                    />
                    <text y="2.95" textAnchor="middle" className="arena-host-name">
                      {c.name}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>

          <div className="arena-host-mapbadge">
            <span className="arena-host-live">
              <i />
              LIVE ARENA
            </span>
            <span className="arena-host-alive">
              {aliveCount} / {combatants.length} in the ring
            </span>
          </div>
        </div>
      </div>

      <aside className="arena-host-side">
        <header className="arena-host-head">
          <div>
            <span className="micro">BIG SCREEN · DEATHMATCH</span>
            <h1>LASER TAG</h1>
          </div>
          <span className="arena-host-goalpill">🎯 {killsToWin} tags to win</span>
        </header>

        <div className={`arena-host-timer ${lowTime ? 'is-low' : ''}`}>
          <div className="arena-host-timer-row">
            <span className="micro">TIME LEFT</span>
            <b>{fmtTime(timeLeft)}</b>
          </div>
          <div className="g-timer">
            <i style={{ width: `${timePct}%` }} />
          </div>
        </div>

        <section className="arena-host-panel">
          <div className="arena-host-panel-head">
            <span className="micro">SCOREBOARD</span>
            <span className="arena-host-panel-tag">{duration}s match</span>
          </div>
          <ol className="arena-host-board">
            {board.map((c, i) => {
              const width = Math.max(4, Math.round((c.kills / Math.max(1, Math.max(topKills, 1))) * 100));
              return (
                <li key={c.id} className={`arena-host-row ${c.alive ? '' : 'is-out'}`} style={{ '--c': c.color || '#FF5C9A', '--i': i }}>
                  <span className="arena-host-rank">{i === 0 && c.kills > 0 ? '👑' : i + 1}</span>
                  <span className="arena-host-avatar" style={{ '--c': c.color || '#FF5C9A' }}>
                    {c.avatar || '🙂'}
                  </span>
                  <div className="arena-host-who">
                    <span className="arena-host-name-text">
                      {c.name}
                      {c.isBot ? <em className="bot-tag">BOT</em> : null}
                      {!c.alive ? <em className="arena-host-outtag">OUT</em> : null}
                    </span>
                    <span className="arena-host-bar">
                      <i style={{ width: `${width}%` }} />
                    </span>
                  </div>
                  <span className="arena-host-kills" key={c.kills}>
                    {c.kills}
                    <small>tags</small>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="arena-host-panel arena-host-feedpanel">
          <div className="arena-host-panel-head">
            <span className="micro">TAG FEED</span>
            <span className="arena-host-panel-tag">💥</span>
          </div>
          {feed.length ? (
            <ul className="arena-host-feed">
              {feed.map((k) => (
                <li key={k.id} className="arena-host-feed-item" style={{ '--kc': k.killerColor || '#FF5C9A', '--vc': k.victimColor || '#FF5C9A' }}>
                  <b>{k.killerName}</b>
                  <span aria-hidden="true">💥</span>
                  <b>{k.victimName}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="arena-host-empty">No tags yet. The bots are warming up…</p>
          )}
        </section>
      </aside>
    </div>
  );
}

ArenaHost.gameId = 'arena';
