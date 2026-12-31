// Registry of server-side game modules. Each module must export:
//   create(players, ctx)            -> initial state (must include type, phase: 'playing')
//   onAction(state, playerId, action, ctx) -> mutate state (return value ignored)
//   onTick(state, dt, ctx)          -> optional; return true to broadcast state
//   onLeave(state, playerId, ctx)   -> optional; a player disconnected or left
//   onRejoin(state, playerId, ctx)  -> optional; a player reconnected
//   view(state, playerId, room)     -> per-viewer sanitized copy for the wire.
//                                      playerId === null means the host screen (public view).
//
// A game ends when state.phase is set to 'over' and state.results is an ordered
// array: [{ playerId, name, color, avatar, score, label }]. The room then enters
// the shared results screen.

import racing from './racing.js';
import arena from './arena.js';
import snap from './snap.js';
import poker from './poker.js';
import uno from './uno.js';
import imposter from './imposter.js';
import trivia from './trivia.js';
import sketch from './sketch.js';
import bumper from './bumper.js';
import paint from './paint.js';
import micro from './micro.js';

export const GAME_MODULES = { racing, arena, snap, poker, uno, imposter, trivia, sketch, bumper, paint, micro };
