import { useEffect, useMemo, useState } from 'react';
import { GAMES, AVATARS, PLAYER_COLORS } from '../../shared/games.js';
import { randomIdentity, cleanCode } from '../lib/fun.js';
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

export default function Landing({ identity, onIdentityChange, onHost, onJoin, busy, connected }) {
  const initialCode = useMemo(() => {
    try {
      const raw = new URLSearchParams(window.location.search).get('join') || '';
      return cleanCode(raw);
    } catch {
      return '';
    }
  }, []);

  const [name, setName] = useState(identity.name || '');
  const [avatar, setAvatar] = useState(identity.avatar);
  const [color, setColor] = useState(identity.color);
  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState('');
  const [diceTick, setDiceTick] = useState(0);

  useEffect(() => {
    onIdentityChange({ name, avatar, color });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, avatar, color]);

  const shuffle = () => {
    const next = randomIdentity({ name, avatar, color });
    setName(next.name);
    setAvatar(next.avatar);
    setColor(next.color);
    setDiceTick((t) => t + 1);
  };

  const handleHost = () => {
    if (busy) return;
    if (!connected) {
      setError('Still connecting. Try again in a second.');
      return;
    }
    setError('');
    onHost();
  };

  const handleJoin = (event) => {
    event.preventDefault();
    if (busy) return;
    if (!connected) {
      setError('Still connecting. Try again in a second.');
      return;
    }
    if (!name.trim()) {
      setError('Pick a player name first.');
      return;
    }
    const clean = cleanCode(code);
    if (clean.length !== 4) {
      setError('Party codes are 4 letters. Check the code on the big screen.');
      return;
    }
    setError('');
    onJoin(clean, { name: name.trim().slice(0, 14), avatar, color });
  };

  const waiting = busy || !connected;
  const marqueeGames = GAMES.slice(0, 11);

  return (
    <div className="landing">
      <header className="landing-nav">
        <Logo light />
        <span className="landing-nav-note">
          <i className={`landing-dot ${connected ? 'is-on' : ''}`} />
          {connected ? 'Game night is on' : 'Connecting…'}
        </span>
      </header>

      <main className="landing-main">
        <section className="hero">
          <span className="hero-kicker">★ PARTY GAMES FOR YOUR CREW ★</span>
          <h1 className="hero-title bb-title">
            <span className="hero-the">THE</span> NOVA PARTY
            <br />
            <span className="hero-pack">PACK</span>
          </h1>
          <p className="hero-lede">
            Put this page on a laptop or TV and start a party. Friends join from their phones with a
            4-letter code. No app. No sign-up. {GAMES.length} games ready to go.
          </p>
          <div className="hero-badges">
            <span className="hero-badge">
              <b>{GAMES.length}</b> games
            </span>
            <span className="hero-badge">
              up to <b>10</b> players
            </span>
            <span className="hero-badge">
              <b>0</b> downloads
            </span>
          </div>
        </section>

        <section className="entry-grid">
          <article className="host-card bb-panel">
            <Bulbs count={16} />
            <div className="bb-screen host-card-screen">
              <span className="host-card-kicker">ON A LAPTOP OR TV</span>
              <h2 className="host-card-title bb-title">HOST A PARTY</h2>
              <div className="host-card-art" aria-hidden="true">
                <span className="host-thumb host-thumb-a">
                  <GameArt id="racing" />
                </span>
                <span className="host-thumb host-thumb-b">
                  <GameArt id="paint" />
                </span>
                <span className="host-thumb host-thumb-c">
                  <GameArt id="micro" />
                </span>
                <span className="host-art-spark host-art-spark-a">✦</span>
                <span className="host-art-spark host-art-spark-b">★</span>
              </div>
              <p className="host-card-text">
                This screen runs the show. You pick the games and everybody else plays on their own
                phone. You do not play from this screen.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-xl host-cta"
                onClick={handleHost}
                disabled={waiting}
              >
                {busy ? 'OPENING…' : 'START A PARTY ON THIS SCREEN'}
                <span className="btn-arrow">→</span>
              </button>
              <ol className="host-steps">
                <li>
                  <b>1</b> Start the party
                </li>
                <li>
                  <b>2</b> Read out the 4-letter code
                </li>
                <li>
                  <b>3</b> Pick a game and hit launch
                </li>
              </ol>
            </div>
          </article>

          <form className="join-card bb-panel" onSubmit={handleJoin}>
            <Bulbs count={16} />
            <div className="bb-screen join-card-screen">
              <div className="join-card-head">
                <div>
                  <span className="join-card-kicker">ON YOUR PHONE</span>
                  <h2 className="join-card-title bb-title">JOIN A PARTY</h2>
                </div>
                <button type="button" className="chip-btn" onClick={shuffle} key={diceTick}>
                  🎲 SURPRISE ME
                </button>
              </div>
              <p className="join-card-text">Look at the big screen and type the code you see there.</p>

              <label className="field-label" htmlFor="party-code">
                Party code
              </label>
              <input
                id="party-code"
                className="code-input"
                value={code}
                onChange={(e) => setCode(cleanCode(e.target.value))}
                placeholder="CODE"
                maxLength={4}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck="false"
              />

              <label className="field-label" htmlFor="player-name">
                Your name
              </label>
              <div className="name-row">
                <input
                  id="player-name"
                  className="text-input"
                  value={name}
                  maxLength={14}
                  onChange={(e) => setName(e.target.value.slice(0, 14))}
                  placeholder="What should we call you?"
                  autoComplete="off"
                  spellCheck="false"
                />
                <span className="char-count">{name.trim().length}/14</span>
              </div>

              <label className="field-label">Pick an avatar</label>
              <div className="avatar-grid" role="radiogroup" aria-label="Avatar">
                {AVATARS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    role="radio"
                    aria-checked={avatar === a}
                    aria-label={`Avatar ${a}`}
                    className={`avatar-pick ${avatar === a ? 'is-on' : ''}`}
                    style={{ '--c': color }}
                    onClick={() => setAvatar(a)}
                  >
                    {a}
                  </button>
                ))}
              </div>

              <label className="field-label">Your colour</label>
              <div className="color-row" role="radiogroup" aria-label="Player colour">
                {PLAYER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={color === c}
                    aria-label={`Colour ${c}`}
                    className={`color-pick ${color === c ? 'is-on' : ''}`}
                    style={{ '--c': c }}
                    onClick={() => setColor(c)}
                  />
                ))}
              </div>

              <button type="submit" className="btn btn-primary btn-xl" disabled={waiting}>
                {busy ? 'JOINING…' : 'JOIN THE PARTY'}
                <span className="btn-arrow">→</span>
              </button>

              {error ? <p className="form-error">{error}</p> : null}
              {initialCode && !error ? (
                <p className="form-hint">
                  Code <b>{initialCode}</b> is filled in. Type your name and tap Join.
                </p>
              ) : null}
            </div>
          </form>
        </section>

        <section className="showcase">
          <div className="showcase-head">
            <h2 className="bb-title showcase-title">{GAMES.length} GAMES ON THE BILLBOARDS</h2>
            <span className="showcase-line" />
            <span className="showcase-count">PICK ONE TO PLAY TONIGHT</span>
          </div>
          <div className="showcase-grid">
            {marqueeGames.map((g, i) => (
              <article key={g.id} className="showcase-card bb-panel" style={{ '--accent': g.color, '--i': i }}>
                <Bulbs count={10} />
                <div className="bb-screen showcase-screen">
                  <GameArt id={g.id} name={g.name} />
                  <span className="showcase-shade" aria-hidden="true" />
                  {g.isNew ? <span className="showcase-new">NEW!</span> : null}
                  <div className="showcase-caption">
                    <span className="showcase-icon">{g.icon}</span>
                    <div>
                      <span className="showcase-genre">{g.genre}</span>
                      <h3 className="bb-title showcase-name">{g.name}</h3>
                    </div>
                  </div>
                </div>
                <div className="showcase-foot">
                  <p>{g.tagline}</p>
                  <span className="showcase-players">{g.playersLabel}</span>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <span>© {new Date().getFullYear()} NOVA PARTY</span>
        <span className="footer-dot">★</span>
        <span>NO DOWNLOADS · WORKS ON ANY PHONE, TABLET OR LAPTOP</span>
      </footer>
    </div>
  );
}
