import { Component } from 'react';
import { GAMES, GAME_BY_ID } from '../../shared/games.js';
import Logo from '../components/Logo.jsx';
import { GAME_COMPONENTS } from '../games/registry.js';
import Results from './Results.jsx';

class GameBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Game crashed', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="game-crash">
          <span className="game-crash-emoji" aria-hidden="true">
            🙈
          </span>
          <h2>Oops, this game tripped over.</h2>
          <p>
            {this.props.isHost
              ? 'Go back to the lobby and start a fresh round.'
              : 'Ask the host to pick a new round from the lobby.'}
          </p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function HostFallback({ game, state }) {
  const players = state?.players || [];
  return (
    <div className="g-root host-fallback">
      <span className="host-fallback-icon">{game.icon}</span>
      <h2>{game.name}</h2>
      <p>This game is warming up on the big screen.</p>
      <ul className="host-fallback-list">
        {players.map((p) => (
          <li key={p.id}>
            <span>{p.avatar}</span> {p.name} <b>{p.score ?? 0}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function GameStage({ room, me, actions }) {
  const isHost = Boolean(room.isHostView);
  const game = GAME_BY_ID[room.gameId] || GAME_BY_ID[room.selectedGame] || GAMES[0];
  const entry = GAME_COMPONENTS[room.gameId] || {};
  const playing = room.phase === 'playing';

  const handleLeave = () => {
    if (isHost) {
      if (window.confirm('End the party for everyone?')) actions.leaveParty();
    } else if (window.confirm('Leave the party? You can rejoin with the party code while the round is live.')) {
      actions.leaveParty();
    }
  };

  return (
    <div className={`stage-wrap ${isHost ? 'is-host' : 'is-player'}`}>
      <header className="stage-top glass">
        <div className="stage-top-left">
          <Logo compact />
          <span className="stage-divider" />
          <span className="stage-game-badge" style={{ '--accent': game.color }}>
            <span className="stage-game-icon">{game.icon}</span>
            <span className="stage-game-name">{game.name}</span>
          </span>
        </div>
        <div className="stage-top-center">
          <span className="micro">CODE</span>
          <span className="stage-code">{room.code}</span>
        </div>
        <div className="stage-top-right">
          <span className="stage-round">ROUND {room.round}</span>
          {isHost ? <span className="stage-host-tag">HOST</span> : null}
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleLeave}>
            {isHost ? 'End party' : 'Leave'}
          </button>
        </div>
      </header>

      <div className={`stage-body ${isHost ? 'is-host' : 'is-player'}`}>
        {playing ? (
          isHost ? (
            entry.Host ? (
              <GameBoundary key={`${room.gameId}-${room.round}`} isHost>
                <entry.Host room={room} state={room.gameState} />
              </GameBoundary>
            ) : (
              <HostFallback game={game} state={room.gameState} />
            )
          ) : entry.Player ? (
            <GameBoundary key={`${room.gameId}-${room.round}`}>
              <entry.Player room={room} me={me} state={room.gameState} send={actions.sendAction} />
            </GameBoundary>
          ) : (
            <div className="game-crash">
              <span className="game-crash-emoji" aria-hidden="true">
                🚧
              </span>
              <h2>That game is not ready yet.</h2>
              <p>Ask the host to pick another game.</p>
              <button type="button" className="btn btn-primary" onClick={actions.leaveParty}>
                Leave party
              </button>
            </div>
          )
        ) : (
          <Results room={room} me={me} isHost={isHost} onRematch={actions.rematch} onLobby={actions.backToLobby} />
        )}

        {!isHost && !room.hostConnected ? (
          <div className="stage-host-away" role="status">
            Host screen is reconnecting…
          </div>
        ) : null}
      </div>
    </div>
  );
}
