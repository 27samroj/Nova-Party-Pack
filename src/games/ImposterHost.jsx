import { useMemo } from 'react';
import './imposter.css';

const STEPS = ['Peek', 'Clues', 'Vote', 'Reveal'];
const PHASE_STEP = { reveal: 0, clue: 1, vote: 2, result: 3, over: 3 };
const NO_PLAYERS = [];

function Confetti() {
  return (
    <div className="imp-confetti" aria-hidden="true">
      {Array.from({ length: 14 }).map((_, i) => (
        <i key={i} style={{ '--i': i }} />
      ))}
    </div>
  );
}

export default function ImposterHost({ state }) {
  const players = state?.players || NO_PLAYERS;
  const byId = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p])), [players]);

  if (!state) return null;

  const ph = state.phase;
  const stepIndex = PHASE_STEP[ph] ?? 0;
  const { ready = {}, offline = {} } = state;
  const clues = state.clues || {};
  const timeLeft = state.timeLeft ?? 0;
  const timeLimit = state.timeLimit || 1;
  const pct = Math.max(0, Math.min(100, (timeLeft / Math.max(0.1, timeLimit)) * 100));
  const secondsLeft = Math.max(0, Math.ceil(timeLeft));
  const low = timeLeft <= Math.min(6, timeLimit * 0.3);
  const onlineCount = players.filter((p) => !offline[p.id]).length;
  const readyCount = players.filter((p) => ready[p.id]).length;
  const clueCount = players.filter((p) => clues[p.id]?.submitted).length;
  const voteCount = state.voteCount ?? 0;
  const clueOrder = state.clueOrder?.length ? state.clueOrder : players.map((p) => p.id);
  const category = state.category || state.you?.category || '';

  const verdict = ph === 'result' || ph === 'over';
  const crewWin = state.winnerSide === 'crew';
  const ejected = state.ejectedId ? byId[state.ejectedId] : null;
  const imposterPlayers = (state.imposters || []).map((id) => byId[id]).filter(Boolean);
  const isFoe = (id) => (state.imposters || []).includes(id);
  const rated = verdict
    ? [...clueOrder].filter((id) => byId[id]).sort((a, b) => (state.tally?.[b] || 0) - (state.tally?.[a] || 0))
    : [];
  const maxVotes = rated.reduce((m, id) => Math.max(m, state.tally?.[id] || 0), 0);
  const abstained = verdict ? players.filter((p) => !state.votes?.[p.id]) : [];

  return (
    <div className={`g-root imp-root imp-host ${crewWin && verdict ? 'imp-fun-crew' : ''}`}>
      <div className="g-scroll imp-hscroll">
        <div className="imp-hshell">
          <header className="imp-htop">
            <div className="imp-hbrand">
              <span className="imp-hlogo" aria-hidden="true">
                🕵️
              </span>
              <div className="imp-hbrand-text">
                <span className="micro">IMPOSTER</span>
                <h1>Who is fibbing?</h1>
              </div>
            </div>

            <ol className="imp-hsteps" aria-label="Game progress">
              {STEPS.map((label, i) => (
                <li
                  key={label}
                  className={`imp-hstep ${i === stepIndex ? 'is-active' : ''} ${i < stepIndex ? 'is-done' : ''}`}
                >
                  <span className="imp-hstep-num">{i < stepIndex ? '✓' : i + 1}</span>
                  <span>{label}</span>
                </li>
              ))}
            </ol>

            <div className={`imp-htimer ${low ? 'is-low' : ''}`}>
              <span className="imp-htimer-num">{secondsLeft}s</span>
              <div className="g-timer imp-timer" role="presentation">
                <i style={{ width: `${pct}%` }} />
              </div>
            </div>
          </header>

          {/* ---------------- 1. Everyone peeks at their card ---------------- */}
          {ph === 'reveal' ? (
            <section className="imp-hpanel imp-hreveal" aria-label="Get ready">
              <span className="imp-hkicker">ROUND {state.round || 1} · GET READY</span>
              <h2 className="imp-hbig">Everyone, peek at your secret card!</h2>
              <p className="imp-hsub">
                One of you is the imposter and has no idea what the word is. Look at your phone, then tap
                “I&apos;m ready”.
              </p>

              <div className="imp-hready-grid">
                {players.map((p, idx) => {
                  const isReady = Boolean(ready[p.id]);
                  const off = Boolean(offline[p.id]);
                  return (
                    <div
                      key={p.id}
                      className={`imp-hready ${isReady ? 'is-ready' : ''} ${off ? 'is-off' : ''}`}
                      style={{ '--c': p.color, '--i': idx }}
                    >
                      <span className="imp-havatar imp-havatar-big" style={{ '--c': p.color }}>
                        {p.avatar}
                        {isReady ? (
                          <i className="imp-check" aria-hidden="true">
                            ✓
                          </i>
                        ) : null}
                      </span>
                      <b>{p.name}</b>
                      <span className="imp-hready-state">{off ? 'Away' : isReady ? 'Ready!' : 'Reading…'}</span>
                    </div>
                  );
                })}
              </div>

              <div className="imp-hstrip">
                {category ? <span className="g-chip is-accent">Category · {category}</span> : null}
                <span className="g-chip">
                  {readyCount} / {players.length} ready
                </span>
                <span className="imp-hhint">Nobody can see anyone else&apos;s card!</span>
              </div>
            </section>
          ) : null}

          {/* ---------------- 2. Clues are being written ---------------- */}
          {ph === 'clue' ? (
            <section className="imp-hpanel imp-hphase" aria-label="Writing clues">
              <span className="imp-hkicker">STEP 2 · ONE CLUE EACH</span>
              <h2 className="imp-hbig">Write a clue without giving it away</h2>
              <p className="imp-hsub">
                Everyone writes one short clue about the secret word. The imposter has to bluff!
              </p>

              <div className="imp-hclue-grid">
                {players.map((p, idx) => {
                  const done = Boolean(clues[p.id]?.submitted);
                  const off = Boolean(offline[p.id]);
                  return (
                    <div
                      key={p.id}
                      className={`imp-hcard ${done ? 'is-done' : ''} ${off ? 'is-off' : ''}`}
                      style={{ '--c': p.color, '--i': idx }}
                    >
                      <span className="imp-havatar" style={{ '--c': p.color }}>
                        {p.avatar}
                      </span>
                      <div className="imp-hcard-body">
                        <b>{p.name}</b>
                        <span className="imp-hstatus">{off ? 'Away' : done ? 'Clue locked!' : 'Thinking…'}</span>
                      </div>
                      <span className={`imp-hstamp ${done ? 'is-on' : ''}`} aria-hidden="true">
                        {off ? '—' : done ? '✓' : '…'}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="imp-hstrip">
                {category ? <span className="g-chip is-accent">Category · {category}</span> : null}
                <span className="g-chip">
                  {clueCount} / {onlineCount} clues in
                </span>
                <span className="imp-hhint">The clues appear here as soon as it is time to vote.</span>
              </div>
            </section>
          ) : null}

          {/* ---------------- 3. Read the clues and vote ---------------- */}
          {ph === 'vote' ? (
            <section className="imp-hpanel imp-hphase" aria-label="Voting">
              <div className="imp-hphase-head">
                <div>
                  <span className="imp-hkicker">STEP 3 · VOTE</span>
                  <h2 className="imp-hbig">Which clue sounds fishy?</h2>
                </div>
                <div className="imp-hvote-pill">
                  <span aria-hidden="true">✉️</span>
                  <b>
                    {voteCount} / {onlineCount}
                  </b>
                  <span>votes in</span>
                </div>
              </div>

              <div className="imp-hcluewall">
                {clueOrder.map((id, idx) => {
                  const p = byId[id];
                  if (!p) return null;
                  const text = clues[id];
                  return (
                    <article key={id} className="imp-hclue" style={{ '--c': p.color, '--i': idx }}>
                      <header>
                        <span className="imp-havatar" style={{ '--c': p.color }}>
                          {p.avatar}
                        </span>
                        <b>{p.name}</b>
                      </header>
                      <p>{text || '— no clue —'}</p>
                    </article>
                  );
                })}
              </div>

              <div className="imp-hstrip">
                <span className="g-chip is-accent">Pick the player you trust the least on your phone</span>
                <span className="imp-hhint">Most votes gets voted out!</span>
              </div>
            </section>
          ) : null}

          {/* ---------------- 4. The big reveal ---------------- */}
          {verdict ? (
            <section className="imp-hverdict" aria-label="The reveal">
              <div className={`imp-hbanner g-pop ${crewWin ? 'is-crew' : 'is-imp'}`}>
                <Confetti />
                <span className="imp-hbanner-eyebrow">THE REVEAL</span>
                <h2>{crewWin ? 'CREW WINS!' : state.ejectedId ? 'IMPOSTER WINS!' : 'NOBODY VOTED OUT!'}</h2>
                <p>
                  {state.headline ||
                    `${crewWin ? 'You found the imposter!' : 'The imposter got away!'} The secret word was ${String(
                      state.word || ''
                    ).toUpperCase()}.`}
                </p>
              </div>

              <div className="imp-hverdict-grid">
                <article className="imp-hpanel imp-hword-panel" style={{ '--i': 0 }}>
                  <span className="micro">THE SECRET WORD WAS</span>
                  <span className="imp-hword">{state.word || '—'}</span>
                  {state.category ? <span className="g-chip is-accent">Category · {state.category}</span> : null}
                </article>

                <article className="imp-hpanel imp-hreveal-panel" style={{ '--i': 1 }}>
                  <span className="micro">{imposterPlayers.length > 1 ? 'THE IMPOSTERS WERE' : 'THE IMPOSTER WAS'}</span>
                  {imposterPlayers.map((p) => (
                    <div key={p.id} className="imp-person is-foe g-pop">
                      <span className="g-avatar" style={{ '--c': p.color }}>
                        {p.avatar}
                      </span>
                      <span className="imp-person-name">{p.name}</span>
                      <span className="imp-hstamp is-foe is-on" aria-hidden="true">
                        🕵️
                      </span>
                    </div>
                  ))}
                  {imposterPlayers.length === 0 ? <p className="imp-none">No imposter was recorded.</p> : null}
                </article>

                <article className="imp-hpanel imp-hreveal-panel" style={{ '--i': 2 }}>
                  <span className="micro">VOTED OUT</span>
                  {ejected ? (
                    <div className={`imp-person g-pop ${isFoe(ejected.id) ? 'is-foe' : ''}`}>
                      <span className="g-avatar" style={{ '--c': ejected.color }}>
                        {ejected.avatar}
                      </span>
                      <span className="imp-person-name">{ejected.name}</span>
                      <span className={`imp-badge ${isFoe(ejected.id) ? 'is-imposter' : 'is-crew'}`}>
                        {isFoe(ejected.id) ? 'IMPOSTER' : 'INNOCENT'}
                      </span>
                    </div>
                  ) : (
                    <p className="imp-none">Nobody! The vote was tied (or nobody voted).</p>
                  )}
                  {abstained.length ? (
                    <p className="imp-abstain">
                      No vote from: {abstained.map((p) => `${p.avatar} ${p.name}`).join(' · ')}
                    </p>
                  ) : null}
                </article>

                <article className="imp-hpanel imp-htally-panel" style={{ '--i': 3 }}>
                  <span className="micro">VOTE BREAKDOWN</span>
                  <ul className="imp-tally-list">
                    {rated.map((id) => {
                      const p = byId[id];
                      const count = state.tally?.[id] || 0;
                      const voters = players.filter((v) => state.votes?.[v.id] === id);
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
                                  width: `${
                                    maxVotes > 0 && count > 0 ? Math.max(8, Math.round((count / maxVotes) * 100)) : 0
                                  }%`,
                                }}
                              />
                            </div>
                            {voters.length ? (
                              <div className="imp-tally-voters">
                                {voters.map((v) => (
                                  <span key={v.id}>
                                    <em aria-hidden="true">{v.avatar}</em>
                                    {v.name}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </article>
              </div>

              <p className="imp-auto-note micro">FINAL SCORES ARE ON THE WAY…</p>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

ImposterHost.gameId = 'imposter';
