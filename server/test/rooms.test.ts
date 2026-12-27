import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { Server as HttpServer } from 'node:http';
import { performance } from 'node:perf_hooks';
import test, { type TestContext } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import type { JoinResult, RoomState } from '../../shared/protocol.js';
import { createPongServer } from '../src/createServer.mjs';

async function setup(t: TestContext) {
  const server = createPongServer();
  const clients: Socket[] = [];
  t.after(async () => {
    for (const client of clients) client.disconnect();
    await server.close();
  });
  server.httpServer.listen(0, '127.0.0.1');
  await once(server.httpServer, 'listening');
  const port = (server.httpServer.address() as AddressInfo).port;
  return async () => {
    const client = io(`http://127.0.0.1:${port}`, {
      transports: ['websocket'], reconnection: false, autoConnect: false,
    });
    clients.push(client);
    const connected = new Promise<void>((resolve, reject) => {
      client.once('connect', resolve);
      client.once('connect_error', reject);
    });
    client.connect();
    await connected;
    return client;
  };
}

const request = (socket: Socket, event: string, ...args: unknown[]) =>
  socket.timeout(2000).emitWithAck(event, ...args);

test('Vercel entrypoint exports a working HTTP server rather than the factory', { timeout: 10000 }, async t => {
  const { default: server } = await import('../src/app.mjs');
  assert.ok(server instanceof HttpServer);
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = (server.address() as AddressInfo).port;
  const response = await fetch(`http://127.0.0.1:${port}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

function joined(result: JoinResult) {
  assert.ok(result.ok, !result.ok ? result.error : '');
  return result;
}

function waitState(socket: Socket, matches: (state: RoomState) => boolean, timeoutMs = 3000): Promise<RoomState> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off('room:state', listener);
      reject(new Error('Timed out waiting for room state'));
    }, timeoutMs);
    const listener = (state: RoomState) => {
      if (!matches(state)) return;
      clearTimeout(timeout);
      socket.off('room:state', listener);
      resolve(state);
    };
    socket.on('room:state', listener);
  });
}

test('rooms assign seats, validate requests, and reject extra players', { timeout: 10000 }, async t => {
  const connect = await setup(t);
  const host = await connect();
  const guest = await connect();
  const outsider = await connect();
  assert.equal((await request(host, 'room:create', { name: ' ' })).ok, false);
  assert.equal((await request(host, 'room:create', null)).ok, false);
  for (const winningScore of [null, '5', 0, 6, 12]) {
    assert.equal((await request(host, 'room:create', { name: 'Harish', winningScore })).ok, false);
  }
  const created = joined(await request(host, 'room:create', { name: 'Harish' }));
  assert.equal(created.player, 'left');
  assert.match(created.room.code, /^[A-F0-9]{6}$/);
  assert.equal(created.room.game.tick, 0);
  assert.equal(created.room.winningScore, 7);
  assert.equal((await request(host, 'room:create', { name: 'Again' })).ok, false);
  assert.equal((await request(guest, 'room:join', { name: 'Guest', code: 'NOPE' })).ok, false);
  const second = joined(await request(guest, 'room:join', { name: 'Guest', code: created.room.code.toLowerCase() }));
  assert.equal(second.player, 'right');
  assert.equal(second.room.players.left?.name, 'Harish');
  assert.equal((await request(outsider, 'room:join', { name: 'Third', code: created.room.code })).ok, false);
  assert.equal((await request(outsider, 'room:ready', true)).ok, false);
  assert.equal((await request(host, 'room:ready', 'yes')).ok, false);
});

test('only assigned paddles move and clients cannot write scores or ball state', { timeout: 10000 }, async t => {
  const connect = await setup(t);
  const left = await connect();
  const right = await connect();
  const stranger = await connect();
  const created = joined(await request(left, 'room:create', { name: 'Left' }));
  await request(right, 'room:join', { name: 'Right', code: created.room.code });
  await request(left, 'room:ready', true);
  const started = waitState(left, state => state.phase === 'playing' && state.game.tick >= 2);
  await request(right, 'room:ready', true);
  const initial = await started;
  left.emit('player:input', -1);
  const moved = await waitState(left, state => state.game.tick >= initial.game.tick + 3);
  assert.ok(moved.game.paddles.left.y < initial.game.paddles.left.y);
  assert.equal(moved.game.paddles.right.y, initial.game.paddles.right.y);
  left.emit('player:input', 0);
  const stopped = await waitState(left, state => state.game.tick >= moved.game.tick + 2);
  for (const forged of [{ player: 'right', direction: -1, score: { left: 999 }, ball: { x: 1, y: 1 } }, 2, '1', null]) {
    left.emit('player:input', forged);
  }
  left.emit('room:state', { game: { score: { left: 999 }, ball: { x: 1, y: 1 } } });
  stranger.emit('player:input', 1);
  const after = await waitState(right, state => state.game.tick >= stopped.game.tick + 3);
  assert.equal(after.game.paddles.left.y, stopped.game.paddles.left.y);
  assert.equal(after.game.paddles.right.y, initial.game.paddles.right.y);
  assert.deepEqual(after.game.score, { left: 0, right: 0 });
  assert.equal(after.game.ball.x, 400);
  assert.equal(after.game.ball.y, 240);
  assert.equal((await request(left, 'room:ready', true)).ok, false);

  right.emit('player:input', 1);
  const rightMoved = await waitState(left, state => state.game.tick >= after.game.tick + 3);
  assert.ok(rightMoved.game.paddles.right.y > after.game.paddles.right.y);
  assert.equal(rightMoved.game.paddles.left.y, after.game.paddles.left.y);
});

test('abandoned inputs expire, and a fresh input restores paddle control', { timeout: 10000 }, async t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const connect = await setup(t);
  const left = await connect();
  const right = await connect();
  const created = joined(await request(left, 'room:create', { name: 'Left' }));
  await request(right, 'room:join', { name: 'Right', code: created.room.code });
  await request(left, 'room:ready', true);
  await request(right, 'room:ready', true);
  left.emit('player:input', -1);
  // The ready acknowledgement is an ordered round trip after the input packet.
  await request(left, 'room:ready', true);
  now = 100;
  const moved = await waitState(left, state => state.game.tick >= 3);
  assert.equal(moved.game.paddles.left.y, 170);

  now = 1200;
  const expired = await waitState(left, state => state.game.tick >= 8);
  assert.equal(expired.game.paddles.left.y, moved.game.paddles.left.y);

  left.emit('player:input', 1);
  await request(left, 'room:ready', true);
  now = 1300;
  const resumed = await waitState(left, state => state.game.tick >= 11);
  assert.equal(resumed.game.paddles.left.y, 200);
});

test('room broadcasts are isolated and leaving frees seats and deletes empty rooms', { timeout: 10000 }, async t => {
  const connect = await setup(t);
  const host = await connect();
  const guest = await connect();
  const other = await connect();
  const first = joined(await request(host, 'room:create', { name: 'Host' }));
  const second = joined(await request(other, 'room:create', { name: 'Other' }));
  const received: RoomState[] = [];
  other.on('room:state', state => received.push(state));
  await request(guest, 'room:join', { name: 'Guest', code: first.room.code });
  await request(host, 'room:ready', true);
  const running = waitState(host, state => state.phase === 'playing' && state.game.tick >= 3);
  await request(guest, 'room:ready', true);
  await running;
  assert.ok(received.every(state => state.code === second.room.code));

  const paused = waitState(host, state => state.phase === 'waiting' && !state.players.right);
  guest.disconnect();
  const lobby = await paused;
  assert.equal(lobby.players.left?.ready, false);
  const replacement = await connect();
  assert.equal(joined(await request(replacement, 'room:join', { name: 'New', code: first.room.code })).player, 'right');
  await request(host, 'room:leave');
  await request(replacement, 'room:leave');
  const failed = await request(replacement, 'room:join', { name: 'New', code: first.room.code });
  assert.equal(failed.ok, false);
});

test('a completed first-to-five match freezes the result and both players must accept a rematch', { timeout: 15000 }, async t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const connect = await setup(t);
  const left = await connect();
  const right = await connect();
  const created = joined(await request(left, 'room:create', { name: 'Left', winningScore: 5 }));
  const guest = joined(await request(right, 'room:join', { name: 'Right', code: created.room.code }));
  assert.equal(guest.room.winningScore, 5);

  await request(left, 'room:ready', true);
  await request(right, 'room:ready', true);

  // Idle paddles miss the angled serve. Advance the monotonic clock faster
  // while the actual server and clients exchange regular Socket.IO snapshots.
  const finalLeft = waitState(left, state => state.phase === 'finished', 10000);
  const finalRight = waitState(right, state => state.phase === 'finished', 10000);
  const clock = setInterval(() => { now += 200; }, 25);
  t.after(() => clearInterval(clock));
  const [result, guestResult] = await Promise.all([finalLeft, finalRight]);
  assert.deepEqual(result, guestResult);
  assert.deepEqual(result.game.score, { left: 5, right: 0 });
  assert.equal(result.winner, 'left');
  assert.equal(result.players.left?.ready, false);
  assert.equal(result.players.right?.ready, false);
  clearInterval(clock);

  right.emit('player:input', 1);
  for (const ready of [true, false, true]) {
    const unchanged = waitState(right, state => state.phase === 'finished' && state.players.left?.ready === ready);
    assert.equal((await request(left, 'room:ready', ready)).ok, true);
    assert.deepEqual((await unchanged).game, result.game);
  }

  const restarted = waitState(left, state => state.phase === 'playing');
  assert.equal((await request(right, 'room:ready', true)).ok, true);
  const rematch = await restarted;
  assert.deepEqual(rematch.game.score, { left: 0, right: 0 });
  assert.equal(rematch.winner, null);
  assert.equal(rematch.winningScore, 5);
  assert.equal(rematch.game.serve.direction, -1);
  assert.equal(rematch.game.serve.remaining, 1);
});
