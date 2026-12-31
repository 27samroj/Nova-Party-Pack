import { useEffect, useRef, useState } from 'react';
import './micro.css';

const KIND_ICON = { mash: '⚡', wait: '🚦', pick: '🎨', count: '🔢', trap: '🚫', odd: '👀', arrows: '🧭' };
const CHOICE_KINDS = new Set(['pick', 'odd', 'arrows']);

function glyphFor(kind, option) {
  if (!option) return '';
  if (kind === 'pick') return option.shape;
  if (kind === 'odd') return option.emoji;
  return option.arrow;
}

function optionLabel(kind, option, index) {
  if (kind === 'pick') return `Choice ${index + 1}`;
  if (kind === 'odd') return `Choice ${index + 1}: ${option.emoji}`;
  return `Arrow ${option.arrow}`;
}

function isLockedState(st) {
  if (!st) return true;
  if (st.kind === 'mash' || st.kind === 'count') return false;
  if (CHOICE_KINDS.has(st.kind)) return (st.myChoice ?? null) !== null;
  return (st.myTaps ?? 0) > 0;
}

function resultNote(kind, gain, state) {
  const myTaps = state.myTaps ?? 0;
  if (gain > 0) {
    if (kind === 'mash') return gain >= 100 ? 'Lightning thumbs!' : 'Nice tapping!';
    if (kind === 'wait') return gain >= 100 ? 'Lightning fast!' : 'Quick — but not quick enough for 100.';
    if (kind === 'count') return 'Exact count — perfect!';
    if (kind === 'trap') return 'You kept your cool!';
    return 'Spot on!';
  }
  switch (kind) {
    case 'mash':
      return 'Tap faster next time!';
    case 'wait':
      return myTaps > 0 ? 'Too early — wait for the green light!' : 'Too slow — tap as soon as it turns green!';
    case 'pick':
      return 'Wrong one. Check the colour and the shape!';
    case 'count':
      return `You tapped ${myTaps} time${myTaps === 1 ? '' : 's'}. The job was ${state.targetCount}.`;
    case 'trap':
      return 'You tapped the trap. Classic.';
    case 'odd':
      return 'That was not the odd one out!';
    case 'arrows':
      return 'Wrong arrow! Read the prompt twice.';
    default:
      return 'Next one is yours!';
  }
}

export default function MicroGame({ me, state, send }) {
  const [pressed, setPressed] = useState(false);
  const sendRef = useRef(send);
  sendRef.current = send;
  const stateRef = useRef(state);
  stateRef.current = state;

  const stage = state?.stage;
  const kind = state?.kind;
  const roundIndex = state?.roundIndex ?? 0;

  useEffect(() => {
    setPressed(false);
  }, [roundIndex, stage]);

  // Keyboard play for laptops: Space/Enter = tap, 1-4 = pick a choice.
  useEffect(() => {
    const onKey = (event) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const st = stateRef.current;
      if (!st || st.phase !== 'playing' || st.stage !== 'play') return;
      const k = st.kind;
      const choiceKind = CHOICE_KINDS.has(k);
      if (event.code === 'Space' || event.code === 'Enter') {
        if (choiceKind) return;
        event.preventDefault();
        if (isLockedState(st)) return;
        sendRef.current({ type: 'tap' });
        return;
      }
      if (choiceKind) {
        const n = Number(event.key);
        const count = Array.isArray(st.options) ? st.options.length : 4;
        if (!Number.isInteger(n) || n < 1 || n > count) return;
        event.preventDefault();
        if ((st.myChoice ?? null) !== null) return;
        sendRef.current({ type: 'tap', choice: n - 1 });
      }
    };
    window.addEventListener('keydown', onKey, { passive: false });
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!state) return null;

  const playing = state.phase === 'playing';
  const revealed = stage === 'reveal' || state.phase === 'over';
  const options = Array.isArray(state.options) ? state.options : [];
  const myTaps = state.myTaps ?? 0;
  const myChoice = state.myChoice ?? null;
  const score = state.score ?? 0;
  const lastGain = state.lastGain ?? 0;
  const targetCount = state.targetCount ?? 0;
  const answerIndex = revealed && typeof state.answerIndex === 'number' ? state.answerIndex : null;

  const stageLeft = Math.max(0, state.stageLeft || 0);
  const stageTotal = Math.max(0.1, state.stageTotal || state.duration || 1);
  const pct = Math.max(0, Math.min(100, (stageLeft / stageTotal) * 100));
  const low = stage === 'play' && stageLeft <= Math.min(1.2, stageTotal * 0.3);
  const roundAccent = state.accent || '#9B5DE5';
  const canTapNow = playing && stage === 'play' && !isLockedState(state);

  const doTap = (choice) => {
    if (!canTapNow) return;
    if (CHOICE_KINDS.has(kind) && choice === undefined) return;
    if (choice !== undefined) send({ type: 'tap', choice });
    else send({ type: 'tap' });
  };

  const pressProps = (choice) => ({
    onPointerDown: (event) => {
      event.preventDefault();
      setPressed(true);
      doTap(choice);
    },
    onPointerUp: () => setPressed(false),
    onPointerCancel: () => setPressed(false),
    onPointerLeave: () => setPressed(false),
  });

  const isChoiceKind = CHOICE_KINDS.has(kind);
  const locked = isLockedState(state);

  let stageBody = null;

  if (stage === 'intro') {
    stageBody = (
      <main className="mm-play-stage mm-intro" key={`intro-${roundIndex}`}>
        <span className="mm-intro-icon" aria-hidden="true">
          {KIND_ICON[kind] || '⚡'}
        </span>
        <span className="mm-intro-kicker">GET READY…</span>
        <h1 className="mm-intro-prompt">{state.prompt || 'Here it comes!'}</h1>
        <span className="mm-intro-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </main>
    );
  } else if (revealed) {
    const good = lastGain > 0;
    stageBody = (
      <main className={`mm-play-stage mm-result ${good ? 'is-good' : 'is-bad'}`} key={`reveal-${roundIndex}`} aria-live="polite">
        {good
          ? Array.from({ length: 10 }).map((_, i) => <i key={i} className="mm-confetti" style={{ '--i': i }} aria-hidden="true" />)
          : null}
        <span className="mm-result-burst" aria-hidden="true">
          {good ? '🎉' : '😅'}
        </span>
        <div className={`mm-result-gain ${good ? 'g-pop' : 'is-zero g-shake'}`}>{good ? `+${lastGain}` : '+0'}</div>
        <div className="mm-result-title">
          {good ? (lastGain >= 100 ? 'PERFECT!' : 'NICE ONE!') : 'OOPS!'}
        </div>
        <p className="mm-result-note">{resultNote(kind, lastGain, state)}</p>
        {answerIndex !== null && options[answerIndex] ? (
          <div className="mm-result-answer g-pop">
            <span className="micro">THE ANSWER</span>
            <span
              className="mm-result-answer-card"
              style={kind === 'pick' ? { color: options[answerIndex].color } : undefined}
            >
              {glyphFor(kind, options[answerIndex])}
            </span>
          </div>
        ) : null}
        <span className="mm-result-next">Next mini game in a blink…</span>
      </main>
    );
  } else if (isChoiceKind) {
    stageBody = (
      <main className="mm-play-stage mm-choice-stage" key={`play-${roundIndex}`}>
        <h1 className="mm-play-prompt">{state.prompt}</h1>
        <div className={`mm-choice-grid mm-choice-${kind}`} role="group" aria-label="Answers">
          {options.map((option, i) => {
            const picked = myChoice === i;
            const cls = `mm-choice-btn ${picked ? 'is-picked' : ''} ${myChoice !== null && !picked ? 'is-dim' : ''}`;
            return (
              <button
                key={i}
                type="button"
                className={cls}
                disabled={myChoice !== null}
                aria-label={optionLabel(kind, option, i)}
                aria-pressed={picked}
                {...pressProps(i)}
              >
                <span className="mm-choice-glyph" style={kind === 'pick' ? { color: option.color } : undefined}>
                  {glyphFor(kind, option)}
                </span>
                <span className="mm-choice-key" aria-hidden="true">
                  {i + 1}
                </span>
                {picked ? (
                  <span className="mm-choice-check" aria-hidden="true">
                    ✓
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <p className={myChoice !== null ? 'mm-choice-locked' : 'mm-choice-hint'}>
          {myChoice !== null ? 'Locked in! Waiting for the clock…' : 'Pick one — quick!'}
        </p>
      </main>
    );
  } else {
    // Single-button mini games: mash, count, wait, trap.
    let main = 'TAP!';
    let sub = null;
    if (kind === 'mash') {
      main = 'TAP!';
      sub = (
        <>
          <b key={myTaps} className="g-bump">
            {myTaps}
          </b>{' '}
          tap{myTaps === 1 ? '' : 's'}
        </>
      );
    } else if (kind === 'count') {
      main = `${myTaps}/${targetCount}`;
      sub = myTaps === targetCount ? 'LOCKED IN ✓' : myTaps > targetCount ? 'Too many!' : 'Tap tap tap…';
    } else if (kind === 'wait') {
      if (myTaps > 0) {
        main = 'LOCKED ✓';
        sub = 'You tapped!';
      } else if (state.go) {
        main = 'TAP NOW!';
        sub = 'GO GO GO!';
      } else {
        main = 'WAIT…';
        sub = 'Wait for green!';
      }
    } else if (kind === 'trap') {
      if (myTaps > 0) {
        main = 'OOPS!';
        sub = 'You tapped it…';
      } else {
        main = "DON'T TAP";
        sub = '…seriously, don’t.';
      }
    }

    const btnClass = [
      'mm-bigbtn',
      `mm-bigbtn-${kind}`,
      kind === 'wait' && state.go && myTaps === 0 ? 'is-go' : '',
      locked ? 'is-locked' : '',
      pressed ? 'is-pressed' : '',
    ]
      .filter(Boolean)
      .join(' ');

    stageBody = (
      <main className="mm-play-stage mm-tap-stage" key={`play-${roundIndex}`}>
        <h1 className="mm-play-prompt">{state.prompt}</h1>
        {kind === 'count' ? (
          <div className="mm-count-row" aria-hidden="true">
            {Array.from({ length: Math.max(targetCount, Math.min(myTaps, targetCount + 6)) }).map((_, i) => (
              <i key={i} className={i < myTaps ? 'is-on' : ''} />
            ))}
          </div>
        ) : null}
        <button
          type="button"
          className={btnClass}
          aria-label={`${main}${sub ? ` — ${typeof sub === 'string' ? sub : 'tap counter'}` : ''}`}
          aria-disabled={locked || !playing || undefined}
          {...pressProps()}
        >
          <span className="mm-bigbtn-main">{main}</span>
          {sub ? <span className="mm-bigbtn-sub">{sub}</span> : null}
        </button>
        {kind === 'trap' && myTaps === 0 ? <p className="mm-tap-hint">Keep your thumb off it!</p> : null}
        {kind === 'wait' && myTaps === 0 ? (
          <p className="mm-tap-hint">{state.go ? 'Tap tap tap!' : 'Red means wait…'}</p>
        ) : null}
        {kind === 'mash' ? <p className="mm-tap-hint">Every tap is 4 points. 25 taps = 100!</p> : null}
        {kind === 'count' ? <p className="mm-tap-hint">Too few or too many = zero. Count carefully!</p> : null}
      </main>
    );
  }

  return (
    <div
      className={`g-root mm-play mm-k-${kind || 'none'} mm-s-${stage || 'intro'} ${low ? 'is-low' : ''}`}
      style={{ '--round-accent': roundAccent }}
    >
      <header className="mm-play-top">
        <div className="mm-play-round">
          <span className="mm-play-round-tag">MINI GAME</span>
          <b key={roundIndex} className="g-pop">
            {roundIndex + 1}
            <small>/{state.totalRounds}</small>
          </b>
        </div>
        <div className="mm-play-score" title="Your total points">
          <span className="mm-play-score-dots" aria-hidden="true">
            {Array.from({ length: state.totalRounds }).map((_, i) => (
              <i key={i} className={i < roundIndex ? 'is-done' : i === roundIndex ? 'is-now' : ''} />
            ))}
          </span>
          <b key={score} className="g-bump">
            {score}
          </b>
        </div>
      </header>

      <div className={`mm-play-timer ${low ? 'is-low' : ''}`} aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </div>

      {stageBody}
    </div>
  );
}

MicroGame.gameId = 'micro';
