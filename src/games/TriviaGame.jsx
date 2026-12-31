import { useEffect, useRef } from 'react';
import './trivia.css';

const GLYPHS = ['◆', '●', '▲', '■'];
const LETTERS = ['A', 'B', 'C', 'D'];
const KEY_MAP = { 1: 0, 2: 1, 3: 2, 4: 3, a: 0, b: 1, c: 2, d: 3 };
const NO_PLAYERS = [];

function fmt(n) {
  return Number(n || 0).toLocaleString('en-US');
}

export default function TriviaGame({ room, me, state, send }) {
  const you = state?.you || { choice: null, answered: false, lastGain: 0, correct: null };
  const myId = me?.id ?? null;
  const isQuestion = state?.phase === 'question';
  const locked = !isQuestion || Boolean(you.answered);
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const sendRef = useRef(send);
  sendRef.current = send;

  // Keyboard shortcuts: 1–4 or A–D to lock an answer.
  useEffect(() => {
    const onKey = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || event.target?.isContentEditable) return;
      const choice = KEY_MAP[String(event.key).toLowerCase()];
      if (choice === undefined || lockedRef.current) return;
      event.preventDefault();
      sendRef.current({ type: 'answer', choice });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!state || !Array.isArray(state.questions) || state.questions.length === 0) return null;

  const {
    phase,
    questionIndex = 0,
    totalQuestions = 6,
    timeLeft = 0,
    questions,
    players = NO_PLAYERS,
  } = state;
  const question = questions[questionIndex] || { q: '', choices: [], category: '' };
  const choices = question.choices || [];
  const revealed = phase === 'reveal' || phase === 'over';
  const correctIndex = revealed && Array.isArray(state.key) ? state.key[questionIndex] : -1;
  const myChoice = you.choice ?? null;
  const secondsLeft = Math.max(0, timeLeft);
  const phaseDuration = isQuestion ? state.secondsPerQuestion || 15 : state.revealSeconds || 5;
  const barPct = Math.max(0, Math.min(100, (secondsLeft / Math.max(0.1, phaseDuration)) * 100));
  const lowTime = isQuestion && secondsLeft <= 5;

  const onlineIds = new Set((room?.players || []).filter((p) => p.connected).map((p) => p.id));
  const onlineKnown = onlineIds.size > 0 || (room?.players || []).length > 0;
  const isOffline = (id) => onlineKnown && !onlineIds.has(id);
  const totalOnline = Math.max(1, players.filter((p) => !isOffline(p.id)).length);
  const answered = players.filter((p) => p.answered).length;

  const board = players
    .map((p, i) => ({ ...p, _i: i }))
    .sort((a, b) => (b.score || 0) - (a.score || 0) || a._i - b._i);
  const myScore = board.find((p) => p.id === myId)?.score || 0;

  const handleAnswer = (choiceIndex) => {
    if (!isQuestion || you.answered) return;
    sendRef.current({ type: 'answer', choice: choiceIndex });
  };

  // ---- status strip -------------------------------------------------------
  let status = null;
  if (isQuestion && you.answered) {
    status = (
      <div className="tq-status is-locked g-pop">
        <span className="tq-status-ico" aria-hidden="true">
          🔒
        </span>
        <div className="tq-status-text">
          <b>Locked in!</b>
          <span>
            Waiting for everyone else
            <span className="tq-dots-anim" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </span>
        </div>
        <span className="tq-pill">
          {answered}/{totalOnline} in
        </span>
      </div>
    );
  } else if (isQuestion) {
    status = (
      <div className="tq-status">
        <span className="tq-status-ico" aria-hidden="true">
          👆
        </span>
        <div className="tq-status-text">
          <b>Pick an answer!</b>
          <span>Faster right answers score more. Keys 1–4 work too.</span>
        </div>
        <span className="tq-pill">
          {answered}/{totalOnline} in
        </span>
      </div>
    );
  } else {
    const verdict = myChoice === null ? 'none' : you.correct ? 'correct' : 'wrong';
    const nextLabel = questionIndex + 1 >= totalQuestions ? 'Final scores in' : 'Next question in';
    status = (
      <div className={`tq-status is-${verdict} g-pop`} key={`status-${questionIndex}-${phase}`}>
        <span className="tq-status-ico" aria-hidden="true">
          {verdict === 'correct' ? '🎉' : verdict === 'wrong' ? '😅' : '⏰'}
        </span>
        <div className="tq-status-text">
          {verdict === 'correct' ? (
            <>
              <b>Correct!</b>
              <span className="tq-gain">+{fmt(you.lastGain)}</span>
            </>
          ) : null}
          {verdict === 'wrong' ? (
            <>
              <b>Not quite!</b>
              <span className="tq-answer-was">
                The answer was <b>“{choices[correctIndex]}”</b>.
              </span>
            </>
          ) : null}
          {verdict === 'none' ? (
            <>
              <b>Time ran out!</b>
              <span className="tq-answer-was">
                The answer was <b>“{choices[correctIndex]}”</b>.
              </span>
            </>
          ) : null}
        </div>
        <span className="tq-next">
          {nextLabel} <b>{Math.max(0, Math.ceil(secondsLeft))}s</b>
        </span>
      </div>
    );
  }

  return (
    <div className="g-root tq-root tq-player">
      <div className="g-scroll tq-scroll">
        <div className="tq-wrap">
          <div className="tq-top">
            <div className="tq-progress">
              <span className="tq-qcount">
                Question {questionIndex + 1} of {totalQuestions}
              </span>
              <div className="tq-dots" aria-hidden="true">
                {questions.map((_, i) => {
                  let cls = 'tq-dot';
                  if (i < questionIndex || (i === questionIndex && revealed)) cls += ' is-done';
                  if (i === questionIndex && isQuestion) cls += ' is-now';
                  return <i key={i} className={cls} />;
                })}
              </div>
            </div>
            <span className="tq-cat">{question.category || 'Quiz'}</span>
            <div className={`tq-timer ${lowTime ? 'is-low' : ''}`}>
              <span className="tq-timer-num" aria-label={`${secondsLeft.toFixed(1)} seconds left`}>
                {Math.ceil(secondsLeft)}
                <small>s</small>
              </span>
              <div className={`g-timer ${lowTime ? 'is-low' : ''}`} role="presentation">
                <i style={{ width: `${barPct}%` }} />
              </div>
            </div>
          </div>

          <section className={`tq-question ${revealed ? 'is-reveal' : ''}`} key={`q-${questionIndex}`}>
            <span className="tq-q-label">{revealed ? '✨ The answer is…' : '🤔 Lock in your answer!'}</span>
            <h2>{question.q}</h2>
          </section>

          <div className="tq-answers" role="group" aria-label="Answer choices">
            {choices.map((text, i) => {
              const mine = myChoice === i;
              const correct = revealed && i === correctIndex;
              const wrong = revealed && mine && !correct;
              let cls = `tq-opt tq-opt-${i}`;
              if (isQuestion) {
                if (mine) cls += ' is-locked';
                else if (you.answered) cls += ' is-dim';
              } else if (correct) {
                cls += ' is-correct';
              } else if (wrong) {
                cls += ' is-wrong';
              } else {
                cls += ' is-dim';
              }
              return (
                <button
                  key={`${questionIndex}-${i}`}
                  type="button"
                  className={cls}
                  style={{ '--i': i }}
                  onClick={() => handleAnswer(i)}
                  disabled={!isQuestion || Boolean(you.answered)}
                  aria-pressed={isQuestion ? mine : undefined}
                  aria-label={`${LETTERS[i]}: ${text}${correct ? ', correct answer' : ''}${
                    wrong ? ', your answer, wrong' : ''
                  }`}
                >
                  <span className="tq-opt-shape" aria-hidden="true">
                    {GLYPHS[i]}
                  </span>
                  <span className="tq-opt-letter" aria-hidden="true">
                    {LETTERS[i]}
                  </span>
                  <span className="tq-opt-text">{text}</span>
                  {correct || (isQuestion && mine) ? (
                    <span className="tq-opt-mark" aria-hidden="true">
                      ✓
                    </span>
                  ) : null}
                  {wrong ? (
                    <span className="tq-opt-mark" aria-hidden="true">
                      ✕
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {status}

          <section className="tq-board-card" aria-label="Scores">
            <div className="tq-board-head">
              <span className="tq-board-title">Scores</span>
              <span className="tq-board-you">★ {fmt(myScore)}</span>
            </div>
            <ol className="tq-board">
              {board.map((p, idx) => {
                const isMe = p.id === myId;
                let flag = '';
                let flagCls = 'tq-row-flag';
                if (isQuestion) {
                  if (p.answered) {
                    flag = 'locked in';
                    flagCls += ' is-right';
                  } else if (isOffline(p.id)) {
                    flag = 'away';
                  } else {
                    flag = 'thinking…';
                  }
                } else if (p.correct) {
                  flag = 'right';
                  flagCls += ' is-right';
                } else if (p.choice === null || p.choice === undefined) {
                  flag = 'no answer';
                } else {
                  flag = 'wrong';
                  flagCls += ' is-wrong';
                }
                return (
                  <li
                    key={p.id}
                    className={`tq-row ${isMe ? 'is-me' : ''} ${isOffline(p.id) ? 'is-offline' : ''}`}
                    style={{ '--c': p.color, '--i': idx }}
                  >
                    <span className="tq-rank">{idx + 1}</span>
                    <span className="tq-row-ava" style={{ '--c': p.color }} aria-hidden="true">
                      {p.avatar}
                    </span>
                    <span className="tq-row-name">
                      <b>
                        {p.name}
                        {isMe ? <em className="you-tag">YOU</em> : null}
                      </b>
                      <span className={flagCls}>{flag}</span>
                    </span>
                    <span className="tq-row-score">
                      <b key={`score-${questionIndex}-${p.score}`}>{fmt(p.score)}</b>
                      {revealed && p.lastGain > 0 ? (
                        <span className="tq-row-gain" key={`gain-${questionIndex}`}>
                          +{fmt(p.lastGain)}
                        </span>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>

          <div className="sr-only" aria-live="polite">
            {revealed
              ? `Correct answer: ${choices[correctIndex] ?? ''}.`
              : `Question ${questionIndex + 1} of ${totalQuestions}.`}
          </div>
        </div>
      </div>
    </div>
  );
}

TriviaGame.gameId = 'trivia';
