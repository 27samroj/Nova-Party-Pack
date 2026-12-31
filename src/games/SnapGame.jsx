import { useEffect, useRef, useState } from 'react';
import './snap.css';

export function CardFace({ card, big = false }) {
  if (!card) return null;
  const red = card.color === 'red';
  return (
    <div className={`snap-face ${big ? 'is-big' : ''} ${red ? 'is-red' : 'is-black'}`}>
      <span className="snap-rank">{card.rank}</span>
      <span className="snap-suit snap-suit-tl">{card.suit}</span>
      <span className="snap-pip">{card.suit}</span>
      <span className="snap-suit snap-suit-br">{card.suit}</span>
    </div>
  );
}

export function CardBack({ label = '' }) {
  return (
    <div className={`snap-card-back ${label ? 'is-big' : ''}`} aria-hidden="true">
      <span className={label ? 'snap-back-star is-twinkle' : 'snap-back-star'}>{label || '★'}</span>
    </div>
  );
}

export function useSnapFlash(state, linger = 1700) {
  const [flash, setFlash] = useState(null);
  const timer = useRef(null);
  const lastSeq = useRef(0);

  useEffect(() => {
    const snap = state?.lastSnap;
    if (!snap || snap.seq === lastSeq.current) return;
    lastSeq.current = snap.seq;
    setFlash(snap);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlash(null), linger);
  }, [state?.lastSnap, linger]);

  useEffect(() => () => clearTimeout(timer.current), []);
  return flash;
}

function flashText(flash, meId) {
  const mine = Boolean(meId && flash.playerId === meId);
  if (flash.ok) {
    return mine ? `You grabbed +${flash.points} cards!` : `${flash.name} grabbed +${flash.points} cards!`;
  }
  if (flash.points < 0) {
    return mine ? `Too soon! ${flash.points} cards for you.` : `${flash.name} jumped too soon. ${flash.points} cards.`;
  }
  return mine ? 'Too soon! Wait for a match.' : `${flash.name} jumped too soon.`;
}

export default function SnapGame({ me, state, send }) {
  const flash = useSnapFlash(state);
  const players = state?.players || [];
  const mine = players.find((p) => p.id === me.id) || { score: 0, lockout: 0 };
  const locked = (mine.lockout || 0) > 0;
  const playing = state?.phase === 'playing';

  const canSnapRef = useRef(false);
  canSnapRef.current = playing && !locked;
  const sendRef = useRef(send);
  sendRef.current = send;

  // Space / Enter to snap when playing on a laptop. The big button uses pointer events.
  useEffect(() => {
    const onKey = (event) => {
      if (event.code !== 'Space' && event.code !== 'Enter') return;
      const t = event.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      event.preventDefault();
      if (event.repeat) return;
      if (canSnapRef.current) sendRef.current({ type: 'snap' });
    };
    window.addEventListener('keydown', onKey, { passive: false });
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!state) return null;

  const timeLeft = Math.max(0, state.timeLeft || 0);
  const timeFrac = Math.max(0, Math.min(1, timeLeft / (state.duration || 60)));
  const low = timeLeft <= 10;
  const windowFrac = state.matchActive ? Math.max(0, Math.min(1, state.matchLeft / (state.matchWindow || 1))) : 0;
  const hot = Boolean(state.matchActive);

  const doSnap = () => {
    if (!canSnapRef.current) return;
    sendRef.current({ type: 'snap' });
  };

  return (
    <div className={`g-root snap-play ${hot ? 'is-match' : ''} ${low ? 'is-low' : ''}`}>
      <header className="snap-play-top">
        <div className="snap-play-timer">
          <span className="snap-play-time" aria-label={`${Math.ceil(timeLeft)} seconds left`}>
            {Math.ceil(timeLeft)}s
          </span>
          <div className="snap-play-timer-bar" aria-hidden="true">
            <i style={{ width: `${timeFrac * 100}%` }} />
          </div>
        </div>
        <div className="snap-play-score" title="Cards you have grabbed">
          <span className="snap-play-score-label">CARDS</span>
          <b key={mine.score} className="g-bump">
            {mine.score}
          </b>
        </div>
      </header>

      <section className="snap-play-stage" aria-live="polite">
        <div className="snap-play-flash-slot">
          {flash ? (
            <div
              key={flash.seq}
              className={`snap-flash snap-play-flash ${flash.ok ? 'is-good' : 'is-bad'}`}
              style={{ '--fc': flash.color }}
            >
              <span className="snap-flash-avatar">{flash.avatar}</span>
              <span>{flashText(flash, me.id)}</span>
            </div>
          ) : (
            <span className="snap-play-idle">Same number or same colour = match!</span>
          )}
        </div>

        <div className={`snap-play-cards ${hot ? 'is-hot' : ''}`}>
          <div className="snap-slot snap-slot-prev">
            <span className="snap-slot-label">LAST</span>
            <div className="snap-card-well" key={`prev-${state.flipSeq}`}>
              {state.prevCard ? <CardFace card={state.prevCard} /> : <CardBack />}
            </div>
          </div>
          <span className="snap-play-join" aria-hidden="true">
            {hot ? '=' : '+'}
          </span>
          <div className="snap-slot snap-slot-now">
            <span className="snap-slot-label">{hot ? 'MATCH!' : 'NEW'}</span>
            <div className="snap-card-well">
              {state.topCard ? (
                <div key={state.flipSeq} className="snap-deal-in">
                  <CardFace card={state.topCard} />
                </div>
              ) : (
                <CardBack label="★" />
              )}
              {hot ? (
                <span key={`burst-${state.flipSeq}`} className="snap-match-burst">
                  MATCH!
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className={`snap-play-call ${hot ? 'is-hot' : ''}`}>
          {hot ? (
            <>
              <span key={`word-${state.flipSeq}`} className="snap-play-match-word">
                SNAP IT!
              </span>
              <div className="snap-window snap-play-window" aria-hidden="true">
                <i style={{ width: `${windowFrac * 100}%` }} />
              </div>
            </>
          ) : (
            <span className="snap-play-status">
              {state.topCard ? 'No match yet. Watch the next card…' : 'Get ready… the cards are coming.'}
            </span>
          )}
        </div>

        <div className="snap-play-pot" title="Cards in the pile">
          <span className="snap-pot-mini" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>Pile</span>
          <b key={state.pot} className="g-bump">
            {state.pot}
          </b>
        </div>
      </section>

      <footer className="snap-play-foot">
        <button
          type="button"
          className={`snap-snap-btn ${hot ? 'is-hot' : ''} ${locked ? 'is-locked' : ''}`}
          onPointerDown={(event) => {
            event.preventDefault();
            doSnap();
          }}
          aria-label={locked ? 'Locked out for a moment' : 'Snap'}
          aria-disabled={locked || !playing}
        >
          <span className="snap-btn-main">{locked ? `WAIT ${mine.lockout.toFixed(1)}s` : 'SNAP!'}</span>
          <span className="snap-btn-sub">
            {locked ? 'Too soon. Breathe…' : hot ? 'Go go go!' : 'Tap or press Space'}
          </span>
          <span className="snap-btn-ring" aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}

SnapGame.gameId = 'snap';
