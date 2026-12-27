import { createServer } from 'node:http';
import express from 'express';
import { extname, resolve } from 'node:path';
import { Server } from 'socket.io';
import type { ClientEvents, ServerEvents } from '../../shared/protocol.js';
import { attachRooms } from './rooms.mjs';

export function createPongServer(options: { clientDirectory?: string } = {}) {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server<ClientEvents, ServerEvents>(httpServer, { maxHttpBufferSize: 4096 });
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  if (options.clientDirectory) {
    const clientDirectory = resolve(options.clientDirectory);
    app.use(express.static(clientDirectory));
    app.get('/{*path}', (req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/') ||
          req.path === '/socket.io' || req.path.startsWith('/socket.io/') ||
          extname(req.path) || !req.accepts('html')) return next();
      res.sendFile(resolve(clientDirectory, 'index.html'));
    });
  }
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
