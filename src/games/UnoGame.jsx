import { useEffect, useMemo, useRef, useState } from 'react';
import { COLOR_KEYS, COLOR_META, colorMeta, cardLabel, UnoCard, UnoBack, MiniBacks } from './uno-card.jsx';
import './uno.css';

const ACCENT = '#EF3E5B';

function OpponentChip({ p }) {
  const count = Number.isFinite(p.handCount) ? p.handCount : 0;
  const cls = ['uo-opp', p.isTurn ? 'is-turn' : '', p.offline ? 'is-offline' : '', count === 1 ? 'is-uno' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <div
      className={cls}
      style={{ '--c': p.color || ACCENT }}
      aria-label={`${p.name}: ${count} card${count === 1 ? '' : 's'}${count === 1 ? ', UNO' : ''}${
        p.isTurn ? ', their turn' : ''
      }${p.offline ? ', offline' : ''}`}
    >
      <span className="uo-opp-avatar" aria-hidden="true">
        {p.avatar || '👾'}
      </span>
      <span className="uo-opp-name">{p.name}</span>
      <span className="uo-opp-count">
        <MiniBacks n={1} />
        {count}
      </span>
      {count === 1 ? <span className="uo-opp-uno">UNO!</span> : null}
      {p.isTurn ? (
        <span className="uo-opp-turn" aria-hidden="true">
          ▶
        </span>
      ) : null}
    </div>
  );
}

function ColorPicker({ card, onPick, onCancel, warnUno = false }) {
  return (
    <div
      className="uo-picker"
      role="dialog"
      aria-modal="true"
      aria-label="Choose a colour"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div className="uo-picker-panel">
        <div className="uo-picker-preview">
          <UnoCard card={card} size="md" />
        </div>
        <span className="micro">Wild card</span>
        <h3 className="uo-picker-title">Pick a colour</h3>
        {warnUno ? (
          <p className="uo-picker-warn" role="status">
            You still have 2 cards! Tap <b>SHOUT UNO</b> first, or you draw 2.
          </p>
        ) : null}
        <div className="uo-picker-grid" role="group" aria-label="Colours">
          {COLOR_KEYS.map((key) => {
            const meta = COLOR_META[key];
            return (
              <button
                key={key}
                type="button"
                className={`uo-pick uo-pick-${key}`}
                style={{ '--pick': meta.hex }}
                onClick={() => onPick(key)}
                aria-label={`Choose ${meta.label}`}
                autoFocus={key === 'red'}
              >
                <span className="uo-pick-orb" aria-hidden="true">
                  {meta.short}
                </span>
                <span className="uo-pick-label">{meta.label}</span>
              </button>
            );
          })}
        </div>
        <button type="button" className="btn btn-ghost btn-sm uo-picker-cancel" onClick={onCancel}>
          Cancel
        </button>
        <p className="uo-picker-hint">The next player has to match this colour, or play a wild.</p>
      </div>
    </div>
  );
}

function UnoPhone({ me, state, send }) {
  const you = state.you;
  const hand = Array.isArray(you.hand) ? you.hand : [];
  const players = Array.isArray(state.players) ? state.players : [];
  const playing = state.phase === 'playing';
  const isMyTurn = playing && Boolean(you.isTurn);

  const playableSet = useMemo(
    () => new Set(isMyTurn && Array.isArray(you.playableIds) ? you.playableIds : []),
    [isMyTurn, you.playableIds]
  );
  const opponents = players.filter((p) => p.id !== you.id);
  const current = players.find((p) => p.id === state.currentPlayerId) || null;
  const topCard = state.topCard || null;
  const event =
    state.event || (Array.isArray(state.log) && state.log.length ? state.log[state.log.length - 1] : null);
  const nowMeta = colorMeta(state.currentColor);
  const secondsLeft = Math.max(0, Number(state.turnRemaining) || 0);
  const totalSeconds = Number(state.turnSeconds) || 25;
  const timePct = Math.max(0, Math.min(100, (secondsLeft / totalSeconds) * 100));
  const lowTime = secondsLeft <= 8;
  const handKey = hand.map((c) => c.id).join('|');
  const handHasPlayable = playableSet.size > 0;

  const [colorPicker, setColorPicker] = useState(null);
  const [unoArmed, setUnoArmed] = useState(false);
  const [pending, setPending] = useState(false);

  const handScrollRef = useRef(null);
  const pendingTimer = useRef(null);
  const pickActionRef = useRef(() => {});

  // Clear the send lock when fresh state arrives, and clean up on unmount.
  useEffect(() => {
    setPending(false);
    clearTimeout(pendingTimer.current);
  }, [state.seq]);
  useEffect(() => () => clearTimeout(pendingTimer.current), []);

  // The UNO call only applies while holding two cards on your own turn.
  useEffect(() => {
    if (!isMyTurn || hand.length !== 2) setUnoArmed(false);
  }, [isMyTurn, hand.length]);

  // Close the colour picker if the card leaves the hand or the turn ends.
  useEffect(() => {
    if (colorPicker && (!isMyTurn || !hand.some((c) => c.id === colorPicker.id))) {
      setColorPicker(null);
    }
  }, [isMyTurn, handKey, colorPicker]);

  // Bring a freshly drawn playable card into view.
  useEffect(() => {
    if (!isMyTurn || !you.drawnCardId) return;
    const wrap = handScrollRef.current;
    if (!wrap) return;
    const el = wrap.querySelector(`[data-card-id="${you.drawnCardId}"]`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [isMyTurn, you.drawnCardId, handKey]);

  const lockSend = () => {
    setPending(true);
    clearTimeout(pendingTimer.current);
    pendingTimer.current = setTimeout(() => setPending(false), 1400);
  };

  const handleDraw = () => {
    if (!isMyTurn || pending || !you.canDraw) return;
    setColorPicker(null);
    setUnoArmed(false);
    lockSend();
    send({ type: 'draw' });
  };

  const handlePass = () => {
    if (!isMyTurn || pending || !you.canPass) return;
    setColorPicker(null);
    setUnoArmed(false);
    lockSend();
    send({ type: 'pass' });
  };

  const handleCardClick = (card) => {
    if (!isMyTurn || pending || !card || !playableSet.has(card.id)) return;
    if (card.color === 'wild') {
      setColorPicker(card);
      return;
    }
    setColorPicker(null);
    setUnoArmed(false);
    lockSend();
    send({ type: 'play', cardId: card.id, callUno: unoArmed });
  };

  const handleColorPick = (color) => {
    const card = colorPicker;
    setColorPicker(null);
    if (!card || pending || !isMyTurn || !playableSet.has(card.id) || !COLOR_KEYS.includes(color)) return;
    setUnoArmed(false);
    lockSend();
    send({ type: 'play', cardId: card.id, color, callUno: unoArmed });
  };
  pickActionRef.current = handleColorPick;

  // Keyboard shortcuts while the colour picker is open: R/Y/G/B or 1-4, Esc to cancel.
  useEffect(() => {
    if (!colorPicker) return undefined;
    const onKey = (event) => {
      const target = event.target;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = String(event.key || '').toLowerCase();
      if (key === 'escape') {
        event.preventDefault();
        setColorPicker(null);
        return;
      }
      const pick = { r: 'red', y: 'yellow', g: 'green', b: 'blue', 1: 'red', 2: 'yellow', 3: 'green', 4: 'blue' }[key];
      if (pick && !event.repeat) {
        event.preventDefault();
        pickActionRef.current(pick);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [colorPicker]);

  const handleToggleUno = () => {
    if (!isMyTurn || pending || hand.length !== 2) return;
    setUnoArmed((armed) => !armed);
  };

  const canDrawNow = isMyTurn && Boolean(you.canDraw) && !pending;
  const canPassNow = isMyTurn && Boolean(you.canPass) && !pending;

  let turnText = current?.name || 'Next player';
  if (playing && isMyTurn) {
    turnText = you.hasDrawn
      ? 'Play it or pass'
      : handHasPlayable
        ? `Tap a glowing card (${playableSet.size})`
        : 'Draw a card';
  }

  return (
    <div
      className={`g-root uo-root ${isMyTurn ? 'is-my-turn' : ''} ${lowTime ? 'is-low' : ''}`}
      style={{ '--accent': ACCENT, '--now': nowMeta.hex, '--me': me?.color || ACCENT }}
    >
      <header className="uo-top">
        <div className="uo-brand" aria-label="UNO Night">
          <span className="uo-brand-dots" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="uo-brand-word">
            UNO <b>NIGHT</b>
          </span>
        </div>

        <div className={`uo-turn ${isMyTurn ? 'is-mine' : ''}`}>
          <span className="uo-turn-avatar" aria-hidden="true">
            {isMyTurn ? '⚡' : current?.avatar || '👾'}
          </span>
          <span className="uo-turn-copy">
            <span className="micro">{isMyTurn ? 'YOUR TURN' : 'NOW PLAYING'}</span>
            <b>{turnText}</b>
          </span>
        </div>

        <div className={`uo-timer ${lowTime ? 'is-low' : ''}`} role="timer" aria-label={`${Math.ceil(secondsLeft)} seconds left`}>
          <div className="uo-timer-row">
            <span className="micro">TIME</span>
            <b>{Math.max(0, Math.ceil(secondsLeft))}s</b>
          </div>
          <div className="uo-timer-bar" aria-hidden="true">
            <i style={{ width: `${timePct}%` }} />
          </div>
        </div>
      </header>

      <section className={`uo-opps ${opponents.length === 1 ? 'is-solo' : ''}`} aria-label="Other players">
        {opponents.map((p) => (
          <OpponentChip key={p.id} p={p} />
        ))}
      </section>

      <section className="uo-table" aria-label="Table">
        <div className="uo-piles">
          <div className="uo-pile">
            <button
              type="button"
              className={`uo-draw ${canDrawNow ? 'is-drawable' : ''}`}
              onClick={handleDraw}
              disabled={!canDrawNow}
              aria-label={`Draw pile, ${state.drawPileCount} cards left${canDrawNow ? '. Draw a card' : ''}`}
            >
              <span className="uo-draw-stack" aria-hidden="true">
                <UnoBack size="md" extraClass="uo-draw-back uo-draw-back-2" />
                <UnoBack size="md" extraClass="uo-draw-back uo-draw-back-1" />
                <UnoBack size="md" extraClass="uo-draw-back-top" />
              </span>
              <span className="uo-draw-count">{state.drawPileCount}</span>
            </button>
            <span className={`uo-pile-label ${canDrawNow ? 'is-hot' : ''}`}>
              {canDrawNow ? 'TAP TO DRAW' : 'DRAW PILE'}
            </span>
          </div>

          <div
            className="uo-flow"
            aria-label={`Current colour ${nowMeta.label}. Play order ${
              state.direction === -1 ? 'backwards' : 'clockwise'
            }.`}
          >
            <div className={`uo-dir ${state.direction === -1 ? 'is-rev' : ''}`} aria-hidden="true">
              <span>{state.direction === -1 ? '↺' : '↻'}</span>
            </div>
            <div className="uo-now">
              <i aria-hidden="true" />
              <span>{nowMeta.label}</span>
            </div>
          </div>

          <div className="uo-pile">
            <div
              className="uo-discard"
              role="img"
              aria-label={topCard ? `Top card: ${cardLabel(topCard)}` : 'Discard pile is empty'}
            >
              {topCard ? (
                <span key={`${topCard.id}-${state.seq}`} className="uo-top-deal">
                  <UnoCard card={topCard} size="lg" />
                </span>
              ) : (
                <UnoCard card={null} size="lg" />
              )}
            </div>
            <span className="uo-pile-label">{state.direction === -1 ? 'BACKWARDS' : 'CLOCKWISE'}</span>
          </div>
        </div>

        <p className="uo-event" aria-live="polite" key={event?.seq || 0}>
          <span className="uo-event-mark" aria-hidden="true">
            ★
          </span>
          <span className="uo-event-text">
            {event?.text || 'Match the colour or number. Wild cards always play.'}
          </span>
        </p>
      </section>

      <section className={`uo-me ${isMyTurn ? 'is-turn' : ''}`} aria-label="Your cards and controls">
        <div className="uo-me-head">
          <div className="uo-me-id">
            <span className="g-avatar uo-me-avatar" style={{ '--c': me?.color || ACCENT }}>
              {me?.avatar || you.avatar || '👾'}
            </span>
            <div className="uo-me-copy">
              <span className="uo-me-name">
                {me?.name || you.name || 'You'}
                <em className="you-tag">YOU</em>
              </span>
              <span className="uo-me-meta">
                <b>{hand.length}</b> {hand.length === 1 ? 'card' : 'cards'}
                {' · '}
                {playing ? (
                  isMyTurn ? (
                    <em className="uo-me-now">YOUR TURN</em>
                  ) : (
                    <>waiting for {current?.name || 'next player'}</>
                  )
                ) : (
                  'round over'
                )}
              </span>
            </div>
          </div>

          <div className="uo-me-side">
            {playing && hand.length === 2 ? (
              <button
                type="button"
                className={`uo-uno ${unoArmed ? 'is-armed' : ''}`}
                onClick={handleToggleUno}
                disabled={!isMyTurn || pending}
                aria-pressed={unoArmed}
                aria-label={
                  unoArmed
                    ? 'UNO armed. Tap to disarm.'
                    : 'Shout UNO. Tap before playing your second-to-last card, or you draw two cards.'
                }
              >
                <span className="uo-uno-shout" aria-hidden="true">
                  {unoArmed ? 'ARMED ✓' : 'UNO!'}
                </span>
                <span>{unoArmed ? 'NOW PLAY' : 'SHOUT IT'}</span>
              </button>
            ) : playing && hand.length === 1 ? (
              <span className="uo-one-chip">UNO! · LAST CARD</span>
            ) : (
              <span className="uo-rule">Match colour or number</span>
            )}
          </div>
        </div>

        <div className="uo-hand-scroll" ref={handScrollRef}>
          {hand.length > 0 ? (
            <div className="uo-hand" role="group" aria-label={`Your hand, ${hand.length} cards`}>
              {hand.map((card, i) => {
                const playable = isMyTurn && playableSet.has(card.id);
                const isDrawn = Boolean(isMyTurn && you.drawnCardId === card.id);
                const isPicking = Boolean(colorPicker && colorPicker.id === card.id);
                const cls = [
                  'uo-card-btn',
                  playable ? 'is-playable' : 'is-dim',
                  isDrawn ? 'is-drawn' : '',
                  isPicking ? 'is-picking' : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <button
                    key={card.id}
                    type="button"
                    data-card-id={card.id}
                    className={cls}
                    style={{ '--i': i }}
                    onClick={() => handleCardClick(card)}
                    disabled={!playable || pending || Boolean(colorPicker)}
                    aria-label={`${cardLabel(card)}${isDrawn ? ', just drawn' : ''}${
                      playable ? '. Play this card' : '. Not playable now'
                    }`}
                  >
                    <UnoCard card={card} extraClass="uno-card-hand" />
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="uo-hand-empty">No cards — nice work!</p>
          )}
        </div>

        <div className={`uo-actions ${isMyTurn ? 'is-mine' : ''}`}>
          {!playing ? null : !isMyTurn ? (
            <div className={`uo-wait ${current?.offline ? 'is-offline' : ''}`}>
              <span className="g-avatar uo-wait-avatar" style={{ '--c': current?.color || '#6C4CF1' }}>
                {current?.avatar || '👾'}
              </span>
              <span className="uo-wait-text">
                {current?.offline ? (
                  <>
                    <b>{current?.name || 'That player'}</b> is away — playing for them soon
                  </>
                ) : (
                  <>
                    Waiting for <b>{current?.name || 'the next player'}</b>
                  </>
                )}
                <span className="waiting-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              </span>
            </div>
          ) : you.hasDrawn ? (
            <>
              <span className="uo-hint">
                <b>Playable draw!</b> Tap a glowing card or pass.
              </span>
              <button type="button" className="btn btn-ghost uo-pass-btn" onClick={handlePass} disabled={!canPassNow}>
                PASS <span className="btn-arrow">→</span>
              </button>
            </>
          ) : handHasPlayable ? (
            <>
              <span className="uo-hint">
                {hand.length === 2 && !unoArmed ? (
                  <>
                    <b>Shout UNO first!</b> Or you draw 2.
                  </>
                ) : hand.length === 2 && unoArmed ? (
                  <>
                    <b>UNO armed!</b> Now tap a glowing card.
                  </>
                ) : (
                  <>
                    <b>Your move!</b> Tap a glowing card.
                  </>
                )}
              </span>
              <span className="uo-hint-chip" aria-hidden="true">
                ↑ PICK A CARD
              </span>
            </>
          ) : you.canDraw ? (
            <>
              <span className="uo-hint">No playable card? Draw one.</span>
              <button type="button" className="btn btn-primary uo-draw-btn" onClick={handleDraw} disabled={pending}>
                DRAW CARD <span className="btn-arrow">＋</span>
              </button>
            </>
          ) : (
            <span className="uo-hint">Getting your turn ready…</span>
          )}
        </div>
      </section>

      {colorPicker && playing ? (
        <ColorPicker
          card={colorPicker}
          warnUno={hand.length === 2 && !unoArmed}
          onPick={handleColorPick}
          onCancel={() => setColorPicker(null)}
        />
      ) : null}
    </div>
  );
}

export default function UnoGame(props) {
  const state = props.state;
  if (!state || !state.you) return null;
  return <UnoPhone {...props} />;
}

UnoGame.gameId = 'uno';
