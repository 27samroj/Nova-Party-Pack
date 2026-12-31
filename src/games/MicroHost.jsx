import './micro.css';

const KIND_ICON = { mash: '⚡', wait: '🚦', pick: '🎨', count: '🔢', trap: '🚫', odd: '👀', arrows: '🧭' };
const KIND_LABEL = {
  mash: 'TAP TAP TAP',
  wait: 'GREEN LIGHT',
  pick: 'PICK IT',
  count: 'COUNT IT',
  trap: 'TRAP!',
  odd: 'ODD ONE OUT',
  arrows: 'ARROWS',
};
const CHOICE_KINDS = new Set(['pick', 'odd', 'arrows']);

function glyphFor(kind, option) {
  if (!option) return '';
  if (kind === 'pick') return option.shape;
  if (kind === 'odd') return option.emoji;
  return option.arrow;
}

function revealTitle(kind) {
  switch (kind) {
    case 'mash':
      return 'TAP TAP TAP!';
    case 'wait':
      return 'GREEN MEANS GO!';
    case 'count':
      return 'COUNT IT OUT!';
    case 'trap':
      return "DON'T TAP!";
    default:
      return "TIME'S UP!";
  }
}

function gainNote(kind, gain) {
  if (gain >= 100) {
    if (kind === 'trap') return 'Kept cool!';
    if (kind === 'wait') return 'Lightning fast!';
    return 'Perfect!';
  }
  if (gain > 0) return 'Good reaction!';
  if (kind === 'trap') return 'Tapped it!';
  if (kind === 'wait') return 'Missed the green!';
  return 'No points';
}

export default function MicroHost({ state }) {
  if (!state) return null;

  const players = state.players || [];
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const leaderScore = sorted[0]?.score ?? 0;

  const stage = state.stage;
  const kind = state.kind;
  const roundIndex = state.roundIndex ?? 0;
  const totalRounds = state.totalRounds ?? 8;
  const options = Array.isArray(state.options) ? state.options : [];
  const revealed = stage === 'reveal' || state.phase === 'over';
  const answerIndex = revealed && typeof state.answerIndex === 'number' ? state.answerIndex : null;
  const gains = state.gains || {};
  const targetCount = state.targetCount ?? 0;

  const stageLeft = Math.max(0, state.stageLeft || 0);
  const stageTotal = Math.max(0.1, state.stageTotal || state.duration || 1);
  const pct = Math.max(0, Math.min(100, (stageLeft / stageTotal) * 100));
  const low = stage === 'play' && stageLeft <= Math.min(1.2, stageTotal * 0.3);
  const roundAccent = state.accent || '#9B5DE5';
  const isFinal = roundIndex === totalRounds - 1;
  const isChoiceKind = CHOICE_KINDS.has(kind);

  let show = null;

  if (stage === 'intro') {
    show = (
      <section className="mm-host-show mm-host-intro" key={`intro-${roundIndex}`} aria-live="polite">
        <span className="mm-host-intro-icon g-bounce-in" aria-hidden="true">
          {KIND_ICON[kind] || '⚡'}
        </span>
        <span className="mm-host-kicker">GET READY…</span>
        <h1 className="mm-host-prompt">{state.prompt || 'Here it comes!'}</h1>
        <span className="mm-host-ready-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </section>
    );
  } else if (revealed) {
    show = (
      <section className="mm-host-show mm-host-reveal" key={`reveal-${roundIndex}`} aria-live="polite">
        {answerIndex !== null && options[answerIndex] ? (
          <>
            <span className="mm-host-kicker">THE ANSWER WAS</span>
            <div className="mm-host-answer">
              {options.map((option, i) => {
                const correct = i === answerIndex;
                return (
                  <div
                    key={i}
                    className={`mm-host-opt ${correct ? 'is-correct' : 'is-dim'}`}
                    style={{ '--i': i, color: kind === 'pick' ? option.color : undefined }}
                  >
                    <span className="mm-host-opt-glyph">{glyphFor(kind, option)}</span>
                    {correct ? (
                      <span className="mm-host-opt-check" aria-hidden="true">
                        ✓
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <h2 className="mm-host-reveal-title">TIME&apos;S UP!</h2>
          </>
        ) : (
          <>
            <span className="mm-host-kicker">TIME&apos;S UP!</span>
            <h1 className="mm-host-reveal-title">{revealTitle(kind)}</h1>
          </>
        )}

        <ul className="mm-host-gains">
          {players.map((p, i) => {
            const gain = gains[p.id] ?? p.lastGain ?? 0;
            return (
              <li
                key={p.id}
                className={`mm-gain-chip ${gain > 0 ? 'is-good' : 'is-zero'} g-pop`}
                style={{ '--c': p.color, '--i': i }}
              >
                <span className="mm-gain-avatar" aria-hidden="true">
                  {p.avatar}
                </span>
                <span className="mm-gain-info">
                  <b>{p.name}</b>
                  <i>{gainNote(kind, gain)}</i>
                </span>
                <strong>{gain > 0 ? `+${gain}` : '+0'}</strong>
              </li>
            );
          })}
        </ul>
      </section>
    );
  } else if (kind === 'wait') {
    show = (
      <section className={`mm-host-show mm-host-show-wait ${state.go ? 'is-go' : ''}`} key={`play-${roundIndex}`}>
        <span className="mm-host-kicker">{state.go ? 'GO GO GO!' : 'HANDS OFF!'}</span>
        <div className={`mm-traffic ${state.go ? 'is-go' : ''}`} aria-hidden="true">
          <span>{state.go ? 'GO!' : 'WAIT'}</span>
        </div>
        <h1 className="mm-host-prompt">{state.go ? 'TAP NOW!' : state.prompt}</h1>
        <p className="mm-host-sub">{state.go ? 'Phones are green — tap!' : 'Wait for the green light…'}</p>
      </section>
    );
  } else if (kind === 'trap') {
    show = (
      <section className="mm-host-show mm-host-show-trap" key={`play-${roundIndex}`}>
        <span className="mm-host-kicker">CAREFUL NOW…</span>
        <div className="mm-trap-disc g-wiggle" aria-hidden="true">
          DON&apos;T
          <br />
          TAP!
        </div>
        <h1 className="mm-host-prompt">{state.prompt}</h1>
        <p className="mm-host-sub">Tempting, right? Keep your thumbs off the button.</p>
      </section>
    );
  } else if (kind === 'mash') {
    show = (
      <section className="mm-host-show mm-host-show-mash" key={`play-${roundIndex}`}>
        <span className="mm-host-kicker">TINY GAME · BIG THUMBS</span>
        <div className="mm-mash-burst" aria-hidden="true">
          <span>👆</span>
          <span>⚡</span>
          <span>👆</span>
        </div>
        <h1 className="mm-host-prompt">{state.prompt}</h1>
        <p className="mm-host-sub">Tap your phone as fast as you can! Every tap is 4 points, up to 100.</p>
      </section>
    );
  } else if (kind === 'count') {
    const dots = Math.min(Math.max(targetCount, 1), 8);
    show = (
      <section className="mm-host-show mm-host-show-count" key={`play-${roundIndex}`}>
        <span className="mm-host-kicker">COUNT IT OUT</span>
        <h1 className="mm-host-prompt">{state.prompt}</h1>
        <div className="mm-count-dots" aria-hidden="true">
          {Array.from({ length: dots }).map((_, i) => (
            <i key={i} style={{ '--i': i }}>
              {i + 1}
            </i>
          ))}
        </div>
        <p className="mm-host-sub">Too few or too many and you get zip!</p>
      </section>
    );
  } else if (isChoiceKind) {
    show = (
      <section className="mm-host-show mm-host-show-choice" key={`play-${roundIndex}`}>
        <span className="mm-host-kicker">{KIND_LABEL[kind] || 'PICK IT'}</span>
        <h1 className="mm-host-prompt">{state.prompt}</h1>
        <div className={`mm-host-options mm-host-options-${kind}`}>
          {options.map((option, i) => (
            <div key={i} className="mm-host-opt" style={{ '--i': i, color: kind === 'pick' ? option.color : undefined }}>
              <span className="mm-host-opt-glyph">{glyphFor(kind, option)}</span>
            </div>
          ))}
        </div>
        <p className="mm-host-sub">Find it on your phone and tap it quick!</p>
      </section>
    );
  }

  return (
    <div
      className={`g-root mm-host mm-k-${kind || 'none'} mm-s-${stage || 'intro'} ${low ? 'is-low' : ''}`}
      style={{ '--round-accent': roundAccent }}
    >
      <header className="mm-host-top">
        <div className="mm-host-brand">
          <span aria-hidden="true">⚡</span> Micro Madness
        </div>
        <div className="mm-host-round">
          <span className="mm-host-round-label">MINI GAME</span>
          <span className="mm-host-round-num">
            <b key={roundIndex} className="g-pop">
              {roundIndex + 1}
            </b>
            <small>/{totalRounds}</small>
          </span>
          {isFinal ? <span className="mm-host-final">FINAL!</span> : null}
          <span className="mm-host-dots" aria-hidden="true">
            {Array.from({ length: totalRounds }).map((_, i) => (
              <i key={i} className={i < roundIndex ? 'is-done' : i === roundIndex ? 'is-now' : ''} />
            ))}
          </span>
        </div>
        <div className="mm-host-clock" aria-hidden="true">
          <b>{low ? stageLeft.toFixed(1) : Math.ceil(stageLeft)}</b>
          <span>s</span>
        </div>
      </header>

      <div className={`mm-host-timer ${low ? 'is-low' : ''}`} aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </div>

      <div className="mm-host-body">
        {show}

        <aside className="mm-host-side" aria-label="Scoreboard">
          <div className="mm-host-side-head">
            <h2>Scoreboard</h2>
            <span className="count-pill">{players.length} players</span>
          </div>
          <ol className="mm-host-board">
            {sorted.map((p, i) => {
              const gained = revealed ? (gains[p.id] ?? p.lastGain ?? 0) : 0;
              const lead = leaderScore > 0 && p.score === leaderScore;
              return (
                <li key={p.id} className={`mm-host-row ${lead ? 'is-lead' : ''}`} style={{ '--c': p.color, '--i': i }}>
                  <span className="mm-host-rank">{lead ? '👑' : i + 1}</span>
                  <span className="mm-host-avatar" aria-hidden="true">
                    {p.avatar}
                  </span>
                  <span className="mm-host-name">{p.name}</span>
                  {revealed ? (
                    <span
                      key={`gain-${roundIndex}`}
                      className={`mm-host-gain ${gained > 0 ? 'is-good' : 'is-zero'}`}
                    >
                      {gained > 0 ? `+${gained}` : '+0'}
                    </span>
                  ) : null}
                  <b key={`score-${roundIndex}-${stage}`} className="mm-host-score g-bump">
                    {p.score}
                  </b>
                </li>
              );
            })}
          </ol>
          <p className="mm-host-hint">
            <span aria-hidden="true">📱</span> Everyone plays on their phone. Tap, wait and pick fast!
          </p>
        </aside>
      </div>
    </div>
  );
}

MicroHost.gameId = 'micro';
