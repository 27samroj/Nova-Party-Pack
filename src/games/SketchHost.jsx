import { useEffect, useMemo, useRef } from 'react';
import SketchBoard from './SketchBoard.jsx';
import './sketch.css';

const NO_PLAYERS = [];

// Doodle Dash — big-screen host view. Shows the live drawing, the word or mask,
// the guess feed and the scores. Never reads `me`.
export default function SketchHost({ state }) {
  const feedRef = useRef(null);

  const guesses = state?.guesses || NO_PLAYERS;
  const phase = state?.phase;

  useEffect(() => {
    const el = feedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [guesses.length, phase]);

  const gainsList = useMemo(() => {
    const gains = state?.lastRound?.gains || {};
    const players = state?.players || NO_PLAYERS;
    return [...players]
      .filter((p) => (gains[p.id] || 0) > 0)
      .sort((a, b) => (gains[b.id] || 0) - (gains[a.id] || 0));
  }, [state?.lastRound, state?.players]);

  if (!state) return null;

  const {
    roundIndex = 0,
    totalRounds = 1,
    drawerId,
    word,
    category,
    mask,
    timeLeft = 0,
    phaseLimit = 1,
    strokes = [],
    players = NO_PLAYERS,
    offline = {},
    drawerLeft = false,
    graceLeft = 0,
    lastRound = null,
  } = state;

  const drawer =
    players.find((p) => p.id === drawerId) || { name: 'The artist', avatar: '🖍️', color: '#D946C8' };
  const displayedWord =
    phase === 'intermission' || phase === 'over' ? lastRound?.word || word || '' : word || '';
  const wordVisible = Boolean(displayedWord);
  const secondsLeft = Math.max(0, Math.ceil(timeLeft));
  const timePct = phaseLimit > 0 ? Math.max(0, Math.min(100, (timeLeft / phaseLimit) * 100)) : 0;
  const low = phase === 'drawing' && timeLeft <= 10;
  const roundKey = `${roundIndex}-${drawerId}`;
  const onlineGuessers = players.filter((p) => p.id !== drawerId && !offline[p.id]);
  const guessedCount = onlineGuessers.filter((p) => p.guessed).length;
  const letterCount = (mask || '').replace(/[^_]/g, '').length;
  const sortedPlayers = [...players].sort((a, b) => b.score - a.score);

  let latestCorrect = null;
  for (let i = guesses.length - 1; i >= 0; i -= 1) {
    if (guesses[i].correct) {
      latestCorrect = guesses[i];
      break;
    }
  }
  const latestGuess = guesses[guesses.length - 1];
  const showCorrectBadge =
    phase === 'drawing' && latestCorrect && latestGuess && latestCorrect.id === latestGuess.id;

  return (
    <div className="g-root skh-root">
      <div className="skh-layout">
        <section className="skh-main">
          <header className="skh-top">
            <span className="skh-round">
              ROUND {Math.min(roundIndex + 1, totalRounds)} / {totalRounds}
            </span>
            <div className="skh-who">
              <span className="skh-who-avatar" style={{ '--c': drawer.color }}>
                {drawer.avatar}
              </span>
              <div className="skh-who-text">
                <b>{drawer.name} is drawing</b>
                <span className="micro">Doodle Dash{category ? ` · ${category}` : ''}</span>
              </div>
            </div>
            <div className={`skh-clock ${low ? 'is-low' : ''}`}>
              <span className="skh-clock-num" key={secondsLeft}>
                {secondsLeft}s
              </span>
              <div className="g-timer">
                <i style={{ width: `${timePct}%` }} />
              </div>
            </div>
          </header>

          <div className="skh-board-wrap">
            <div className="skh-board-frame">
              <SketchBoard strokes={strokes} roundKey={roundKey} label="Live drawing" />
            </div>

            {phase === 'drawing' && drawerLeft ? (
              <div className="skh-badge is-warn g-pop">
                ✏️ {drawer.name} stepped away — next round in {Math.max(0, Math.ceil(graceLeft))}s
              </div>
            ) : showCorrectBadge ? (
              <div className="skh-badge is-good g-pop" key={latestCorrect.id}>
                🎉 {latestCorrect.name} got it! +{latestCorrect.gain}
              </div>
            ) : null}

            {phase === 'intro' ? (
              <div className="skh-cover">
                <div className="skh-cover-card">
                  <span className="skh-cover-avatar" style={{ '--c': drawer.color }}>
                    {drawer.avatar}
                  </span>
                  <span className="skh-cover-kicker">
                    ROUND {roundIndex + 1} OF {totalRounds}
                  </span>
                  <h2 className="skh-cover-title">{drawer.name} is drawing!</h2>
                  <p className="skh-cover-sub">Grab your phone and get your guessing thumbs ready.</p>
                  <span className="skh-cover-count" key={secondsLeft}>
                    {Math.max(1, secondsLeft)}
                  </span>
                  <span className="micro">Starts in…</span>
                </div>
              </div>
            ) : null}

            {phase === 'intermission' ? (
              <div className="skh-cover">
                <div className="skh-confetti" aria-hidden="true">
                  {Array.from({ length: 16 }).map((_, i) => (
                    <i key={i} style={{ '--i': i }} />
                  ))}
                </div>
                <div className="skh-cover-card skh-reveal-card" key={`reveal-${roundIndex}`}>
                  <span className="skh-cover-kicker">ROUND {roundIndex + 1} COMPLETE</span>
                  <span className="micro skh-reveal-label">THE WORD WAS</span>
                  <h2 className="skh-reveal-word">{lastRound?.word || displayedWord}</h2>
                  <div className="skh-gains">
                    {gainsList.length ? (
                      gainsList.map((p, i) => (
                        <span key={p.id} className="skh-gain g-pop" style={{ animationDelay: `${i * 80}ms` }}>
                          <span className="skh-gain-avatar" style={{ '--c': p.color }}>
                            {p.avatar}
                          </span>
                          {p.name}
                          <b>+{lastRound.gains[p.id]}</b>
                        </span>
                      ))
                    ) : (
                      <span className="skh-gain is-empty">Nobody scored this round!</span>
                    )}
                  </div>
                  <p className="skh-cover-sub">
                    {roundIndex + 1 >= totalRounds
                      ? 'Final round done — counting up the scores…'
                      : `Next artist in ${secondsLeft}s…`}
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        <aside className="skh-side">
          <div className={`skh-word ${wordVisible ? 'is-out' : ''}`}>
            <span className="micro skh-word-label">
              {phase === 'intermission' ? 'THE WORD WAS' : wordVisible ? 'THE WORD IS' : 'GUESS THE WORD'}
            </span>
            {wordVisible ? (
              <div className="skh-word-big" key={`word-${roundIndex}-${displayedWord}`}>
                {displayedWord}
              </div>
            ) : (
              <div className="skh-word-mask">{mask || '…'}</div>
            )}
            <div className="skh-word-meta">
              {category ? <span className="g-chip is-accent">{category}</span> : null}
              {!wordVisible ? <span className="g-chip">{letterCount} letters</span> : null}
              {phase === 'drawing' ? (
                <span className="g-chip">
                  {guessedCount}/{onlineGuessers.length || 0} guessed
                </span>
              ) : null}
            </div>
          </div>

          <div className="skh-feed-panel">
            <div className="skh-feed-head">
              <span className="micro">GUESSES</span>
              <span className="micro skh-feed-rule">Newest at the bottom</span>
            </div>
            <div className="skh-feed" ref={feedRef}>
              {guesses.length === 0 ? (
                <div className="skh-feed-empty">Guesses show up here as players type on their phones.</div>
              ) : (
                guesses.map((g) =>
                  g.correct ? (
                    <div key={g.id} className="skh-feed-hit g-pop">
                      <span className="skh-feed-avatar" style={{ '--c': g.color }}>
                        {g.avatar}
                      </span>
                      <span>
                        <b>{g.name}</b> got it!
                      </span>
                      <em>+{g.gain}</em>
                    </div>
                  ) : (
                    <div key={g.id} className="skh-feed-row g-pop">
                      <span className="skh-feed-avatar" style={{ '--c': g.color }}>
                        {g.avatar}
                      </span>
                      <div className="skh-feed-bubble">
                        <b>{g.name}</b> {g.text}
                      </div>
                    </div>
                  )
                )
              )}
            </div>
          </div>

          <div className="skh-scores">
            <div className="skh-feed-head">
              <span className="micro">SCORES</span>
              <span className="micro skh-feed-rule">this game</span>
            </div>
            <div className="skh-score-grid">
              {sortedPlayers.map((p) => (
                <div
                  key={p.id}
                  className={`skh-score-row ${p.id === drawerId ? 'is-drawer' : ''} ${
                    p.guessed && p.id !== drawerId ? 'is-guessed' : ''
                  }`}
                >
                  <span className="skh-score-avatar" style={{ '--c': p.color }}>
                    {p.avatar}
                  </span>
                  <span className="skh-score-name">
                    {p.id === drawerId ? '✏️ ' : ''}
                    {p.name}
                  </span>
                  <b className="skh-score-num" key={`${p.id}-${p.score}`}>
                    {p.score}
                  </b>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

SketchHost.gameId = 'sketch';
