import { io, type Socket } from 'socket.io-client';
import type { ClientEvents, ServerEvents } from '../../shared/protocol.js';

// The public /socket.io route stays on the page's origin. Binding URLs are
// server-only and must never be embedded into a static Vite build.
export const socket: Socket<ServerEvents, ClientEvents> = io({
  autoConnect: false,
  path: '/socket.io',
  // Vercel requires direct WebSocket transport rather than HTTP long-polling.
  transports: ['websocket'],
});
