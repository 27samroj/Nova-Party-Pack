import { useEffect, useMemo, useRef, useState } from 'react';
import './imposter.css';

const STEPS = ['Peek', 'Clues', 'Vote', 'Reveal'];
const PHASE_STEP = { reveal: 0, clue: 1, vote: 2, result: 3, over: 3 };
const MAX_CLUE = 45;
const NO_PLAYERS = [];

export default function ImposterGame({ me, state, send }) {
  const [clueText, setClueText] = useState('');
  const [pendingClue, setPendingClue] = useState(false);
  const [selected, setSelected] = useState(null);
  const [pendingVote, setPendingVote] = useState(false);
  const inputRef = useRef(null);

  const phase = state?.phase;
  const myClue = state?.you?.clue || null;
  const myVote = state?.you?.votedFor || null;

  // New phase: wipe drafts and focus the clue box when it is time to write.
  useEffect(() => {
    setClueText('');
    setPendingClue(false);
    setSelected(null);
    setPendingVote(false);
    if (phase === 'clue') {
      const t = setTimeout(() => inputRef.current?.focus(), 250);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [phase]);

  // Clear the draft once the server confirms the clue.
  useEffect(() => {
    if (myClue) {
      setClueText('');
      setPendingClue(false);
    }
  }, [myClue]);
  useEffect(() => {
    if (myVote) setPendingVote(false);
  }, [myVote]);
  useEffect(() => {
    if (!pendingClue) return undefined;
    const t = setTimeout(() => setPendingClue(false), 1500);
    return () => clearTimeout(t);
  }, [pendingClue]);
  useEffect(() => {
    if (!pendingVote) return undefined;
    const t = setTimeout(() => setPendingVote(false), 1600);
    return () => clearTimeout(t);
  }, [pendingVote]);

  const players = state?.players || NO_PLAYERS;
  const byId = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p])), [players]);

  if (!state || !state.you || !me) return null;

  const ph = state.phase;
  const verdict = ph === 'result' || ph === 'over';
  const { you, ready = {}, offline = {} } = state;
  const clues = state.clues || {};
  const timeLeft = state.timeLeft ?? 0;
  const timeLimit = state.timeLimit || 1;
  const stepIndex = PHASE_STEP[ph] ?? 0;
  const pct = Math.max(0, Math.min(100, (timeLeft / Math.max(0.1, timeLimit)) * 100));
  const secondsLeft = Math.max(0, Math.ceil(timeLeft));
  const low = timeLeft <= Math.min(6, timeLimit * 0.3);
  const onlineCount = players.filter((p) => !offline[p.id]).length;
  const readyCount = players.filter((p) => ready[p.id]).length;
  const myReady = Boolean(you.isReady || ready[me.id]);
  const clueOrder = state.clueOrder?.length ? state.clueOrder : players.map((p) => p.id);
  const clueCount = players.filter((p) => clues[p.id]?.submitted).length;
  const voteCount = state.voteCount ?? 0;

  const submitClue = (event) => {
    event.preventDefault();
    const text = clueText.replace(/\s+/g, ' ').trim().slice(0, MAX_CLUE);
    if (!text || pendingClue || myClue || ph !== 'clue') return;
    setPendingClue(true);
    send({ type: 'clue', text });
  };

  const submitVote = () => {
    if (!selected || myVote || pendingVote || ph !== 'vote') return;
    setPendingVote(true);
    send({ type: 'vote', targetId: selected });
  };

  // Verdict helpers
  const crewWin = state.winnerSide === 'crew';
  const ejected = state.ejectedId ? byId[state.ejectedId] : null;
  const imposterPlayers = (state.imposters || []).map((id) => byId[id]).filter(Boolean);
  const isFoe = (id) => (state.imposters || []).includes(id);
  const iWon = verdict ? (crewWin ? !you.isImposter : Boolean(you.isImposter)) : false;
  const rated = verdict
    ? [...clueOrder].filter((id) => byId[id]).sort((a, b) => (state.tally?.[b] || 0) - (state.tally?.[a] || 0))
    : [];
  const maxVotes = rated.reduce((m, id) => Math.max(m, state.tally?.[id] || 0), 0);

  return (
    <div className={`g-root imp-root ${you.isImposter ? 'imp-mode-imposter' : 'imp-mode-crew'}`}>
      <div className="g-scroll imp-scroll">
        <div className="imp-shell">
          <header className="imp-top">
            <ol className="imp-steps" aria-label="Game progress">
              {STEPS.map((label, i) => (
                <li
                  key={label}
                  className={`imp-step ${i === stepIndex ? 'is-active' : ''} ${i < stepIndex ? 'is-done' : ''}`}
                  aria-current={i === stepIndex ? 'step' : undefined}
                >
                  <span className="imp-step-num">{i < stepIndex ? '✓' : i + 1}</span>
                  <span className="imp-step-label">{label}</span>
                </li>
              ))}
            </ol>
            <div className={`imp-timer-wrap ${low ? 'is-low' : ''}`}>
              <span className="imp-timer-label">{secondsLeft}s</span>
              <div
                className={`g-timer imp-timer ${low ? 'is-low' : ''}`}
                role="progressbar"
                aria-label="Time left"
                aria-valuemin={0}
                aria-valuemax={Math.ceil(timeLimit)}
                aria-valuenow={secondsLeft}
              >
                <i style={{ width: `${pct}%` }} />
              </div>
            </div>
          </header>

          {/* ---------------- 1. Peek at your secret card ---------------- */}
          {ph === 'reveal' ? (
            <section className="imp-reveal" aria-label="Your secret role">
              <div className={`imp-card g-pop ${you.isImposter ? 'imp-card-imposter' : 'imp-card-crew'}`}>
                <span className="imp-card-glyph" aria-hidden="true">
                  {you.isImposter ? '🕵️' : '🗝️'}
                </span>
                <span className="micro imp-card-kicker">
                  {you.isImposter ? 'SHH… YOU ARE THE IMPOSTER' : 'YOUR SECRET WORD'}
                </span>
                {you.isImposter ? (
                  <>
                    <span className="imp-mystery" aria-label="Unknown word">
                      ???
                    </span>
                    <span className="g-chip is-accent imp-cat-chip">Category · {you.category}</span>
                    <p className="imp-card-text">
                      You don&apos;t know the word. Listen closely, bluff smoothly, and don&apos;t get caught!
                    </p>
                  </>
                ) : (
                  <>
                    <span className="imp-word">{you.word}</span>
                    <span className="g-chip is-accent imp-cat-chip">Category · {you.category}</span>
                    <p className="imp-card-text">
                      Give a clue that proves you know the word — but keep it a little sneaky.
                    </p>
                  </>
                )}
                <span className="imp-role-note">Only you can see this card. Keep it secret!</span>
              </div>

              <button
                type="button"
                className={`btn btn-primary btn-lg imp-ready-btn ${myReady ? 'is-ready' : ''}`}
                disabled={myReady}
                onClick={() => send({ type: 'ready' })}
              >
                {myReady ? 'READY ✓ — WAITING FOR EVERYONE…' : 'I’M READY!'}
              </button>

              <div className="imp-ready-wrap">
                <div className="imp-ready-row">
                  {players.map((p) => (
                    <span
                      key={p.id}
                      className={`imp-ready-person ${ready[p.id] ? 'is-ready' : ''} ${offline[p.id] ? 'is-offline' : ''}`}
                      style={{ '--c': p.color }}
                      title={`${p.name} — ${offline[p.id] ? 'away' : ready[p.id] ? 'ready' : 'reading their card'}`}
                    >
                      {p.avatar}
                      {ready[p.id] ? (
                        <i className="imp-ready-check" aria-hidden="true">
                          ✓
                        </i>
                      ) : null}
                    </span>
                  ))}
                </div>
                <span className="micro imp-ready-count">
                  {readyCount} / {players.length} READY
                </span>
              </div>
            </section>
          ) : null}

          {/* ---------------- 2. Write your clue ---------------- */}
          {ph === 'clue' ? (
            <section className="imp-phase" aria-label="Write your clue">
              <div className="imp-head">
                <span className="g-eyebrow">STEP 2 · ONE CLUE EACH</span>
                <h2 className="g-title">Drop your clue.</h2>
                <p className="g-sub">
                  {you.isImposter
                    ? 'Sound like you know the word. Use the category as your anchor and stay a little vague.'
                    : 'Sound like you know the word — without saying the word or the category.'}
                </p>
              </div>

              <div className="imp-secret-strip">
                <span className={`imp-role-pill ${you.isImposter ? 'is-imposter' : 'is-crew'}`}>
                  {you.isImposter ? '🕵️ IMPOSTER' : '🙂 CREW'}
                </span>
                {you.isImposter ? (
                  <span className="g-chip is-accent">Category · {you.category}</span>
                ) : (
                  <span className="g-chip is-accent">Word · {you.word}</span>
                )}
                <span className="imp-strip-hint">
                  {clueCount} / {onlineCount} clues in
                </span>
              </div>

              {myClue ? (
                <div className="imp-locked g-pop">
                  <span className="imp-locked-mark" aria-hidden="true">
                    ✓
                  </span>
                  <div className="imp-locked-text">
                    <b>“{myClue}”</b>
                    <span>Clue locked! Waiting for the rest of the crew…</span>
                  </div>
                  <span className="g-chip">
                    {clueCount}/{onlineCount} IN
                  </span>
                </div>
              ) : (
                <form className="imp-clue-form" onSubmit={submitClue}>
                  <input
                    ref={inputRef}
                    className="g-input"
                    value={clueText}
                    onChange={(e) => setClueText(e.target.value.slice(0, MAX_CLUE))}
                    placeholder={you.isImposter ? 'One short, safe clue…' : 'One short clue about the word…'}
                    maxLength={MAX_CLUE}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck="false"
                    aria-label="Your clue"
                    disabled={pendingClue}
                  />
                  <button
                    type="submit"
                    className="btn btn-primary btn-lg imp-clue-btn"
                    disabled={!clueText.trim() || pendingClue}
                  >
                    {pendingClue ? 'LOCKING…' : 'LOCK IT IN'}
                  </button>
                </form>
              )}

              {!myClue ? (
                <div className="imp-clue-meta">
                  <span>{clueText.trim().length}/{MAX_CLUE} letters</span>
                  <span>{clueText.trim() ? 'Press Enter to lock it in' : 'One clue only — make it count'}</span>
                </div>
              ) : null}

              <div className="imp-panel-label">
                <span className="micro">THE CREW</span>
                <span className="micro muted">{clueCount} / {onlineCount} CLUES LOCKED</span>
              </div>
              <div className="imp-status-grid">
                {players.map((p) => {
                  const done = Boolean(clues[p.id]?.submitted);
                  const off = Boolean(offline[p.id]);
                  return (
                    <div
                      key={p.id}
                      className={`imp-status ${done ? 'is-done' : ''} ${p.id === me.id ? 'is-me' : ''} ${
                        off ? 'is-offline' : ''
                      }`}
                    >
                      <span className="g-avatar" style={{ '--c': p.color }}>
                        {p.avatar}
                      </span>
                      <div className="imp-status-text">
                        <span className="imp-status-name">
                          {p.name}
                          {p.id === me.id ? ' (you)' : ''}
                        </span>
                        <span className="imp-status-flag">
                          {off ? 'Away' : done ? 'Clue locked' : 'Thinking…'}
                        </span>
                      </div>
                      <span className="imp-status-check" aria-hidden="true">
                        {off ? '—' : done ? '✓' : '…'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* ---------------- 3. Vote for a suspect ---------------- */}
          {ph === 'vote' ? (
            <section className="imp-phase" aria-label="Vote for a suspect">
              <div className="imp-head">
                <span className="g-eyebrow">STEP 3 · WHO IS FIBBING?</span>
                <h2 className="g-title">Who is the imposter?</h2>
                <p className="g-sub">Read every clue. Pick the player you trust the least.</p>
              </div>

              <div className="imp-secret-strip">
                <span className={`imp-role-pill ${you.isImposter ? 'is-imposter' : 'is-crew'}`}>
                  {you.isImposter ? '🕵️ IMPOSTER' : '🙂 CREW'}
                </span>
                {you.isImposter ? (
                  <span className="g-chip is-accent">Category · {you.category}</span>
                ) : (
                  <span className="g-chip is-accent">Word · {you.word}</span>
                )}
                <span className="imp-strip-hint">{voteCount} / {onlineCount} votes in</span>
              </div>

              <div className="imp-vote-grid">
                {clueOrder.map((id, idx) => {
                  const p = byId[id];
                  if (!p) return null;
                  const text = clues[id];
                  const off = Boolean(offline[id]);
                  const isSelf = id === me.id;
                  const isVoted = myVote === id;
                  const isPicked = selected === id && !myVote;
                  const tag = isVoted ? 'YOUR VOTE' : isSelf ? 'YOU' : isPicked ? 'PICKED' : off ? 'AWAY' : '';
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`imp-clue-card ${isSelf ? 'is-self' : ''} ${isPicked ? 'is-selected' : ''} ${
                        isVoted ? 'is-voted' : ''
                      } ${off ? 'is-offline' : ''}`}
                      style={{ '--i': idx }}
                      disabled={isSelf || Boolean(myVote)}
                      onClick={() => setSelected(id)}
                      aria-pressed={isPicked || isVoted}
                      aria-label={`${p.name}: ${text || 'no clue'}${isSelf ? ' (you)' : ''}`}
                    >
                      <span className="imp-clue-head">
                        <span className="g-avatar" style={{ '--c': p.color }}>
                          {p.avatar}
                        </span>
                        <span className="imp-clue-name">
                          {p.name}
                          {isSelf ? ' (you)' : ''}
                        </span>
                        <span className="imp-clue-tag">{tag}</span>
                      </span>
                      <span className={`imp-clue-text ${text ? '' : 'imp-clue-empty'}`}>{text || '— no clue —'}</span>
                    </button>
                  );
                })}
              </div>

              <div className="imp-vote-bar">
                <div className="imp-vote-info">
                  <span className="micro">
                    {myVote
                      ? 'VOTE LOCKED ✓'
                      : selected
                        ? `YOU PICKED ${byId[selected]?.name ?? ''}`
                        : 'PICK A SUSPECT'}
                  </span>
                  <span className="imp-vote-count">
                    {voteCount} / {onlineCount} VOTES IN
                  </span>
                </div>
                {myVote ? (
                  <button type="button" className="btn btn-lg imp-vote-btn is-locked" disabled>
                    VOTE SENT ✓ — WAITING FOR THE CREW
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary btn-lg imp-vote-btn"
                    disabled={!selected || pendingVote}
                    onClick={submitVote}
                  >
                    {pendingVote ? 'SENDING…' : selected ? `VOTE FOR ${(byId[selected]?.name || '').toUpperCase()}` : 'LOCK IN VOTE'}
                  </button>
                )}
              </div>
            </section>
          ) : null}

          {/* ---------------- 4. The reveal ---------------- */}
          {verdict ? (
            <section className="imp-verdict" aria-label="The reveal">
              <div className={`imp-verdict-banner g-pop ${crewWin ? 'is-crew-win' : 'is-imposter-win'}`}>
                <span className="eyebrow">
                  <span className="eyebrow-star">★</span> THE REVEAL
                </span>
                <h2 className="imp-verdict-title">
                  {crewWin ? 'CREW WINS!' : state.ejectedId ? 'IMPOSTER WINS!' : 'NOBODY VOTED OUT!'}
                </h2>
                <p className="imp-verdict-sub">
                  {state.headline || `The secret word was ${String(state.word || '').toUpperCase()}.`}
                </p>
                <span className={`imp-youtag ${iWon ? 'is-win' : 'is-lose'}`}>
                  {iWon ? `🎉 You win! +100` : 'Better luck next round!'}
                </span>
              </div>

              <div className="imp-verdict-grid">
                <article className="imp-reveal-card imp-word-card g-pop">
                  <span className="micro">THE SECRET WORD WAS</span>
                  <span className="imp-vword">{state.word}</span>
                  <span className="g-chip is-accent">Category · {state.category}</span>
                </article>

                <article className="imp-reveal-card g-pop">
                  <span className="micro">{imposterPlayers.length > 1 ? 'THE IMPOSTERS WERE' : 'THE IMPOSTER WAS'}</span>
                  {imposterPlayers.map((p) => (
                    <div key={p.id} className="imp-person is-foe">
                      <span className="g-avatar" style={{ '--c': p.color }}>
                        {p.avatar}
                      </span>
                      <span className="imp-person-name">
                        {p.name}
                        {p.id === me.id ? ' (you)' : ''}
                      </span>
                      <span className="imp-badge is-imposter">🕵️ IMPOSTER</span>
                    </div>
                  ))}
                  <p className="imp-fine">The crew see the word. The imposter only sees the category.</p>
                </article>

                <article className="imp-reveal-card g-pop">
                  <span className="micro">VOTED OUT</span>
                  {ejected ? (
                    <div className={`imp-person ${isFoe(ejected.id) ? 'is-foe' : ''}`}>
                      <span className="g-avatar" style={{ '--c': ejected.color }}>
                        {ejected.avatar}
                      </span>
                      <span className="imp-person-name">
                        {ejected.name}
                        {ejected.id === me.id ? ' (you)' : ''}
                      </span>
                      <span className={`imp-badge ${isFoe(ejected.id) ? 'is-imposter' : 'is-crew'}`}>
                        {isFoe(ejected.id) ? 'IMPOSTER' : 'INNOCENT'}
                      </span>
                    </div>
                  ) : (
                    <p className="imp-none">Nobody! The vote was tied (or nobody voted).</p>
                  )}
                </article>
              </div>

              <div className="imp-reveal-card imp-tally-card g-pop">
                <span className="micro">VOTE BREAKDOWN</span>
                <ul className="imp-tally-list">
                  {rated.map((id) => {
                    const p = byId[id];
                    const count = state.tally?.[id] || 0;
                    const isOut = id === state.ejectedId;
                    return (
                      <li key={id} className={`imp-tally-row ${isOut ? 'is-ejected' : ''}`}>
                        <span className="g-avatar" style={{ '--c': p.color }}>
                          {p.avatar}
                        </span>
                        <div className="imp-tally-info">
                          <div className="imp-tally-top">
                            <b>{p.name}</b>
                            {isOut ? <span className="imp-badge is-out">VOTED OUT</span> : null}
                            <span className="imp-tally-count">
                              {count} vote{count === 1 ? '' : 's'}
                            </span>
                          </div>
                          <div className="imp-tally-bar" aria-hidden="true">
                            <i
                              style={{
                                width: `${maxVotes > 0 && count > 0 ? Math.max(8, Math.round((count / maxVotes) * 100)) : 0}%`,
                              }}
                            />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <p className="imp-auto-note micro">FINAL SCORES ARE ON THE WAY…</p>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

ImposterGame.gameId = 'imposter';
