import { createServer } from 'node:http';
import express from 'express';
import { Server } from 'socket.io';
import type { ClientEvents, ServerEvents } from '../../shared/protocol.js';
import { attachRooms } from './rooms.mjs';

export function createPongServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server<ClientEvents, ServerEvents>(httpServer, { maxHttpBufferSize: 4096 });
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  const rooms = attachRooms(io);
  // Vercel owns the listener lifecycle; stop simulation work if it closes it.
  httpServer.once('close', () => rooms.stop());

  return {
    httpServer,
    close: () => {
      rooms.stop();
      return new Promise<void>(resolve => io.close(() => resolve()));
    },
  };
}
