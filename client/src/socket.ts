import { io, type Socket } from 'socket.io-client';
import type { ClientEvents, ServerEvents } from '../../shared/protocol.js';

// Use the Vite proxy in development and the same origin when deployed.
export const socket: Socket<ServerEvents, ClientEvents> = io({ autoConnect: false });
