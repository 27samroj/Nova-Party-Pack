import './trivia.css';

const GLYPHS = ['◆', '●', '▲', '■'];
const LETTERS = ['A', 'B', 'C', 'D'];
const NO_PLAYERS = [];

function fmt(n) {
  return Number(n || 0).toLocaleString('en-US');
}

export default function TriviaHost({ state }) {
  if (!state || !Array.isArray(state.questions) || state.questions.length === 0) return null;

  const {
    phase,
    questionIndex = 0,
    totalQuestions = 6,
    timeLeft = 0,
    questions,
    players = NO_PLAYERS,
    offline = {},
  } = state;
  const question = questions[questionIndex] || { q: '', choices: [], category: '' };
  const choices = question.choices || [];
  const isQuestion = phase === 'question';
  const revealed = phase === 'reveal' || phase === 'over';
  const correctIndex = revealed && Array.isArray(state.key) ? state.key[questionIndex] : -1;
  const secondsLeft = Math.max(0, timeLeft);
  const phaseDuration = isQuestion ? state.secondsPerQuestion || 15 : state.revealSeconds || 5;
  const barPct = Math.max(0, Math.min(100, (secondsLeft / Math.max(0.1, phaseDuration)) * 100));
  const lowTime = isQuestion && secondsLeft <= 5;

  const onlineCount = Math.max(1, players.filter((p) => !offline[p.id]).length);
  const answeredCount = players.filter((p) => p.answered).length;
  const rightCount = players.filter((p) => p.correct).length;
  const votes = (i) => players.filter((p) => p.choice === i).length;

  const board = players
    .map((p, i) => ({ ...p, _i: i }))
    .sort((a, b) => (b.score || 0) - (a.score || 0) || a._i - b._i);
  const topScore = board[0]?.score || 0;
  const nextLabel = questionIndex + 1 >= totalQuestions ? 'Final scores in' : 'Next question in';

  return (
    <div className="g-root tq-root th-root">
      <div className="g-scroll th-scroll">
        <div className="th-wrap">
          <header className="th-top">
            <div className="th-brand">
              <span className="th-brand-icon" aria-hidden="true">
                🧠
              </span>
              <div className="th-brand-text">
                <span className="micro">Brain Blast · Quiz Show</span>
                <div className="th-progress">
                  <div className="th-dots" aria-hidden="true">
                    {questions.map((_, i) => {
                      let cls = 'th-dot';
                      if (i < questionIndex || (i === questionIndex && revealed)) cls += ' is-done';
                      if (i === questionIndex && isQuestion) cls += ' is-now';
                      return <i key={i} className={cls} />;
                    })}
                  </div>
                  <span className="th-qcount">
                    Question {questionIndex + 1} / {totalQuestions}
                  </span>
                </div>
              </div>
              <span className="g-chip is-accent th-cat">Category · {question.category || 'Quiz'}</span>
            </div>

            <div className={`th-timer ${lowTime ? 'is-low' : ''}`}>
              <div className="th-timer-num" aria-label={`${Math.ceil(secondsLeft)} seconds left`}>
                {Math.ceil(secondsLeft)}
                <small>s</small>
              </div>
              <div className="th-timer-col">
                <div className={`g-timer ${lowTime ? 'is-low' : ''}`} role="presentation">
                  <i style={{ width: `${barPct}%` }} />
                </div>
                <span className="th-timer-note">
                  {isQuestion
                    ? lowTime
                      ? 'Hurry up!'
                      : 'Pick your answer on your phone'
                    : `${nextLabel} ${Math.max(0, Math.ceil(secondsLeft))}s`}
                </span>
              </div>
            </div>
          </header>

          <div className="th-grid">
            <main className="th-main">
              <section className={`th-question ${revealed ? 'is-reveal' : ''}`} key={`q-${questionIndex}`}>
                <span className="th-q-mark" aria-hidden="true">
                  ?
                </span>
                <span className="th-q-label">{revealed ? '✨ The answer is…' : '🤔 Lock in your answer!'}</span>
                <h2>{question.q}</h2>
              </section>

              <div className="th-answers" role="group" aria-label="Answer choices">
                {choices.map((text, i) => {
                  const correct = revealed && i === correctIndex;
                  const picked = revealed && !correct && votes(i) > 0;
                  let cls = `th-opt th-opt-${i}`;
                  if (revealed) cls += correct ? ' is-correct' : picked ? ' is-wrong' : ' is-dim';
                  return (
                    <div key={`${questionIndex}-${i}`} className={cls} style={{ '--i': i }}>
                      <span className="th-opt-shape" aria-hidden="true">
                        {GLYPHS[i]}
                      </span>
                      <span className="th-opt-letter" aria-hidden="true">
                        {LETTERS[i]}
                      </span>
                      <span className="th-opt-text">{text}</span>
                      {revealed ? (
                        <span className="th-opt-side">
                          {votes(i) > 0 ? (
                            <span className="th-opt-votes">
                              {votes(i)} {votes(i) === 1 ? 'pick' : 'picks'}
                            </span>
                          ) : null}
                          {correct ? (
                            <span className="th-opt-mark is-ok" aria-hidden="true">
                              ✓
                            </span>
                          ) : null}
                          {!correct && picked ? (
                            <span className="th-opt-mark is-bad" aria-hidden="true">
                              ✕
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div className="th-locked">
                <div className="th-locked-head">
                  <span className="micro">{isQuestion ? 'Who is locked in?' : 'How everyone did'}</span>
                  {isQuestion ? (
                    <span className="th-locked-count">
                      <b>{answeredCount}</b> / {onlineCount} answered
                    </span>
                  ) : (
                    <span className="th-locked-count">
                      <b>{rightCount}</b> of {players.length} got it right
                    </span>
                  )}
                </div>
                <ul className="th-locked-list">
                  {players.map((p) => {
                    const off = Boolean(offline[p.id]);
                    let stateCls = '';
                    let badge = '';
                    if (isQuestion) {
                      if (p.answered) {
                        stateCls = 'is-in';
                        badge = '✓';
                      } else if (off) {
                        stateCls = 'is-off';
                        badge = '–';
                      } else {
                        stateCls = 'is-wait';
                        badge = '…';
                      }
                    } else if (p.correct) {
                      stateCls = 'is-right';
                      badge = `+${fmt(p.lastGain)}`;
                    } else if (p.choice === null || p.choice === undefined) {
                      stateCls = 'is-off';
                      badge = 'no answer';
                    } else {
                      stateCls = 'is-wrong';
                      badge = '✕';
                    }
                    return (
                      <li
                        key={`${p.id}-${stateCls}`}
                        className={`th-locked-chip ${stateCls}`}
                        style={{ '--c': p.color }}
                      >
                        <span className="th-locked-ava" aria-hidden="true">
                          {p.avatar}
                        </span>
                        <span className="th-locked-name">{p.name}</span>
                        <b className="th-locked-badge">{badge}</b>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </main>

            <aside className="th-side" aria-label="Scoreboard">
              <div className="th-side-head">
                <div>
                  <span className="micro">Scoreboard</span>
                  <h3>Top brains</h3>
                </div>
                <span className={`th-onair ${isQuestion ? 'is-live' : ''}`}>
                  <i />
                  {isQuestion ? 'Live' : 'Reveal'}
                </span>
              </div>
              <ol className="th-board">
                {board.map((p, idx) => (
                  <li
                    key={p.id}
                    className={`th-row ${idx === 0 && topScore > 0 ? 'is-top' : ''}`}
                    style={{ '--c': p.color, '--i': idx }}
                  >
                    <span className="th-rank">{idx === 0 && topScore > 0 ? '👑' : idx + 1}</span>
                    <span className="th-row-ava" style={{ '--c': p.color }} aria-hidden="true">
                      {p.avatar}
                    </span>
                    <span className="th-row-name">
                      <b>{p.name}</b>
                      {revealed && p.lastGain > 0 ? (
                        <em className="th-row-gain" key={`gain-${questionIndex}`}>
                          +{fmt(p.lastGain)}
                        </em>
                      ) : null}
                    </span>
                    <b className="th-row-score" key={`score-${questionIndex}-${p.score}`}>
                      {fmt(p.score)}
                    </b>
                  </li>
                ))}
              </ol>
              <div className="th-side-foot">
                {revealed ? (
                  <>
                    <span aria-hidden="true">✓</span> Correct answer: <b>{choices[correctIndex]}</b>
                  </>
                ) : (
                  <>
                    <span aria-hidden="true">⚡</span> Fast right answers score up to 1,000 points.
                  </>
                )}
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}

TriviaHost.gameId = 'trivia';
