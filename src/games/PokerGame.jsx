import { useEffect, useMemo, useRef, useState } from 'react';
import './poker.css';

export const RANK_LABEL = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', T: '10', J: 'J', Q: 'Q', K: 'K', A: 'A' };
export const RANK_NAME = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', T: 'Ten', J: 'Jack', Q: 'Queen', K: 'King', A: 'Ace' };
const RANK_PLURAL = { 2: 'Twos', 3: 'Threes', 4: 'Fours', 5: 'Fives', 6: 'Sixes', 7: 'Sevens', 8: 'Eights', 9: 'Nines', T: 'Tens', J: 'Jacks', Q: 'Queens', K: 'Kings', A: 'Aces' };
const RANK_VALUE = { 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, T: 10, J: 11, Q: 12, K: 13, A: 14 };
export const SUIT_GLYPH = { s: '♠', h: '♥', d: '♦', c: '♣' };
const SUIT_NAME = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
export const LOG_ICON = { info: '•', blind: '●', fold: '✕', check: '✓', call: '→', raise: '↑', allin: '⚡', street: '◆', win: '★' };
export const STREET_LABEL = { 0: 'PRE-FLOP', 1: 'THE FLOP', 2: 'THE TURN', 3: 'THE RIVER', 4: 'SHOWDOWN' };

export function fmt(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function preflopHint(cards) {
  if (!Array.isArray(cards) || cards.length < 2) return null;
  const [a, b] = cards;
  const va = RANK_VALUE[a[0]] || 0;
  const vb = RANK_VALUE[b[0]] || 0;
  if (va === vb) return `Pocket ${RANK_PLURAL[a[0]] || ''}`.trim();
  const hi = va >= vb ? a[0] : b[0];
  const lo = va >= vb ? b[0] : a[0];
  return `${RANK_NAME[hi] || ''} ${RANK_NAME[lo] || ''} ${a[1] === b[1] ? 'suited' : 'offsuit'}`.trim();
}

function clampInt(value, lo, hi) {
  return Math.max(lo, Math.min(hi, Math.round(value)));
}

function niceChip(value) {
  return Math.round(value / 25) * 25;
}

export function Card({ card, size = 'md', dim = false, best = false, index = 0, animate = false }) {
  if (!card) {
    return (
      <span className={`poker-card poker-card-${size} is-empty`} aria-hidden="true">
        <span className="poker-card-empty-mark">?</span>
      </span>
    );
  }
  const rank = card[0];
  const suit = card[1];
  const red = suit === 'h' || suit === 'd';
  const cls = [
    'poker-card',
    `poker-card-${size}`,
    red ? 'is-red' : 'is-black',
    dim ? 'is-dim' : '',
    best ? 'is-best' : '',
    animate ? 'is-dealt' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <span
      className={cls}
      style={{ '--i': index }}
      role="img"
      aria-label={`${RANK_NAME[rank] || rank} of ${SUIT_NAME[suit] || 'cards'}`}
    >
      <span className="poker-card-tl" aria-hidden="true">
        <b>{RANK_LABEL[rank] || rank}</b>
        <i>{SUIT_GLYPH[suit] || ''}</i>
      </span>
      <span className="poker-card-pip" aria-hidden="true">
        {SUIT_GLYPH[suit] || ''}
      </span>
      <span className="poker-card-br" aria-hidden="true">
        <b>{RANK_LABEL[rank] || rank}</b>
        <i>{SUIT_GLYPH[suit] || ''}</i>
      </span>
    </span>
  );
}

export function CardBack({ size = 'xs' }) {
  return (
    <span className={`poker-back poker-back-${size}`} aria-hidden="true">
      <i>♠</i>
    </span>
  );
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

function myStatus(you, state) {
  if (!you.inHand) return { text: 'OUT OF CHIPS', key: 'out' };
  if (you.offline) return { text: 'AWAY', key: 'offline' };
  if (you.folded) return { text: 'FOLDED', key: 'folded' };
  if (state.phase === 'showdown') {
    if (you.won > 0) return { text: 'WINNER!', key: 'winner' };
    if (you.chips === 0) return { text: 'OUT OF CHIPS', key: 'out' };
    return { text: 'SHOWDOWN', key: 'showdown' };
  }
  if (you.allIn) return { text: 'ALL-IN', key: 'allin' };
  return null;
}

function nameList(ids, byId) {
  const names = ids.map((id) => byId[id]?.name || 'Player');
  if (names.length <= 1) return names[0] || 'Player';
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

function ShowdownBanner({ state, byId }) {
  const sd = state.showdown;
  if (!sd) return null;
  const pots = sd.pots || [];
  const main = pots[0];
  const mainWinners = main ? main.winners.map((id) => byId[id]).filter(Boolean) : [];
  const seconds = Math.max(0, Math.ceil(state.showdownLeft || 0));

  return (
    <div className="poker-showdown g-pop" role="status" aria-live="polite">
      {main ? (
        <div className="poker-sd-main">
          <div className="poker-sd-avatars" aria-hidden="true">
            {mainWinners.map((p) => (
              <span key={p.id} className="avatar-dot" style={{ '--c': p.color }}>
                {p.avatar}
              </span>
            ))}
          </div>
          <div className="poker-sd-copy">
            <b>
              {nameList(main.winners, byId)} {main.winners.length > 1 ? 'split' : 'win'} {fmt(main.amount)}
            </b>
            <span>{sd.reason === 'fold' ? 'Everyone else folded' : main.handName || 'Showdown'}</span>
          </div>
        </div>
      ) : (
        <div className="poker-sd-main">
          <div className="poker-sd-copy">
            <b>Hand complete</b>
          </div>
        </div>
      )}

      {pots.length > 1 ? (
        <div className="poker-sd-side">
          {pots.slice(1).map((pot, i) => (
            <span
              key={`${pot.label}-${i}`}
              className="poker-sd-chip"
              title={`${pot.label}: ${nameList(pot.winners, byId)} win ${fmt(pot.amount)}`}
            >
              <em>{pot.label}</em> {nameList(pot.winners, byId)} +{fmt(pot.amount)}
            </span>
          ))}
        </div>
      ) : null}

      <div className="poker-sd-foot">
        {state.finalHand ? `FINAL HAND · RESULTS IN ${seconds}s` : `NEXT HAND IN ${seconds}s`}
      </div>
    </div>
  );
}

function WaitPanel({ isShowdown, title, sub, current, hint, finalHand }) {
  return (
    <div className={`poker-wait ${isShowdown ? 'is-showdown' : ''}`} role="status">
      <span
        className="poker-wait-orb"
        style={{ '--c': isShowdown ? 'var(--sun)' : current?.color || 'var(--sky)' }}
        aria-hidden="true"
      >
        {isShowdown ? '★' : current?.avatar || '♠'}
      </span>
      <div className="poker-wait-text">
        <b>{title}</b>
        <span>{sub}</span>
      </div>
      {!isShowdown && current ? (
        <span className="poker-wait-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      ) : null}
      {hint && !isShowdown ? <span className="poker-wait-hint">{hint}</span> : null}
      {isShowdown && finalHand ? <span className="poker-wait-hint is-gold">RESULTS NEXT</span> : null}
    </div>
  );
}

function ActionBar({ state, you, send, isMyTurn }) {
  const turnKey = `${state.handNumber}:${state.street}:${state.currentActorId ?? 'none'}`;
  const minRaiseTo = you.minRaiseTo ?? null;
  const maxRaiseTo = you.maxRaiseTo ?? 0;
  const canRaise = Boolean(you.canRaise) && isMyTurn && minRaiseTo != null && maxRaiseTo > minRaiseTo;
  const [raiseTo, setRaiseTo] = useState(() => (canRaise ? minRaiseTo : null));

  useEffect(() => {
    setRaiseTo(isMyTurn && you.canRaise && you.minRaiseTo != null ? you.minRaiseTo : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnKey]);

  const activeRaiseTo = canRaise && raiseTo != null ? clampInt(raiseTo, minRaiseTo, maxRaiseTo) : null;

  const presets = useMemo(() => {
    if (!canRaise) return [];
    const pot = (Number(state.pot) || 0) + (Number(you.callAmount) || 0);
    const bet = Number(state.currentBet) || 0;
    const raw = [
      { label: 'MIN', value: minRaiseTo },
      { label: '½ POT', value: niceChip(bet + pot / 2) },
      { label: 'POT', value: niceChip(bet + pot) },
      { label: 'ALL-IN', value: maxRaiseTo },
    ];
    const seen = new Set();
    const out = [];
    for (const item of raw) {
      if (!Number.isFinite(item.value)) continue;
      const value = clampInt(item.value, minRaiseTo, maxRaiseTo);
      if (seen.has(value)) continue;
      seen.add(value);
      out.push({ ...item, value });
    }
    return out;
  }, [canRaise, minRaiseTo, maxRaiseTo, state.pot, state.currentBet, you.callAmount]);

  const sendMove = (move, extra) => {
    if (!isMyTurn) return;
    send({ type: 'act', move, ...(extra || {}) });
  };

  const adjustRaise = (delta) => {
    if (activeRaiseTo == null) return;
    setRaiseTo(clampInt(activeRaiseTo + delta, minRaiseTo, maxRaiseTo));
  };

  const canCheck = Boolean(you.canCheck);
  const canCall = Boolean(you.canCall);
  const callAmount = Number(you.callAmount) || 0;
  const chips = Number(you.chips) || 0;

  return (
    <div className="poker-actionbar g-pop" role="group" aria-label="Your action">
      <div className="poker-action-main">
        <button type="button" className="poker-act poker-act-fold" onClick={() => sendMove('fold')}>
          Fold
        </button>
        <button
          type="button"
          className="poker-act poker-act-call"
          onClick={() => sendMove(canCheck ? 'check' : 'call')}
          disabled={!canCheck && !canCall}
        >
          {canCheck ? 'Check' : `Call ${fmt(callAmount)}`}
        </button>
        {you.canAllIn && chips > 0 ? (
          <button type="button" className="poker-act poker-act-allin" onClick={() => sendMove('allin')}>
            <span>All-in</span>
            <em>to {fmt(maxRaiseTo)}</em>
          </button>
        ) : null}
      </div>

      {canRaise && activeRaiseTo != null ? (
        <div className="poker-raisebox">
          <div className="poker-raise-top">
            <div className="poker-raise-readout">
              <span className="micro">RAISE TO</span>
              <b>{fmt(activeRaiseTo)}</b>
            </div>
            <div className="poker-presets" role="group" aria-label="Raise presets">
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={`poker-preset ${activeRaiseTo === preset.value ? 'is-on' : ''}`}
                  onClick={() => setRaiseTo(preset.value)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <div className="poker-raise-controls">
            <button
              type="button"
              className="poker-step"
              onClick={() => adjustRaise(-25)}
              disabled={activeRaiseTo <= minRaiseTo}
              aria-label="Lower raise by 25"
            >
              −
            </button>
            <input
              className="poker-raise-slider"
              type="range"
              min={minRaiseTo}
              max={maxRaiseTo}
              step={1}
              value={activeRaiseTo}
              onChange={(event) => setRaiseTo(clampInt(Number(event.target.value), minRaiseTo, maxRaiseTo))}
              aria-label={`Raise amount, from ${fmt(minRaiseTo)} to ${fmt(maxRaiseTo)}`}
            />
            <button
              type="button"
              className="poker-step"
              onClick={() => adjustRaise(25)}
              disabled={activeRaiseTo >= maxRaiseTo}
              aria-label="Raise raise by 25"
            >
              +
            </button>
            <button
              type="button"
              className="poker-raise-go"
              onClick={() => sendMove('raise', { raiseTo: activeRaiseTo })}
            >
              Raise {fmt(activeRaiseTo)}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function PokerPhone({ me, state, send }) {
  const you = state.you;
  const players = state.players || [];
  const byId = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p])), [players]);
  const opponents = useMemo(() => {
    const idx = players.findIndex((p) => p.id === me.id);
    if (players.length <= 1) return [];
    const list = [];
    for (let step = 1; step < players.length; step += 1) list.push(players[(idx + step) % players.length]);
    return list;
  }, [players, me.id]);

  const log = state.log || [];
  const lastLog = log.length ? log[log.length - 1] : null;

  const phase = state.phase;
  const isShowdown = phase === 'showdown';
  const isPlaying = phase === 'playing';
  const isMyTurn = isPlaying && Boolean(you.isTurn);
  const current = state.currentActorId ? byId[state.currentActorId] : null;
  const meSeat = byId[me.id] || null;
  const sd = state.showdown || null;
  const board = state.board || [];

  const winners = useMemo(() => {
    const set = new Set();
    for (const pot of sd?.pots || []) for (const id of pot.winners || []) set.add(id);
    return set;
  }, [sd]);

  const bestSet = useMemo(() => {
    if (isShowdown) return new Set((sd?.pots || []).flatMap((pot) => pot.bestCards || []));
    return new Set(you.bestCards || []);
  }, [isShowdown, sd, you.bestCards]);

  const pot = Number(state.pot) || 0;
  const turnSeconds = state.turnSeconds || 25;
  const showdownSeconds = state.showdownSeconds || 5;
  const timerValue = isShowdown ? Math.max(0, state.showdownLeft ?? 0) : Math.max(0, state.turnLeft ?? 0);
  const timerMax = isShowdown ? showdownSeconds : turnSeconds;
  const timerPct = Math.max(0, Math.min(100, (timerValue / Math.max(0.1, timerMax)) * 100));
  const secondsLeft = Math.max(0, Math.ceil(timerValue));
  const low = (isPlaying || isShowdown) && timerValue <= (isShowdown ? 2 : 5);

  const handHint = you.handName || (board.length < 3 ? preflopHint(you.holeCards) : null);
  const status = myStatus(you, state);
  const cards = you.holeCards || [];
  const isFinalHand = state.finalHand || state.handNumber >= state.maxHands;

  // Keep the last log line animating in when a new action lands.
  const lastSeq = lastLog?.seq || 0;
  const logRef = useRef(lastSeq);
  logRef.current = lastSeq;

  let waitTitle = '';
  let waitSub = '';
  if (isShowdown) {
    waitTitle = state.finalHand ? 'Final hand done!' : 'Hand complete!';
    waitSub = state.finalHand ? `Results in ${secondsLeft}s…` : `Next hand in ${secondsLeft}s…`;
  } else if (!you.inHand) {
    waitTitle = 'You are out of chips';
    waitSub = `Sit back and watch. The match ends after hand ${state.maxHands}.`;
  } else if (you.folded) {
    waitTitle = 'You folded';
    waitSub = current ? `Watching ${current.name} and the rest fight for ${fmt(pot)}…` : 'Watching the rest of the hand…';
  } else if (you.allIn) {
    waitTitle = 'You are all-in!';
    waitSub = 'Fingers crossed. Waiting for the cards to run out…';
  } else if (current && current.id !== me.id) {
    waitTitle = `Waiting for ${current.name}…`;
    waitSub = current.offline ? 'They stepped away — auto-play in a moment.' : 'Get ready. Your turn is next.';
  } else {
    waitTitle = 'Get ready…';
    waitSub = 'Your turn is coming up.';
  }

  const meCls = ['pp-me', isMyTurn ? 'is-turn' : '', you.folded ? 'is-folded' : '', you.offline ? 'is-offline' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className={`g-root poker-root poker-phone ${isMyTurn ? 'is-my-turn' : ''}`}>
      <div className="pp-inner">
        <header className="pp-head">
          <span className="g-chip is-accent">
            HAND {state.handNumber}/{state.maxHands}
          </span>
          <span className="pp-street">{STREET_LABEL[state.street] || 'PRE-FLOP'}</span>
          <div className={`pp-clock ${low ? 'is-low' : ''} ${isMyTurn ? 'is-mine' : ''}`}>
            <b>{secondsLeft}s</b>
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

        <section className={`pp-board-wrap ${isShowdown ? 'is-showdown' : ''}`} aria-label="Shared cards and pot">
          <div className="pp-pot">
            <span className="micro">{isShowdown && (sd?.pots?.length || 0) > 1 ? 'TOTAL POT' : 'POT'}</span>
            <b key={pot} className="g-bump">
              <i>◈</i>
              {fmt(pot)}
            </b>
            {isShowdown && (sd?.pots?.length || 0) > 1 ? <span className="pp-potsplit">{sd.pots.length} POTS</span> : null}
          </div>

          {isPlaying && Number(state.currentBet) > 0 ? (
            <span className="pp-tocall">TO CALL {fmt(state.currentBet)}</span>
          ) : null}

          <div className="pp-board" role="group" aria-label={`Community cards: ${board.length} of 5 dealt`}>
            {Array.from({ length: 5 }, (_, i) => {
              const card = board[i];
              return card ? (
                <Card
                  key={`${state.handNumber}-${i}-${card}`}
                  card={card}
                  size="sm"
                  animate
                  index={i}
                  best={bestSet.has(card)}
                />
              ) : (
                <Card key={`slot-${state.handNumber}-${i}`} card={null} size="sm" />
              );
            })}
          </div>

          {isShowdown ? (
            <ShowdownBanner state={state} byId={byId} />
          ) : (
            <span className="pp-felt-label">{isMyTurn ? 'YOUR TURN — PICK AN ACTION BELOW' : 'GOOD LUCK!'}</span>
          )}
        </section>

        <section className={meCls} style={{ '--c': me.color }} aria-label="Your hand">
          <div className="pp-me-cards">
            {you.inHand && cards.length ? (
              cards.map((c, i) => (
                <Card
                  key={`${state.handNumber}-${i}-${c}`}
                  card={c}
                  size="lg"
                  animate
                  index={i}
                  dim={you.folded}
                  best={bestSet.has(c)}
                />
              ))
            ) : (
              <>
                <Card card={null} size="lg" />
                <Card card={null} size="lg" />
              </>
            )}
          </div>
          <div className="pp-me-info">
            <div className="pp-me-name">
              <span className="pp-avatar">{me.avatar}</span>
              <b>{me.name}</b>
              <em className="you-tag">YOU</em>
              {meSeat?.isDealer ? <i className="poker-dealer" title="Dealer">D</i> : null}
              {meSeat?.isSmallBlind ? <i className="poker-blind-tag">SB</i> : null}
              {meSeat?.isBigBlind ? <i className="poker-blind-tag">BB</i> : null}
            </div>
            <div className="pp-me-chips">
              <span>
                <i>◈</i> <b>{fmt(you.chips)}</b>
              </span>
              {you.streetBet > 0 ? <span className="poker-bet">BET {fmt(you.streetBet)}</span> : null}
            </div>
            {handHint || status ? (
              <div className="pp-me-sub">
                {handHint ? <span className="pp-hint">{handHint}</span> : null}
                {status ? <span className={`pp-status is-${status.key}`}>{status.text}</span> : null}
                {isShowdown && you.won > 0 ? <span className="pp-won">+{fmt(you.won)}</span> : null}
              </div>
            ) : null}
          </div>
        </section>

        <section className="pp-opps" aria-label="Other players">
          {opponents.map((p) => {
            const st = seatStatus(p, state);
            const shown = isShowdown && p.holeCards?.length ? p.holeCards : null;
            const cls = [
              'pp-opp',
              p.isTurn ? 'is-turn' : '',
              p.folded ? 'is-folded' : '',
              p.allIn ? 'is-allin' : '',
              !p.inHand ? 'is-out' : '',
              p.offline ? 'is-offline' : '',
              isShowdown && winners.has(p.id) ? 'is-winner' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <div key={p.id} className={cls} style={{ '--c': p.color }}>
                <span className="pp-opp-avatar">{p.avatar}</span>
                <div className="pp-opp-text">
                  <span className="pp-opp-name">
                    {p.name}
                    {p.isDealer ? <i className="poker-dealer">D</i> : null}
                  </span>
                  <span className="pp-opp-chips">
                    <i>◈</i> {fmt(p.chips)}
                    {st ? <em className={`poker-seat-status is-${st.key}`}>{st.text}</em> : null}
                  </span>
                </div>
                {p.streetBet > 0 ? (
                  <span className="poker-bet">
                    <i>◈</i>
                    {fmt(p.streetBet)}
                  </span>
                ) : null}
                {shown ? (
                  <span className="pp-opp-cards">
                    {shown.map((c, i) => (
                      <Card key={`${c}-${i}`} card={c} size="xs" best={bestSet.has(c)} />
                    ))}
                  </span>
                ) : null}
              </div>
            );
          })}
        </section>

        {lastLog ? (
          <div className="pp-ticker" key={lastLog.seq} aria-live="polite">
            <span aria-hidden="true">{LOG_ICON[lastLog.kind] || '•'}</span>
            {lastLog.text}
          </div>
        ) : null}

        <section className="pp-bottom" aria-label={isMyTurn ? 'Your action' : 'Table status'}>
          {isMyTurn ? (
            <ActionBar state={state} you={you} send={send} isMyTurn={isMyTurn} />
          ) : (
            <WaitPanel
              isShowdown={isShowdown}
              title={waitTitle}
              sub={waitSub}
              current={current}
              hint={handHint}
              finalHand={isFinalHand && isShowdown}
            />
          )}
        </section>
      </div>
    </div>
  );
}

export default function PokerGame(props) {
  const state = props.state;
  if (!state || !state.you || !Array.isArray(state.players)) return null;
  return <PokerPhone {...props} />;
}

PokerGame.gameId = 'poker';
