import { GAME_BY_ID, GAMES } from '../../shared/games.js';

const MEDALS = ['🥇', '🥈', '🥉'];

export default function Results({ room, me, isHost, onRematch, onLobby }) {
  const game = GAME_BY_ID[room.gameId] || GAME_BY_ID[room.selectedGame] || GAMES[0];
  const state = room.gameState || {};
  const results = Array.isArray(state.results) ? state.results : [];
  const myResult = me ? results.find((r) => r.playerId === me.id) : null;
  const myRank = myResult ? results.indexOf(myResult) + 1 : null;
  const partyBoard = [...room.players].sort((a, b) => b.partyScore - a.partyScore);
  const topScore = results[0]?.score || 0;
  const winner = results[0];

  return (
    <div className={`results ${isHost ? 'is-host' : 'is-player'}`} style={{ '--accent': game.color }}>
      <div className="results-confetti" aria-hidden="true">
        {Array.from({ length: 26 }).map((_, i) => (
          <i key={i} style={{ '--i': i }} />
        ))}
      </div>

      <div className="results-inner">
        <header className="results-head">
          <span className="eyebrow">
            <span className="eyebrow-star">★</span> ROUND {room.round} · {game.name.toUpperCase()}
          </span>
          <h1 className="results-title bb-title">{state.headline || 'Round complete!'}</h1>
          {winner ? (
            <p className="results-winner">
              <span className="results-winner-burst" aria-hidden="true">
                🎉
              </span>
              <span className="results-winner-avatar">{winner.avatar}</span>
              <b>{winner.name}</b> takes the round!
            </p>
          ) : null}
          {!isHost && myResult ? (
            <p className="results-you">
              You placed <b>#{myRank}</b> and earned <b>+{myResult.gained ?? 0}</b> party stars.
            </p>
          ) : null}
          {!isHost && !myResult ? (
            <p className="results-you">Good game! Get ready for the next round.</p>
          ) : null}
        </header>

        <div className="results-grid">
          <section className="results-panel sticker">
            <header className="panel-head">
              <span className="micro">FINAL SCORES</span>
              <span className="count-pill">{game.name}</span>
            </header>
            <ol className="standings">
              {results.map((r, i) => {
                const width =
                  topScore && typeof r.score === 'number' && topScore > 0
                    ? Math.max(10, Math.round((r.score / topScore) * 100))
                    : 100 - i * 10;
                return (
                  <li
                    key={`${r.playerId || r.name}-${i}`}
                    className={`standing-row ${i === 0 ? 'is-first' : ''} ${
                      r.playerId === me?.id ? 'is-me' : ''
                    }`}
                    style={{ '--c': r.color, '--w': `${Math.min(100, width)}%`, '--i': i }}
                  >
                    <span className="standing-rank">{MEDALS[i] || `#${i + 1}`}</span>
                    <span className="avatar-dot" style={{ '--c': r.color }}>
                      {r.avatar}
                    </span>
                    <div className="standing-who">
                      <span className="standing-name">
                        {r.name}
                        {r.playerId === me?.id ? <em className="you-tag">YOU</em> : null}
                        {r.isBot ? <em className="bot-tag">BOT</em> : null}
                      </span>
                      <span className="standing-label">{r.label || (i === 0 ? 'Winner' : ' ')}</span>
                      <span className="standing-bar">
                        <i />
                      </span>
                    </div>
                    <div className="standing-score">
                      {typeof r.score === 'number' ? <b>{r.score.toLocaleString()}</b> : <b>{r.score || '—'}</b>}
                      {r.playerId === me?.id && (r.gained ?? 0) > 0 ? (
                        <span className="gained">+{r.gained} ★</span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
              {results.length === 0 ? <li className="chat-empty">No scores were recorded.</li> : null}
            </ol>
          </section>

          <aside className="results-side">
            <section className="results-panel sticker">
              <header className="panel-head">
                <span className="micro">PARTY STARS TONIGHT</span>
                <span className="count-pill">ALL GAMES</span>
              </header>
              <ol className="party-board">
                {partyBoard.map((p, i) => (
                  <li key={p.id} className={p.id === me?.id ? 'is-me' : ''}>
                    <span className="pb-rank">{i + 1}</span>
                    <span className="avatar-dot" style={{ '--c': p.color }}>
                      {p.avatar}
                    </span>
                    <span className="pb-name">
                      {p.name}
                      {p.id === me?.id ? <em className="you-tag">YOU</em> : null}
                    </span>
                    <span className="pb-score">★ {p.partyScore}</span>
                  </li>
                ))}
              </ol>
            </section>

            {isHost ? (
              <section className="results-actions sticker">
                <button type="button" className="btn btn-primary btn-lg" onClick={onRematch}>
                  PLAY AGAIN <span className="btn-arrow">↻</span>
                </button>
                <button type="button" className="btn btn-ghost btn-lg" onClick={onLobby}>
                  CHANGE GAME
                </button>
                <p className="hint">Pick the next move for the party.</p>
              </section>
            ) : (
              <section className="results-actions sticker">
                <div className="waiting-box">
                  <span className="waiting-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <p>Waiting for the host to pick the next game…</p>
                </div>
              </section>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
