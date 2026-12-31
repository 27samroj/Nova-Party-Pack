import { io } from 'socket.io-client';

// Same-origin connection. In development Vite proxies /socket.io to the game server.
export const socket = io({
  autoConnect: true,
  reconnection: true,
  reconnectionDelay: 600,
  reconnectionDelayMax: 3000,
});
