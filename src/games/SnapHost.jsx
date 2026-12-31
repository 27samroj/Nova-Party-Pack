import { CardBack, CardFace, useSnapFlash } from './SnapGame.jsx';
import './snap.css';

function HostFlash({ flash }) {
  if (!flash) return null;
  return (
    <div
      key={flash.seq}
      className={`snap-flash snap-host-flash ${flash.ok ? 'is-good' : 'is-bad'}`}
      style={{ '--fc': flash.color }}
    >
      <span className="snap-flash-avatar">{flash.avatar}</span>
      <span>
        <b>{flash.name}</b>{' '}
        {flash.ok
          ? `grabs the pile! +${flash.points} cards`
          : flash.points < 0
            ? `snapped too soon. ${flash.points} cards.`
            : 'snapped too soon!'}
      </span>
    </div>
  );
}

export default function SnapHost({ state }) {
  const flash = useSnapFlash(state, 1900);
  if (!state) return null;

  const players = state.players || [];
  const sorted = [...players].sort((a, b) => b.score - a.score || (a.seed ?? 0) - (b.seed ?? 0));
  const high = sorted[0]?.score ?? 0;
  const hot = Boolean(state.matchActive);
  const timeLeft = Math.max(0, state.timeLeft || 0);
  const timeFrac = Math.max(0, Math.min(1, timeLeft / (state.duration || 60)));
  const low = timeLeft <= 10;
  const windowFrac = hot ? Math.max(0, Math.min(1, state.matchLeft / (state.matchWindow || 1))) : 0;

  return (
    <div className={`g-root snap-host ${hot ? 'is-match' : ''} ${low ? 'is-low' : ''}`}>
      <header className="snap-host-head">
        <div className="snap-host-timer">
          <span className="snap-host-timer-num">{Math.ceil(timeLeft)}s</span>
          <div className="snap-host-timer-bar" aria-hidden="true">
            <i style={{ width: `${timeFrac * 100}%` }} />
          </div>
        </div>

        <div className="snap-host-rule">
          <span className="snap-host-rule-chip">SAME NUMBER</span>
          <span className="snap-host-rule-or">or</span>
          <span className="snap-host-rule-chip">SAME COLOUR</span>
        </div>

        <div className="snap-host-brand">
          <span aria-hidden="true">🃏</span> Snap!
        </div>
      </header>

      <div className="snap-host-body">
        <section className={`snap-host-table ${hot ? 'is-hot' : ''}`} aria-live="polite">
          <HostFlash flash={flash} />

          <div className="snap-host-pot">
            <span className="snap-host-pot-label">PILE</span>
            <b key={state.pot} className="snap-host-pot-num g-bump">
              {state.pot}
            </b>
            <span className="snap-host-pot-cards" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>

          <div className="snap-host-slots">
            <div className="snap-slot snap-slot-prev">
              <span className="snap-slot-label">LAST CARD</span>
              <div className="snap-card-well">
                {state.prevCard ? <CardFace card={state.prevCard} /> : <CardBack />}
              </div>
            </div>

            <span className={`snap-host-join ${hot ? 'is-hot' : ''}`} aria-hidden="true">
              {hot ? '=' : '+'}
            </span>

            <div className="snap-slot snap-slot-now">
              <span className="snap-slot-label">{hot ? 'MATCH! SNAP IT!' : 'NEW CARD'}</span>
              <div className="snap-card-well">
                {state.topCard ? (
                  <div key={state.flipSeq} className={`snap-deal-in ${hot ? 'is-hot' : ''}`}>
                    <CardFace card={state.topCard} big />
                  </div>
                ) : (
                  <CardBack label="★" />
                )}
                {hot ? (
                  <span key={`burst-${state.flipSeq}`} className="snap-match-burst">
                    MATCH!
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="snap-host-window-row">
            {hot ? (
              <>
                <span key={`word-${state.flipSeq}`} className="snap-host-call is-hot">
                  Everyone tap SNAP!
                </span>
                <div className="snap-window snap-host-window" aria-hidden="true">
                  <i style={{ width: `${windowFrac * 100}%` }} />
                </div>
              </>
            ) : (
              <span className="snap-host-call">
                {state.topCard ? 'No match yet. Watch the next card…' : 'Get your thumbs ready…'}
              </span>
            )}
          </div>
        </section>

        <aside className="snap-host-side" aria-label="Scoreboard">
          <div className="snap-host-side-head">
            <h2>Scoreboard</h2>
            <span className="count-pill">{players.length} players</span>
          </div>

          <ol className="snap-host-board">
            {sorted.map((p, i) => {
              const isLead = high > 0 && p.score === high;
              const offline = p.offline || state.offline?.[p.id];
              return (
                <li
                  key={p.id}
                  className={`snap-host-row ${isLead ? 'is-lead' : ''} ${p.lockout > 0 ? 'is-locked' : ''} ${
                    offline ? 'is-offline' : ''
                  }`}
                  style={{ '--c': p.color, '--i': i }}
                >
                  <span className="snap-host-rank">{isLead ? '👑' : i + 1}</span>
                  <span className="snap-host-avatar">{p.avatar}</span>
                  <span className="snap-host-name">{p.name}</span>
                  {p.lockout > 0 ? (
                    <span className="snap-host-lock">wait {p.lockout.toFixed(1)}s</span>
                  ) : null}
                  <b key={`${p.score}-${p.lockout > 0 ? 'l' : 'r'}`} className="snap-host-score g-bump">
                    {p.score}
                  </b>
                </li>
              );
            })}
          </ol>

          <p className="snap-host-hint">
            <span aria-hidden="true">📱</span> Players tap SNAP on their phone when the two cards match.
          </p>
        </aside>
      </div>
    </div>
  );
}

SnapHost.gameId = 'snap';
