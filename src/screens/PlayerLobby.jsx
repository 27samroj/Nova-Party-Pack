import { useEffect, useMemo, useRef, useState } from 'react';
import { GAMES, GAME_BY_ID } from '../../shared/games.js';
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

function inviteLinkFor(code) {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}?join=${code}`;
}

export default function PlayerLobby({ room, me, actions }) {
  const selected = GAME_BY_ID[room.selectedGame] || GAMES[0];
  const onlineCount = room.players.filter((p) => p.connected).length;
  const [chat, setChat] = useState('');
  const [copied, setCopied] = useState(false);
  const chatRef = useRef(null);
  const copyTimer = useRef(null);

  const players = useMemo(
    () =>
      [...room.players].sort(
        (a, b) => Number(b.connected) - Number(a.connected) || b.partyScore - a.partyScore
      ),
    [room.players]
  );

  useEffect(() => {
    const el = chatRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [room.messages?.length]);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLinkFor(room.code));
    } catch {
      /* clipboard can be blocked */
    }
    setCopied(true);
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 1600);
  };

  const submitChat = (event) => {
    event.preventDefault();
    const text = chat.trim();
    if (!text) return;
    actions.sendChat(text);
    setChat('');
  };

  const handleLeave = () => {
    if (window.confirm('Leave this party?')) actions.leaveParty();
  };

  return (
    <div className="playerlobby">
      <header className="pl-top bb-panel">
        <div className="pl-top-bar">
          <Logo compact light />
          <span className="pl-code" aria-label={`Party code ${room.code}`}>
            <span className="micro">CODE</span>
            {room.code}
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleLeave}>
            Leave
          </button>
        </div>
      </header>

      <main className="pl-main">
        <section className="pl-hero bb-panel" style={{ '--accent': selected.color }}>
          <Bulbs count={14} />
          <div className="bb-screen pl-hero-screen">
            <div className="pl-hero-top">
              <span className="pl-avatar" style={{ '--c': me.color }}>
                {me.avatar}
              </span>
              <div className="pl-hero-hi">
                <span className="micro">YOU&apos;RE IN!</span>
                <h1 className="bb-title pl-hero-name">HI, {me.name}!</h1>
              </div>
              <span className="pl-star-pill">★ {me.partyScore}</span>
            </div>

            <div className="pl-next">
              <span className="pl-next-art">
                <GameArt id={selected.id} name={selected.name} />
                <span className="pl-next-icon">{selected.icon}</span>
              </span>
              <div className="pl-next-info">
                <span className="micro">NEXT UP ON THE BIG SCREEN</span>
                <b className="bb-title pl-next-name">{selected.name}</b>
                <span className="pl-next-meta">
                  {selected.genre} · {selected.playersLabel}
                </span>
              </div>
            </div>

            {room.hostConnected ? (
              <div className="waiting-box">
                <span className="waiting-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <p>
                  Waiting for the host to hit launch. Keep this page open — the game starts right here.
                </p>
              </div>
            ) : (
              <div className="waiting-box is-warn">
                <p>
                  The host screen stepped away. Hang tight — you can keep playing as soon as it is back.
                </p>
              </div>
            )}
          </div>
        </section>

        <section className="pl-section">
          <h2 className="bb-title pl-section-title">
            PLAYERS IN THE ROOM <span>{onlineCount}</span>
          </h2>
          <ul className="pl-roster">
            {players.map((p) => (
              <li key={p.id} className={`pl-row ${p.connected ? '' : 'is-offline'}`}>
                <span className="avatar-dot" style={{ '--c': p.color }}>
                  {p.avatar}
                </span>
                <span className="pl-row-name">
                  {p.name}
                  {p.id === me.id ? <em className="you-tag">YOU</em> : null}
                </span>
                <span className="pl-row-state">{p.connected ? 'READY' : 'AWAY'}</span>
                <span className="pl-row-stars">★ {p.partyScore}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="pl-chat bb-panel">
          <Bulbs count={14} />
          <div className="bb-screen pl-chat-screen">
            <header className="pl-chat-head">
              <h2 className="bb-title pl-chat-title">PARTY CHAT</h2>
              <button type="button" className="chip-btn" onClick={copy}>
                {copied ? 'COPIED ✓' : 'COPY INVITE LINK'}
              </button>
            </header>
            <div className="chat-list" ref={chatRef}>
              {room.messages?.length ? (
                room.messages.map((m) =>
                  m.system ? (
                    <div key={m.id} className="chat-sys">
                      <span>★</span> {m.text}
                    </div>
                  ) : (
                    <div key={m.id} className="chat-msg">
                      <span className="chat-avatar" style={{ '--c': m.color }}>
                        {m.avatar}
                      </span>
                      <div className="chat-bubble">
                        <b>{m.name}</b>
                        <p>{m.text}</p>
                      </div>
                    </div>
                  )
                )
              ) : (
                <div className="chat-empty">No messages yet. Say hi!</div>
              )}
            </div>
            <form className="chat-form" onSubmit={submitChat}>
              <input
                value={chat}
                onChange={(e) => setChat(e.target.value)}
                maxLength={160}
                placeholder="Say something nice…"
                aria-label="Chat message"
              />
              <button type="submit" className="chip-btn" disabled={!chat.trim()}>
                SEND
              </button>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
}
