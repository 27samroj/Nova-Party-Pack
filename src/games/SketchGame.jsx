import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SketchBoard from './SketchBoard.jsx';
import './sketch.css';

// Doodle Dash — phone controller. Artists draw; everyone else types guesses.
const BRUSHES = [
  { value: '#2B1B5A', name: 'Ink' },
  { value: '#6C4CF1', name: 'Grape' },
  { value: '#FF5C9A', name: 'Pink' },
  { value: '#EF3E5B', name: 'Red' },
  { value: '#FF7A3D', name: 'Tangerine' },
  { value: '#F5A623', name: 'Amber' },
  { value: '#7BC62D', name: 'Lime' },
  { value: '#11B5A4', name: 'Teal' },
  { value: '#3FA9FF', name: 'Sky' },
  { value: '#9B5DE5', name: 'Violet' },
  { value: '#FFFDF7', name: 'Eraser', eraser: true },
];
const SIZES = [
  { value: 5, name: 'Thin' },
  { value: 10, name: 'Medium' },
  { value: 20, name: 'Thick' },
];
const NO_PLAYERS = [];

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function SketchGameInner({ room, me, state, send }) {
  const boardRef = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const sendRef = useRef(send);
  sendRef.current = send;
  const drawRef = useRef(null);
  const flushRef = useRef(null);
  const seqRef = useRef(0);

  const [brushColor, setBrushColor] = useState(BRUSHES[0].value);
  const [brushSize, setBrushSize] = useState(SIZES[1].value);
  const brushRef = useRef({ color: brushColor, size: brushSize });
  brushRef.current = { color: brushColor, size: brushSize };

  const [guess, setGuess] = useState('');
  const inputRef = useRef(null);
  const feedRef = useRef(null);

  const {
    phase,
    roundIndex = 0,
    totalRounds = 1,
    drawerId,
    word,
    category,
    mask,
    timeLeft = 0,
    phaseLimit = 1,
    strokes = [],
    guesses = [],
    players = NO_PLAYERS,
    offline = {},
    drawerLeft = false,
    graceLeft = 0,
    lastRound = null,
  } = state;

  const isDrawer = Boolean(me?.id && me.id === drawerId);
  const drawerPlayer =
    players.find((p) => p.id === drawerId) ||
    room?.players?.find((p) => p.id === drawerId) || { name: 'The artist', avatar: '🖍️', color: '#D946C8' };
  const myPlayer = players.find((p) => p.id === me?.id);
  const myGuessed = !isDrawer && Boolean(myPlayer?.guessed);
  const myGain = myPlayer?.roundGain || 0;
  const onlineGuessers = players.filter((p) => p.id !== drawerId && !offline[p.id]);
  const guessedCount = onlineGuessers.filter((p) => p.guessed).length;
  const canGuess = !isDrawer && phase === 'drawing' && !myGuessed && !offline[me?.id];
  const canDraw = isDrawer && phase === 'drawing';

  const displayedWord =
    phase === 'intermission' || phase === 'over' ? lastRound?.word || word || '' : word || '';
  const wordVisible = Boolean(displayedWord);

  const secondsLeft = Math.max(0, Math.ceil(timeLeft));
  const timePct = phaseLimit > 0 ? Math.max(0, Math.min(100, (timeLeft / phaseLimit) * 100)) : 0;
  const low = phase === 'drawing' && timeLeft <= 10;
  const letterCount = useMemo(() => (mask || '').replace(/[^_]/g, '').length, [mask]);
  const roundKey = `${roundIndex}-${drawerId}`;

  const gainsList = useMemo(() => {
    const gains = lastRound?.gains || {};
    return [...players]
      .filter((p) => (gains[p.id] || 0) > 0)
      .sort((a, b) => (gains[b.id] || 0) - (gains[a.id] || 0));
  }, [lastRound, players]);

  const latestCorrect = useMemo(() => {
    for (let i = guesses.length - 1; i >= 0; i -= 1) {
      if (guesses[i].correct) return guesses[i];
    }
    return null;
  }, [guesses]);

  // ----------------------------------------------------------- drawing input
  const flushPending = useCallback((complete) => {
    const d = drawRef.current;
    if (!d) return;
    if (!complete && d.pending.length === 0) return;
    const points = d.pending.splice(0, d.pending.length);
    if (points.length > 0) d.sent = true;
    sendRef.current({
      type: 'draw',
      strokeId: d.strokeId,
      points,
      color: d.color,
      width: d.width,
      complete: Boolean(complete),
    });
  }, []);

  const stopDrawing = useCallback(() => {
    if (flushRef.current) {
      clearInterval(flushRef.current);
      flushRef.current = null;
    }
    drawRef.current = null;
  }, []);

  useEffect(() => {
    if (!canDraw) stopDrawing();
  }, [canDraw, stopDrawing]);

  useEffect(
    () => () => {
      if (flushRef.current) clearInterval(flushRef.current);
      flushRef.current = null;
      drawRef.current = null;
    },
    []
  );

  const onPointerDown = (e) => {
    if (!canDraw || drawRef.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const board = boardRef.current;
    if (!board) return;
    const p = board.pointFromEvent(e);
    if (!p) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* pointer capture is best effort */
    }
    seqRef.current += 1;
    const brush = brushRef.current;
    const d = {
      strokeId: `${String(me?.id || 'anon').slice(0, 8)}-${Date.now().toString(36)}-${seqRef.current}`,
      color: brush.color,
      width: brush.size,
      pending: [[round3(p[0]), round3(p[1])]],
      last: p,
      sent: false,
    };
    drawRef.current = d;
    board.drawDot(d.color, d.width, p);
    flushRef.current = setInterval(() => flushPending(false), 70);
  };

  const onPointerMove = (e) => {
    const d = drawRef.current;
    if (!d) return;
    const board = boardRef.current;
    if (!board) return;
    const p = board.pointFromEvent(e);
    if (!p) return;
    if (Math.hypot(p[0] - d.last[0], p[1] - d.last[1]) < 0.002) return;
    e.preventDefault();
    board.drawLine(d.color, d.width, d.last, p);
    d.last = p;
    const rp = [round3(p[0]), round3(p[1])];
    const lastPending = d.pending[d.pending.length - 1];
    if (!lastPending || lastPending[0] !== rp[0] || lastPending[1] !== rp[1]) d.pending.push(rp);
  };

  const finishStroke = (e) => {
    const d = drawRef.current;
    if (!d) return;
    if (flushRef.current) {
      clearInterval(flushRef.current);
      flushRef.current = null;
    }
    if (d.pending.length === 0 && !d.sent) {
      d.pending.push([round3(d.last[0]), round3(d.last[1])]);
    }
    const points = d.pending.splice(0, d.pending.length);
    drawRef.current = null;
    sendRef.current({
      type: 'draw',
      strokeId: d.strokeId,
      points,
      color: d.color,
      width: d.width,
      complete: true,
    });
    try {
      const canvas = e?.currentTarget;
      if (canvas && e?.pointerId != null && canvas.hasPointerCapture?.(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* ignore */
    }
  };

  const handleClear = () => {
    stopDrawing();
    send({ type: 'clear' });
  };

  const handleSkip = () => {
    stopDrawing();
    send({ type: 'skip' });
  };

  // ---------------------------------------------------------------- guessing
  const submitGuess = (e) => {
    e.preventDefault();
    const text = guess.replace(/\s+/g, ' ').trim();
    if (!text || !canGuess) return;
    send({ type: 'guess', text });
    setGuess('');
    inputRef.current?.focus();
  };

  useEffect(() => {
    const el = feedRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [guesses.length, phase]);

  useEffect(() => {
    if (!canGuess) return;
    const fine =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: fine)').matches;
    if (fine) inputRef.current?.focus();
  }, [canGuess, phase]);

  useEffect(() => {
    setGuess('');
  }, [roundIndex]);

  // ------------------------------------------------------------------- render
  const roundLabel = `ROUND ${Math.min(roundIndex + 1, totalRounds)}/${totalRounds}`;
  const placeholder = isDrawer
    ? 'Artists do not guess'
    : myGuessed
      ? 'You got it!'
      : phase === 'drawing'
        ? 'Type your guess…'
        : 'Guessing opens soon…';
  const toolHint = isDrawer
    ? 'Brushes appear when the round starts.'
    : phase === 'drawing'
      ? wordVisible
        ? 'The word is out! Type it fast to grab points.'
        : 'Watch the drawing and type your guesses below.'
      : phase === 'intermission'
        ? 'Scores are in. Next artist is warming up.'
        : 'Guessing opens when the countdown ends.';

  const wordLabel = isDrawer
    ? 'DRAW THIS'
    : phase === 'intermission'
      ? 'THE WORD WAS'
      : wordVisible
        ? 'THE WORD IS'
        : 'GUESS THE WORD';

  return (
    <div className="g-root sketch-root">
      <div className="sk-scroll">
        <header className="sk-top">
          <span className="sk-round-chip">{roundLabel}</span>
          <div className="sk-who">
            <span className="sk-who-avatar" style={{ '--c': drawerPlayer.color }}>
              {drawerPlayer.avatar}
            </span>
            <b>{isDrawer ? 'You are drawing!' : `${drawerPlayer.name} is drawing`}</b>
          </div>
          <div className={`sk-clock ${low ? 'is-low' : ''}`}>
            <span className="sk-clock-num">{secondsLeft}s</span>
            <div className="g-timer">
              <i style={{ width: `${timePct}%` }} />
            </div>
          </div>
        </header>

        <section className={`sk-wordcard ${isDrawer ? 'is-drawer' : ''}`} key={`word-${roundIndex}`}>
          <span className="micro sk-word-label">{wordLabel}</span>
          {wordVisible ? (
            <div className={`sk-word-big g-pop ${isDrawer ? 'is-artist' : 'is-answer'}`}>{displayedWord}</div>
          ) : (
            <div className="sk-word-mask">{mask || '…'}</div>
          )}
          <div className="sk-word-meta">
            {category ? <span className="g-chip is-accent">{category}</span> : null}
            {!wordVisible ? <span className="g-chip">{letterCount} letters</span> : null}
            {isDrawer && phase !== 'intermission' ? <span className="g-chip sk-chip-turn">Your turn ✏️</span> : null}
          </div>
        </section>

        <div className={`sk-stage ${canDraw ? 'is-draw' : ''}`}>
          <SketchBoard
            ref={boardRef}
            strokes={strokes}
            roundKey={roundKey}
            interactive={canDraw}
            label={isDrawer ? 'Draw your word here' : 'Live drawing'}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishStroke}
          />

          {phase === 'drawing' && !isDrawer ? (
            <div className={`sk-live-badge ${wordVisible ? 'is-good' : 'is-soft'} g-pop`}>
              {drawerLeft
                ? `Artist left — round ends in ${Math.max(0, Math.ceil(graceLeft))}s`
                : wordVisible
                  ? '🎉 Word is out! Type it fast to score'
                  : `✏️ ${drawerPlayer.name} is drawing…`}
            </div>
          ) : null}
          {phase === 'drawing' && isDrawer && latestCorrect ? (
            <div className="sk-live-badge is-good g-pop" key={latestCorrect.id}>
              🎉 {latestCorrect.name} got it! +{latestCorrect.gain}
            </div>
          ) : null}

          {phase === 'intro' ? (
            <div className="sk-cover">
              <div className="sk-cover-card g-pop">
                <span className="sk-cover-avatar g-badge-float" style={{ '--c': drawerPlayer.color }}>
                  {drawerPlayer.avatar}
                </span>
                <span className="micro">ROUND {roundIndex + 1} OF {totalRounds}</span>
                <h2 className="sk-cover-title">{isDrawer ? "You're up, artist!" : `${drawerPlayer.name} is drawing`}</h2>
                <p className="sk-cover-sub">
                  {isDrawer
                    ? 'Your secret word is up top. Grab a brush when the countdown ends.'
                    : 'Get your typing thumbs ready.'}
                </p>
                <span className="sk-cover-count" key={secondsLeft}>
                  {Math.max(1, secondsLeft)}
                </span>
                <span className="micro">Starts in…</span>
              </div>
            </div>
          ) : null}

          {phase === 'intermission' ? (
            <div className="sk-cover">
              <div className="sk-cover-card g-pop">
                <span className="micro">ROUND {roundIndex + 1} COMPLETE</span>
                <span className="sk-reveal-label micro">THE WORD WAS</span>
                <h2 className="sk-reveal-word">{lastRound?.word || displayedWord}</h2>
                <div className="sk-gains">
                  {gainsList.length ? (
                    gainsList.map((p, i) => (
                      <span key={p.id} className="sk-gain g-pop" style={{ animationDelay: `${i * 70}ms` }}>
                        <span>{p.avatar}</span>
                        {p.name}
                        <b>+{lastRound.gains[p.id]}</b>
                      </span>
                    ))
                  ) : (
                    <span className="sk-gain is-empty">Nobody scored this round!</span>
                  )}
                </div>
                <p className="sk-cover-sub">
                  {roundIndex + 1 >= totalRounds
                    ? 'Final round done — counting up the scores…'
                    : `Next round in ${secondsLeft}s…`}
                </p>
              </div>
            </div>
          ) : null}
        </div>

        {canDraw ? (
          <div className="sk-tools" role="toolbar" aria-label="Drawing tools">
            <div className="sk-swatches">
              {BRUSHES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  className={`sk-swatch ${c.eraser ? 'is-eraser' : ''} ${brushColor === c.value ? 'is-on' : ''}`}
                  style={{ '--c': c.value }}
                  title={c.name}
                  aria-label={c.name}
                  aria-pressed={brushColor === c.value}
                  onClick={() => setBrushColor(c.value)}
                >
                  {c.eraser ? '⌫' : null}
                </button>
              ))}
            </div>
            <div className="sk-tool-row">
              <div className="sk-sizes" role="group" aria-label="Brush size">
                {SIZES.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    className={`sk-size ${brushSize === s.value ? 'is-on' : ''}`}
                    title={`${s.name} brush`}
                    aria-label={`${s.name} brush`}
                    aria-pressed={brushSize === s.value}
                    onClick={() => setBrushSize(s.value)}
                  >
                    <i style={{ width: 4 + s.value * 0.6, height: 4 + s.value * 0.6 }} />
                  </button>
                ))}
              </div>
              <span className="sk-tool-spacer" />
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleClear}>
                Clear
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={handleSkip}>
                Skip
              </button>
            </div>
          </div>
        ) : (
          <>
            {myGuessed ? (
              <div className="sk-locked g-pop">
                <span className="sk-locked-emoji" aria-hidden="true">
                  🎉
                </span>
                <div>
                  <b>You got it!</b>
                  <span>{myGain > 0 ? `+${myGain} points this round` : 'Nice guess!'} Watch the crew catch up.</span>
                </div>
                <span className="sk-locked-stars">★</span>
              </div>
            ) : (
              <form className="sk-guess" onSubmit={submitGuess}>
                <input
                  ref={inputRef}
                  className="g-input"
                  value={guess}
                  onChange={(e) => setGuess(e.target.value)}
                  placeholder={placeholder}
                  maxLength={40}
                  disabled={!canGuess}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  enterKeyHint="send"
                  aria-label="Your guess"
                />
                <button type="submit" className="btn btn-primary btn-lg sk-send" disabled={!canGuess || !guess.trim()}>
                  Send
                </button>
              </form>
            )}

            <div className="sk-hint" aria-hidden={canGuess}>
              <span>{canGuess ? '💡 ' : '🖌️ '}</span>
              <span>{toolHint}</span>
            </div>

            <section className="sk-feed-panel">
              <div className="sk-feed-head">
                <span className="micro">GUESSES</span>
                <span className="sk-feed-count">
                  {guessedCount}/{onlineGuessers.length || 0} found
                </span>
              </div>
              <div className="sk-feed" ref={feedRef}>
                <div className="sk-feed-sys">
                  Round {roundIndex + 1}: {drawerPlayer.name} is drawing{category ? ` (${category})` : ''}.
                </div>
                {guesses.map((g) =>
                  g.correct ? (
                    <div key={g.id} className="sk-feed-hit g-pop">
                      <span aria-hidden="true">✓</span>
                      <span>
                        <b>{g.name}</b> got it!
                      </span>
                      <em>+{g.gain}</em>
                    </div>
                  ) : (
                    <div key={g.id} className="sk-feed-row g-pop">
                      <span className="sk-feed-avatar" style={{ '--c': g.color }}>
                        {g.avatar}
                      </span>
                      <div className="sk-feed-bubble">
                        <b>{g.name}</b> {g.text}
                      </div>
                    </div>
                  )
                )}
                {guesses.length === 0 ? (
                  <div className="sk-feed-empty">
                    {isDrawer ? 'Guesses pop up here as your crew types them.' : 'No guesses yet. Go first!'}
                  </div>
                ) : null}
              </div>
            </section>
          </>
        )}

        <section className="sk-crew">
          {players.map((p) => (
            <span
              key={p.id}
              className={`sk-crew-chip ${p.id === me?.id ? 'is-me' : ''} ${p.id === drawerId ? 'is-drawer' : ''} ${
                p.guessed && p.id !== drawerId ? 'is-guessed' : ''
              } ${offline[p.id] ? 'is-off' : ''}`}
            >
              <span className="sk-crew-avatar" style={{ '--c': p.color }}>
                {p.avatar}
              </span>
              <span className="sk-crew-name">
                {p.id === drawerId ? '✏️ ' : ''}
                {p.name}
                {p.id === me?.id ? ' (you)' : ''}
              </span>
              <span className="sk-crew-score">
                {p.guessed && p.id !== drawerId ? '✓ ' : ''}
                {p.score}
              </span>
            </span>
          ))}
        </section>
      </div>
    </div>
  );
}

export default function SketchGame(props) {
  if (!props.state) return null;
  return <SketchGameInner {...props} state={props.state} />;
}
SketchGame.gameId = 'sketch';
