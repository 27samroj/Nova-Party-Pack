import { useMemo } from 'react';
import { Card, CardBack, fmt, LOG_ICON, STREET_LABEL } from './PokerGame.jsx';
import './poker.css';

const BURST = Array.from({ length: 20 }, (_, i) => {
  const a = (i / 20) * Math.PI * 2;
  const dist = 120 + (i % 4) * 46;
  return { dx: Math.cos(a) * dist, dy: Math.sin(a) * dist, rot: 160 + i * 37 };
});

function namesFor(ids, byId) {
  const names = (ids || []).map((id) => byId[id]?.name || 'Player');
  if (names.length <= 1) return names[0] || 'Player';
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

function seatStatus(p, state) {
  if (!p.inHand) return { text: 'OUT', key: 'out' };
  if (p.offline) return { text: 'AWAY', key: 'offline' };
  if (p.folded) return { text: 'FOLDED', key: 'folded' };
  if (state.phase === 'showdown') {
    if (p.won > 0) return { text: 'WINNER', key: 'winner' };
    if (p.chips === 0) return { text: 'BUSTED', key: 'out' };
    return { text: 'SHOWED', key: 'showdown' };
  }
  if (p.allIn) return { text: 'ALL-IN', key: 'allin' };
  return null;
}

function seatStyle(i, n) {
  const angle = -Math.PI / 2 + (i * Math.PI * 2) / Math.max(1, n);
  const x = 50 + 41 * Math.cos(angle);
  const y = 50 + 40 * Math.sin(angle);
  return { left: `${x}%`, top: `${y}%` };
}

function HostSeat({ p, state, isShowdown, isWinner, style }) {
  const showCards = p.inHand && !p.folded;
  const hasFaces = showCards && Array.isArray(p.holeCards) && p.holeCards.length > 0;
  const bestSet = new Set(state.showdown?.hands?.[p.id]?.bestCards || []);
  const status = seatStatus(p, state);
  const cls = ['ph-seat'];
  if (p.isTurn) cls.push('is-turn');
  if (p.folded) cls.push('is-folded');
  if (p.allIn) cls.push('is-allin');
  if (!p.inHand || (isShowdown && p.chips === 0 && !isWinner)) cls.push('is-out');
  if (p.offline) cls.push('is-offline');
  if (isShowdown && isWinner) cls.push('is-winner');

  return (
    <div className={cls.join(' ')} style={{ ...style, '--c': p.color }}>
      {p.streetBet > 0 ? (
        <span className="ph-seat-bet" title="Bet this round">
          <i>◈</i> {fmt(p.streetBet)}
        </span>
      ) : null}

      <span className="ph-seat-avatar" aria-hidden="true">
        {p.avatar}
      </span>
      <div className="ph-seat-body">
        <div className="ph-seat-name">
          <span>{p.name}</span>
          {p.isDealer ? (
            <i className="poker-dealer" title="Dealer">
              D
            </i>
          ) : null}
          {p.isSmallBlind ? <i className="poker-blind-tag">SB</i> : null}
          {p.isBigBlind ? <i className="poker-blind-tag">BB</i> : null}
        </div>
        <div className="ph-seat-chips">
          <i>◈</i> {fmt(p.chips)}
        </div>
        {status ? (
          <div className={`ph-seat-status poker-seat-status is-${status.key}`}>
            {status.text}
            {isShowdown && p.won > 0 ? ` +${fmt(p.won)}` : ''}
          </div>
        ) : null}
      </div>

      {showCards ? (
        <div className="ph-seat-cards">
          {hasFaces ? (
            p.holeCards.map((c, i) => <Card key={`${c}-${i}`} card={c} size="xs" best={bestSet.has(c)} />)
          ) : (
            <>
              <CardBack size="xs" />
              <CardBack size="xs" />
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function HostShowdown({ state, byId }) {
  const sd = state.showdown;
  if (!sd) return null;
  const pots = sd.pots || [];
  const main = pots[0];
  const winners = main ? main.winners.map((id) => byId[id]).filter(Boolean) : [];
  const seconds = Math.max(0, Math.ceil(state.showdownLeft || 0));

  return (
    <div className="ph-showdown g-pop" role="status" aria-live="polite">
      {main ? (
        <div className="ph-showdown-main">
          <div className="ph-showdown-avatars" aria-hidden="true">
            {winners.map((p) => (
              <span key={p.id} className="ph-showdown-avatar" style={{ '--c': p.color }}>
                {p.avatar}
              </span>
            ))}
          </div>
          <div className="ph-showdown-copy">
            <b>
              {namesFor(main.winners, byId)} {main.winners.length > 1 ? 'split' : 'win'} {fmt(main.amount)}!
            </b>
            <span>{sd.reason === 'fold' ? 'Everyone else folded' : main.handName || 'Showdown'}</span>
          </div>
        </div>
      ) : (
        <div className="ph-showdown-main">
          <div className="ph-showdown-copy">
            <b>Hand complete</b>
          </div>
        </div>
      )}

      {pots.length > 1 ? (
        <div className="ph-showdown-side">
          {pots.slice(1).map((pot, i) => (
            <span key={`${pot.label}-${i}`}>
              <em>{pot.label}</em> {namesFor(pot.winners, byId)} +{fmt(pot.amount)}
            </span>
          ))}
        </div>
      ) : null}

      <span className="ph-showdown-count">
        {state.finalHand ? `Final hand · results in ${seconds}s` : `Next hand in ${seconds}s`}
      </span>
    </div>
  );
}

function PokerBigScreen({ state }) {
  const players = state.players || [];
  const byId = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p])), [players]);
  const phase = state.phase;
  const isShowdown = phase === 'showdown';
  const sd = state.showdown || null;
  const board = state.board || [];
  const log = state.log || [];
  const pot = Number(state.pot) || 0;
  const current = state.currentActorId ? byId[state.currentActorId] : null;

  const winners = useMemo(() => {
    const set = new Set();
    for (const p of sd?.pots || []) for (const id of p.winners || []) set.add(id);
    return set;
  }, [sd]);

  const boardBest = useMemo(
    () => new Set(isShowdown ? (sd?.pots || []).flatMap((p) => p.bestCards || []) : []),
    [isShowdown, sd]
  );

  const timerValue = isShowdown ? Math.max(0, state.showdownLeft ?? 0) : Math.max(0, state.turnLeft ?? 0);
  const timerMax = isShowdown ? state.showdownSeconds || 5 : state.turnSeconds || 25;
  const timerPct = Math.max(0, Math.min(100, (timerValue / Math.max(0.1, timerMax)) * 100));
  const secondsLeft = Math.max(0, Math.ceil(timerValue));
  const low = !isShowdown && timerValue > 0 && timerValue <= 5;

  const clockLabel = isShowdown
    ? state.finalHand
      ? 'FINAL HAND'
      : 'NEXT HAND'
    : current
      ? `${current.name}'S TURN`
      : 'DEALING';

  const recentLog = log.slice(-2);
  const n = players.length;
  const winnerIds = [...winners];

  return (
    <div className={`g-root poker-root ph-root ${isShowdown ? 'is-showdown' : ''}`}>
      {isShowdown && winnerIds.length ? (
        <div className="ph-burst" key={`burst-${state.handNumber}`} aria-hidden="true">
          {BURST.map((b, i) => (
            <i
              key={i}
              style={{ '--dx': `${b.dx}px`, '--dy': `${b.dy}px`, '--r': `${b.rot}deg`, '--i': i }}
            />
          ))}
        </div>
      ) : null}

      <header className="ph-top">
        <div className="ph-brand">
          <span className="ph-brand-mark" aria-hidden="true">
            ♠
          </span>
          <div>
            <b>POKER NIGHT</b>
            <em>Host screen · everyone plays on their phone</em>
          </div>
        </div>

        <div className="ph-chips">
          <span className="g-chip is-accent">
            HAND {state.handNumber} / {state.maxHands}
          </span>
          <span className="g-chip">
            BLINDS {fmt(state.blinds?.small)} / {fmt(state.blinds?.big)}
          </span>
          <span className="g-chip">{STREET_LABEL[state.street] || 'PRE-FLOP'}</span>
        </div>

        <div className={`ph-clock ${low ? 'is-low' : ''} ${isShowdown ? 'is-showdown' : ''}`}>
          <div className="ph-clock-top">
            <span className="micro">{clockLabel}</span>
            <b>{secondsLeft}s</b>
          </div>
          <div
            className={`g-timer ${low ? 'is-low' : ''}`}
            role="progressbar"
            aria-label={isShowdown ? 'Time until the next hand' : 'Turn timer'}
            aria-valuemin={0}
            aria-valuemax={Math.ceil(timerMax)}
            aria-valuenow={secondsLeft}
          >
            <i style={{ width: `${timerPct}%` }} />
          </div>
        </div>
      </header>

      <div className="ph-stage">
        <div className="ph-felt" aria-hidden="true" />
        <div className="ph-felt-shine" aria-hidden="true" />

        <div className="ph-center">
          <div className="ph-pot" title="Total chips in the pot">
            <span className="micro">{isShowdown && (sd?.pots?.length || 0) > 1 ? 'TOTAL POT' : 'POT'}</span>
            <b key={`${state.handNumber}-${pot}`} className="g-bump">
              <i>◈</i>
              {fmt(pot)}
            </b>
          </div>

          <div className="ph-board" role="group" aria-label={`Community cards: ${board.length} of 5 dealt`}>
            {Array.from({ length: 5 }, (_, i) => {
              const card = board[i];
              return card ? (
                <Card
                  key={`${state.handNumber}-${i}-${card}`}
                  card={card}
                  size="lg"
                  animate
                  index={i}
                  best={boardBest.has(card)}
                />
              ) : (
                <Card key={`slot-${state.handNumber}-${i}`} card={null} size="lg" />
              );
            })}
          </div>

          {isShowdown ? (
            <HostShowdown state={state} byId={byId} />
          ) : current ? (
            <div className="ph-status g-pop" key={`turn-${current.id}-${state.handNumber}`}>
              <span className="ph-status-avatar" style={{ '--c': current.color }} aria-hidden="true">
                {current.avatar}
              </span>
              <span>
                <b>{current.name}</b> is thinking…
              </span>
              {current.offline ? <em className="ph-status-note">away</em> : null}
              <span className="ph-status-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </div>
          ) : (
            <div className="ph-status">
              <span>Dealing the cards…</span>
            </div>
          )}
        </div>

        {players.map((p, i) => (
          <HostSeat
            key={p.id}
            p={p}
            state={state}
            isShowdown={isShowdown}
            isWinner={winners.has(p.id)}
            style={seatStyle(i, n)}
          />
        ))}
      </div>

      <footer className="ph-foot">
        <div className="ph-log" role="log" aria-label="Recent actions">
          {recentLog.length ? (
            recentLog.map((entry) => (
              <span key={entry.seq} className={`ph-log-row is-${entry.kind || 'info'}`}>
                <i aria-hidden="true">{LOG_ICON[entry.kind] || '•'}</i>
                <span>{entry.text}</span>
              </span>
            ))
          ) : (
            <span className="ph-log-row">Cards are in the air…</span>
          )}
        </div>
        <span className="ph-foot-note">{state.maxHands} hands · most chips wins</span>
      </footer>
    </div>
  );
}

export default function PokerHost({ state }) {
  if (!state || !Array.isArray(state.players)) return null;
  return <PokerBigScreen state={state} />;
}

PokerHost.gameId = 'poker';
