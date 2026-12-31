import { colorMeta, cardLabel, UnoCard, UnoBack, MiniBacks } from './uno-card.jsx';
import './uno.css';

const ACCENT = '#EF3E5B';

function HostPlayer({ p }) {
  const count = Number.isFinite(p.handCount) ? p.handCount : 0;
  const cls = ['uh-player', p.isTurn ? 'is-turn' : '', p.offline ? 'is-offline' : '', count === 1 ? 'is-uno' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <li className={cls} style={{ '--c': p.color || ACCENT }}>
      <span className="uh-player-avatar" aria-hidden="true">
        {p.avatar || '👾'}
      </span>
      <div className="uh-player-info">
        <span className="uh-player-name">{p.name}</span>
        <span className="uh-player-cards">
          <MiniBacks n={Math.min(3, Math.max(1, count))} />
          <b>{count}</b>
          <span>{count === 1 ? 'card' : 'cards'}</span>
          {p.offline ? <em className="uh-away">away</em> : null}
        </span>
      </div>
      <div className="uh-player-badges">
        {p.isTurn ? (
          <span className="uh-turn-mark" aria-label="Their turn">
            ▶
          </span>
        ) : null}
        {count === 1 ? <span className="uh-uno-badge">UNO!</span> : null}
      </div>
    </li>
  );
}

export default function UnoHost({ room, state }) {
  if (!state) return null;

  const players = Array.isArray(state.players) ? state.players : [];
  const current = players.find((p) => p.id === state.currentPlayerId) || null;
  const topCard = state.topCard || null;
  const nowMeta = colorMeta(state.currentColor);
  const secondsLeft = Math.max(0, Number(state.turnRemaining) || 0);
  const totalSeconds = Number(state.turnSeconds) || 25;
  const timePct = Math.max(0, Math.min(100, (secondsLeft / totalSeconds) * 100));
  const lowTime = secondsLeft <= 8;
  const log = Array.isArray(state.log) ? state.log : [];
  const event = state.event || (log.length ? log[log.length - 1] : null);
  const feed = log.slice(-3).reverse();
  const loud = Boolean(event && (event.kind === 'penalty' || event.kind === 'win' || /UNO|skip|reverse|draw/i.test(event.text || '')));

  return (
    <div
      className={`g-root uh-root ${lowTime ? 'is-low' : ''}`}
      style={{ '--accent': ACCENT, '--now': nowMeta.hex }}
    >
      <header className="uh-top">
        <div className="uh-brand" aria-label="UNO Night">
          <span className="uh-brand-dots" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="uh-brand-word">
            UNO <b>NIGHT</b>
          </span>
        </div>
        <div className="uh-rule">Match the colour or number · First to empty their hand wins</div>
        <span className="uh-round">ROUND {room?.round ?? 1}</span>
      </header>

      <div className="uh-main">
        <section className="uh-felt" aria-label="The table">
          <div className="uh-wash" aria-hidden="true" />
          <span className="uh-deco uh-deco-a" aria-hidden="true">
            ★
          </span>
          <span className="uh-deco uh-deco-b" aria-hidden="true">
            ●
          </span>
          <span className="uh-deco uh-deco-c" aria-hidden="true">
            ✦
          </span>

          <div className="uh-turn-bar">
            <span
              className={`uh-turn-avatar ${current?.isTurn ? 'is-live' : ''}`}
              style={{ '--c': current?.color || ACCENT }}
              aria-hidden="true"
            >
              {current?.avatar || '👾'}
            </span>
            <div className="uh-turn-info">
              <span className="uh-turn-label">
                {current?.offline ? 'AWAY — AUTO-PLAYING' : 'NOW PLAYING'}
              </span>
              <b className="uh-turn-name">{current?.name || 'Next player'}</b>
            </div>
            <div className={`uh-timer ${lowTime ? 'is-low' : ''}`}>
              <b>{Math.max(0, Math.ceil(secondsLeft))}s</b>
              <div className="uh-timer-bar" aria-hidden="true">
                <i style={{ width: `${timePct}%` }} />
              </div>
            </div>
          </div>

          <div className="uh-piles">
            <div className="uh-pile">
              <div className="uh-draw-stack" aria-label={`Draw pile: ${state.drawPileCount} cards`}>
                <UnoBack size="xl" extraClass="uh-draw-back uh-draw-back-2" />
                <UnoBack size="xl" extraClass="uh-draw-back uh-draw-back-1" />
                <UnoBack size="xl" extraClass="uh-draw-back-top" />
                <span className="uh-draw-count">{state.drawPileCount}</span>
              </div>
              <span className="uh-pile-label">DRAW PILE</span>
            </div>

            <div className="uh-flow">
              <div className={`uh-dir ${state.direction === -1 ? 'is-rev' : ''}`} aria-hidden="true">
                <span>{state.direction === -1 ? '↺' : '↻'}</span>
              </div>
              <div className="uh-colour">
                <i aria-hidden="true" />
                <span>{nowMeta.label}</span>
              </div>
              <span className="uh-flow-label">
                {state.direction === -1 ? 'PLAY GOES BACKWARDS' : 'PLAY GOES CLOCKWISE'}
              </span>
            </div>

            <div className="uh-pile">
              <div
                className="uh-discard"
                role="img"
                aria-label={topCard ? `Top card: ${cardLabel(topCard)}` : 'Discard pile is empty'}
              >
                {topCard ? (
                  <span key={`${topCard.id}-${state.seq}`} className="uh-deal">
                    <UnoCard card={topCard} size="xl" />
                  </span>
                ) : (
                  <UnoCard card={null} size="xl" />
                )}
              </div>
              <span className="uh-pile-label">
                TOP CARD{topCard ? ` · ${nowMeta.label.toUpperCase()}` : ''}
              </span>
            </div>
          </div>

          <p className={`uh-event ${loud ? 'is-loud' : ''}`} key={event?.seq || 0} aria-live="polite">
            <span className="uh-event-star" aria-hidden="true">
              ★
            </span>
            <span>{event?.text || 'Match the colour or number. Wild cards always play.'}</span>
          </p>
        </section>

        <aside className="uh-side" aria-label="Players">
          <div className="uh-side-head">
            <h2>Players</h2>
            <span className="uh-count">{players.length}</span>
          </div>
          <ul className="uh-players">
            {players.map((p) => (
              <HostPlayer key={p.id} p={p} />
            ))}
          </ul>
          <div className="uh-feed">
            <span className="uh-feed-title">Latest</span>
            {feed.length ? (
              feed.map((entry, i) => (
                <p key={entry.seq} className={`uh-feed-row ${i === 0 ? 'is-new' : ''}`}>
                  {entry.text}
                </p>
              ))
            ) : (
              <p className="uh-feed-row is-new">The first card is on the table.</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

UnoHost.gameId = 'uno';
