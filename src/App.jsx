import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { socket } from './socket.js';
import { randomIdentity } from './lib/fun.js';
import Background from './components/Background.jsx';
import Toasts from './components/Toasts.jsx';
import Landing from './screens/Landing.jsx';
import HostLobby from './screens/HostLobby.jsx';
import PlayerLobby from './screens/PlayerLobby.jsx';
import GameStage from './screens/GameStage.jsx';

const IDENTITY_KEY = 'nova.identity.v3';
const SESSION_KEY = 'nova.session.v3';

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function freshIdentity() {
  const stored = loadJSON(IDENTITY_KEY, null);
  if (stored && stored.name) return stored;
  return randomIdentity();
}

export default function App() {
  const [identity, setIdentityState] = useState(freshIdentity);
  const [session, setSessionState] = useState(() => loadJSON(SESSION_KEY, null));
  const [room, setRoom] = useState(null);
  const [connected, setConnected] = useState(socket.connected);
  const [toasts, setToasts] = useState([]);
  const [busy, setBusy] = useState(false);

  const identityRef = useRef(identity);
  identityRef.current = identity;
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const toastId = useRef(0);
  const pushToast = useCallback((text, kind = 'info') => {
    const id = (toastId.current += 1);
    setToasts((list) => [...list.slice(-2), { id, text, kind }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 4200);
  }, []);
  const dismissToast = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const setSession = useCallback((next) => {
    sessionRef.current = next;
    setSessionState(next);
    try {
      if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
      else localStorage.removeItem(SESSION_KEY);
    } catch {
      /* storage can be unavailable in private mode */
    }
  }, []);

  const updateIdentity = useCallback((next) => {
    const merged = { ...identityRef.current, ...next };
    identityRef.current = merged;
    setIdentityState(merged);
    try {
      localStorage.setItem(IDENTITY_KEY, JSON.stringify(merged));
    } catch {
      /* ignore */
    }
  }, []);

  const tryRejoin = useCallback(
    (sess) => {
      if (!sess?.code) return;
      if (sess.role === 'host' && sess.hostId) {
        // The host screen comes back after a reload or a dropped connection.
        socket.emit('party:host', { code: sess.code, hostId: sess.hostId }, (res) => {
          if (res?.ok) {
            socket.emit('party:sync');
          } else {
            setSession(null);
            setRoom(null);
          }
        });
        return;
      }
      if (sess.role === 'player' && sess.playerId) {
        socket.emit('party:join', { code: sess.code, playerId: sess.playerId, ...identityRef.current }, (res) => {
          if (res?.ok) {
            socket.emit('party:sync');
          } else {
            setSession(null);
            setRoom(null);
          }
        });
      }
    },
    [setSession]
  );

  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      const sess = sessionRef.current;
      if (sess?.code) tryRejoin(sess);
    };
    const onDisconnect = () => setConnected(false);
    const onSync = (payload) => {
      const sess = sessionRef.current;
      if (!sess || sess.code !== payload.code) return;
      if (sess.role === 'player' && !payload.players?.some((p) => p.id === sess.playerId)) return;
      setRoom(payload);
    };
    const onClosed = (payload) => {
      const sess = sessionRef.current;
      if (!sess) return;
      if (payload?.code && payload.code !== sess.code) return;
      setRoom(null);
      setSession(null);
      pushToast(payload?.reason || 'The party has ended.', 'info');
    };
    const onNotice = (notice) => {
      if (notice?.text) pushToast(notice.text, notice.kind || 'info');
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:sync', onSync);
    socket.on('party:closed', onClosed);
    socket.on('notice', onNotice);
    if (socket.connected) onConnect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:sync', onSync);
      socket.off('party:closed', onClosed);
      socket.off('notice', onNotice);
    };
  }, [pushToast, tryRejoin, setSession]);

  // If our player seat vanished from the room, drop back to the landing page.
  const me = useMemo(() => {
    if (!room || session?.role !== 'player') return null;
    return room.players.find((p) => p.id === session.playerId) || null;
  }, [room, session]);

  useEffect(() => {
    if (room && session?.role === 'player' && !me) {
      setRoom(null);
      setSession(null);
    }
  }, [room, session, me, setSession]);

  const clearJoinQuery = () => {
    try {
      window.history.replaceState({}, '', window.location.pathname);
    } catch {
      /* ignore */
    }
  };

  // Start hosting on this device (laptop / TV). The host never plays.
  const hostParty = useCallback(() => {
    setBusy(true);
    socket.emit('party:host', {}, (res) => {
      setBusy(false);
      if (res?.ok) {
        setSession({ role: 'host', code: res.code, hostId: res.hostId });
        socket.emit('party:sync');
        clearJoinQuery();
      } else {
        pushToast(res?.error || 'Could not start the party. Try again.', 'error');
      }
    });
  }, [pushToast, setSession]);

  const joinParty = useCallback(
    (rawCode, profile) => {
      const code = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (!code) {
        pushToast('Type the party code first.', 'error');
        return;
      }
      const next = { ...identityRef.current, ...(profile || {}) };
      updateIdentity(next);
      setBusy(true);
      socket.emit('party:join', { code, ...next }, (res) => {
        setBusy(false);
        if (res?.ok) {
          setSession({ role: 'player', code: res.code, playerId: res.playerId });
          socket.emit('party:sync');
          clearJoinQuery();
        } else {
          pushToast(res?.error || 'Could not join that party.', 'error');
        }
      });
    },
    [pushToast, setSession, updateIdentity]
  );

  const leaveParty = useCallback(() => {
    socket.emit('party:leave');
    setRoom(null);
    setSession(null);
    clearJoinQuery();
  }, [setSession]);

  const actions = useMemo(
    () => ({
      hostParty,
      joinParty,
      leaveParty,
      selectGame: (gameId) => socket.emit('lobby:select', { gameId }),
      startGame: () => socket.emit('game:start'),
      sendAction: (action) => socket.emit('game:action', action),
      rematch: () => socket.emit('party:rematch'),
      backToLobby: () => socket.emit('party:lobby'),
      sendChat: (text) => socket.emit('chat:send', { text }),
    }),
    [hostParty, joinParty, leaveParty]
  );

  let content;
  if (!room || (session?.role === 'player' && !me)) {
    if (session?.code) {
      content = (
        <div className="app-wait">
          <div className="app-wait-card glass">
            <span className="app-wait-emoji" aria-hidden="true">
              {session.role === 'host' ? '📺' : '📱'}
            </span>
            <h2>{session.role === 'host' ? 'Opening your party…' : 'Finding your seat…'}</h2>
            <p>One moment. We are reconnecting you.</p>
          </div>
        </div>
      );
    } else {
      content = (
        <Landing
          identity={identity}
          onIdentityChange={updateIdentity}
          onHost={hostParty}
          onJoin={joinParty}
          busy={busy}
          connected={connected}
        />
      );
    }
  } else if (room.isHostView) {
    content =
      room.phase === 'lobby' ? (
        <HostLobby room={room} actions={actions} />
      ) : (
        <GameStage room={room} me={null} actions={actions} />
      );
  } else if (room.phase === 'lobby') {
    content = <PlayerLobby room={room} me={me} actions={actions} />;
  } else {
    content = <GameStage room={room} me={me} actions={actions} />;
  }

  return (
    <div className="app-shell">
      <Background />
      <div className="app-content">{content}</div>
      {!connected && <div className="conn-banner">Connection lost — reconnecting…</div>}
      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
