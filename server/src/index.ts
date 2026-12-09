import { createPongServer } from './app.js';

const port = Number(process.env.PORT ?? 3001);
const server = createPongServer();

server.httpServer.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});

process.on('SIGINT', () => { void server.close(); });
process.on('SIGTERM', () => { void server.close(); });
