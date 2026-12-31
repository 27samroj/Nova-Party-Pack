import { useEffect, useRef, useState } from 'react';
import { GAMES, GAME_BY_ID, MAX_PLAYERS } from '../../shared/games.js';
import Logo from '../components/Logo.jsx';
import GameArt from '../components/GameArt.jsx';

function Bulbs({ count = 14 }) {
  return (
    <span className="bb-bulbs" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <i key={i} />
      ))}
    </span>
  );
}

export default function HostLobby({ room, actions }) {
  const selected = GAME_BY_ID[room.selectedGame] || GAMES[0];
  const onlineCount = room.players.filter((p) => p.connected).length;
  const tooFew = onlineCount < selected.minPlayers;
  const tooMany = onlineCount > selected.maxPlayers;
  const canStart = !tooFew && !tooMany && onlineCount > 0;
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef(null);
  const hostName = window.location.host;

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  const inviteLink = `${window.location.origin}${window.location.pathname}?join=${room.code}`;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
    } catch {
      /* clipboard can be blocked */
    }
    setCopied(true);
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 1600);
  };

  const handleEnd = () => {
    if (window.confirm('End the party for everyone?')) actions.leaveParty();
  };

  const emptySeats = Math.max(0, Math.min(4 - room.players.length, 4));

  return (
    <div className="hostlobby">
      <header className="hl-top">
        <Logo light />
        <div className="hl-top-mid">
          <span className="hl-role-pill">📺 HOST SCREEN</span>
          <span className="hl-top-note">You are hosting. Your friends play on their phones.</span>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={handleEnd}>
          End party
        </button>
      </header>

      <section className="hl-join bb-panel">
        <Bulbs count={24} />
        <div className="bb-screen hl-join-screen">
          <div className="hl-join-text">
            <span className="hl-step">STEP 1 · GET EVERYONE IN</span>
            <h1 className="bb-title hl-join-title">
              ON YOUR PHONE, OPEN
              <br />
              <span className="hl-url">{hostName}</span>
            </h1>
            <p className="hl-join-or">and type this code</p>
            <button type="button" className="chip-btn hl-copy" onClick={copyLink}>
              {copied ? 'COPIED ✓' : 'COPY INVITE LINK'}
            </button>
          </div>
          <div className="hl-code" aria-label={`Party code ${room.code}`}>
            {room.code.split('').map((ch, i) => (
              <span key={i} className="hl-letter" style={{ '--d': `${i * 0.12}s` }}>
                {ch}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="hl-crew">
        <div className="hl-section-head">
          <h2 className="bb-title hl-heading">
            PLAYERS <span className="hl-count">{onlineCount}/{MAX_PLAYERS}</span>
          </h2>
          <span className="hint hl-hint">
            {onlineCount === 0 ? 'Nobody yet. Read out the code!' : 'As players join, they pop up here.'}
          </span>
        </div>
        <ul className="hl-players">
          {room.players.map((p) => (
            <li key={p.id} className={`hl-player ${p.connected ? '' : 'is-offline'}`} style={{ '--c': p.color }}>
              <span className="hl-avatar">{p.avatar}</span>
              <b>{p.name}</b>
              {p.partyScore > 0 ? <i className="hl-stars">★ {p.partyScore}</i> : null}
            </li>
          ))}
          {Array.from({ length: emptySeats }).map((_, i) => (
            <li key={`empty-${i}`} className="hl-player is-empty">
              <span className="hl-avatar">?</span>
              <b>Open seat</b>
            </li>
          ))}
        </ul>
      </section>

      <section className="hl-games">
        <div className="hl-section-head">
          <h2 className="bb-title hl-heading">PICK A GAME</h2>
          <span className="hint hl-hint">Tap a game, then hit Launch.</span>
        </div>
        <div className="hl-game-grid">
          {GAMES.map((g) => {
            const on = room.selectedGame === g.id;
            const tooBig = onlineCount > g.maxPlayers;
            return (
              <button
                key={g.id}
                type="button"
                className={`hl-game bb-panel ${on ? 'is-on' : ''} ${tooBig ? 'is-too-big' : ''}`}
                style={{ '--accent': g.color }}
                onClick={() => actions.selectGame(g.id)}
                aria-pressed={on}
              >
                <Bulbs count={8} />
                <span className="bb-screen hl-game-screen">
                  <GameArt id={g.id} name={g.name} />
                  <span className="hl-game-shade" aria-hidden="true" />
                  {g.isNew ? <span className="hl-new">NEW</span> : null}
                  {on ? <span className="hl-on-tag">✓ PICKED</span> : null}
                  <span className="hl-game-label">
                    <span className="hl-game-icon">{g.icon}</span>
                    <span className="hl-game-text">
                      <span className="hl-game-name bb-title">{g.name}</span>
                      <span className="hl-game-meta">{g.playersLabel}</span>
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="hl-launch bb-panel" style={{ '--accent': selected.color }}>
        <Bulbs count={26} />
        <div className="bb-screen hl-launch-screen">
          <div className="hl-launch-art">
            <GameArt id={selected.id} name={selected.name} />
            <span className="hl-launch-shade" aria-hidden="true" />
            <span className="hl-launch-icon">{selected.icon}</span>
            <span className="hl-launch-genre">{selected.genre}</span>
          </div>
          <div className="hl-launch-body">
            <span className="micro hl-launch-kicker">
              ON THE BIG SCREEN · {selected.playersLabel}
            </span>
            <h2 className="bb-title hl-launch-name">{selected.name}</h2>
            <p className="hl-launch-desc">{selected.long}</p>
            <p className="hl-hostnote">
              <b>On this screen:</b> {selected.hostNote}
            </p>
            <ul className="how-list">
              {selected.how.map((step, i) => (
                <li key={i}>
                  <span>{String(i + 1).padStart(2, '0')}</span>
                  {step}
                </li>
              ))}
            </ul>
          </div>
          <div className="hl-launch-cta">
            <button
              type="button"
              className="btn btn-primary btn-xl launch-btn"
              disabled={!canStart}
              onClick={actions.startGame}
            >
              LAUNCH {selected.name.toUpperCase()}
              <span className="btn-arrow">▶</span>
            </button>
            {onlineCount === 0 ? <p className="hint">Waiting for players to join.</p> : null}
            {onlineCount > 0 && tooFew ? (
              <p className="hint">
                Needs {selected.minPlayers - onlineCount} more player
                {selected.minPlayers - onlineCount > 1 ? 's' : ''} to launch.
              </p>
            ) : null}
            {tooMany ? (
              <p className="hint warn">
                Too many players ({onlineCount}/{selected.maxPlayers}) for this game.
              </p>
            ) : null}
            {canStart ? <p className="hint ok">Crew locked in. Launch when you are ready!</p> : null}
          </div>
        </div>
      </section>
    </div>
  );
}
