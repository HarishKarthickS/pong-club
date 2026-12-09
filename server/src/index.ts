import { createServer } from 'node:http';
import express from 'express';
import { Server } from 'socket.io';
import { createGameLoop } from './game/loop.js';
import { step } from './game/physics.js';
import { createGameState } from './game/state.js';
import type { PlayerInputs } from './game/types.js';

const port = Number(process.env.PORT ?? 3001);
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

const game = createGameState();
// Neutral until a future networking adapter validates and assigns player input.
// All authoritative positions, velocities, and scores stay inside the engine.
const inputs: PlayerInputs = { left: 0, right: 0 };
const gameLoop = createGameLoop(dt => step(game, inputs, dt));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

httpServer.listen(port, () => {
  gameLoop.start();
  console.log(`Server listening on http://localhost:${port}`);
});

const shutdown = () => {
  gameLoop.stop();
  // Socket.IO also closes its underlying HTTP server.
  io.close();
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
