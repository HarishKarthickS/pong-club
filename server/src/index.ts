import { createServer } from 'node:http';
import express from 'express';
import { Server } from 'socket.io';

const port = Number(process.env.PORT ?? 3001);
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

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
  console.log(`Server listening on http://localhost:${port}`);
});

const shutdown = () => {
  io.close();
  httpServer.close();
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
