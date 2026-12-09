import { randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import type { Server } from 'socket.io';
import type { ClientEvents, ServerEvents, GameState, Player, PlayerInputs, RoomState } from '../../shared/protocol.js';
import { GAME } from './game/config.mjs';
import { createGameLoop } from './game/loop.mjs';
import { step } from './game/physics.mjs';
import { createGameState } from './game/state.mjs';

interface Seat {
  socketId: string;
  name: string;
  ready: boolean;
  lastInput: number;
}

interface Room {
  code: string;
  phase: RoomState['phase'];
  players: Record<Player, Seat | null>;
  inputs: PlayerInputs;
  game: GameState;
}

const sides = ['left', 'right'] as const;
const channel = (code: string) => `game:${code}`;

function readName(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || !('name' in payload)) return null;
  if (typeof payload.name !== 'string') return null;
  const name = payload.name.trim();
  return name.length >= 1 && name.length <= 20 && !/[\p{C}]/u.test(name) ? name : null;
}

/** Socket identity determines ownership. Incoming messages never contain state. */
export function attachRooms(io: Server<ClientEvents, ServerEvents>) {
  const rooms = new Map<string, Room>();
  const memberships = new Map<string, { code: string; player: Player }>();

  const snapshot = (room: Room): RoomState => ({
    code: room.code,
    phase: room.phase,
    players: {
      left: room.players.left && { name: room.players.left.name, ready: room.players.left.ready },
      right: room.players.right && { name: room.players.right.name, ready: room.players.right.ready },
    },
    game: room.game,
    court: GAME,
  });
  const broadcast = (room: Room) => io.to(channel(room.code)).emit('room:state', snapshot(room));

  // One scheduler advances independent rooms; waiting rooms consume no physics work.
  const loop = createGameLoop(dt => {
    const now = performance.now();
    for (const room of rooms.values()) {
      if (room.phase !== 'playing') continue;
      for (const player of sides) {
        const seat = room.players[player];
        // A lost key-up or backgrounded browser cannot leave a paddle moving forever.
        if (!seat || now - seat.lastInput > 1000) room.inputs[player] = 0;
      }
      step(room.game, room.inputs, dt);
      broadcast(room);
    }
  });
  loop.start();

  io.on('connection', socket => {
    const leave = () => {
      const membership = memberships.get(socket.id);
      if (!membership) return;
      memberships.delete(socket.id);
      void socket.leave(channel(membership.code));
      const room = rooms.get(membership.code);
      if (!room) return;
      room.players[membership.player] = null;
      room.inputs = { left: 0, right: 0 };
      room.phase = 'waiting';
      for (const player of sides) {
        const seat = room.players[player];
        if (seat) seat.ready = false;
      }
      if (!room.players.left && !room.players.right) rooms.delete(room.code);
      else broadcast(room);
    };

    socket.on('room:create', (payload, reply) => {
      if (typeof reply !== 'function') return;
      if (memberships.has(socket.id)) return reply({ ok: false, error: 'Leave your current room first.' });
      const name = readName(payload);
      if (!name) return reply({ ok: false, error: 'Use a name between 1 and 20 characters.' });
      let code: string;
      do { code = randomBytes(3).toString('hex').toUpperCase(); } while (rooms.has(code));
      const room: Room = {
        code, phase: 'waiting', game: createGameState(), inputs: { left: 0, right: 0 },
        players: { left: { socketId: socket.id, name, ready: false, lastInput: 0 }, right: null },
      };
      rooms.set(code, room);
      memberships.set(socket.id, { code, player: 'left' });
      void socket.join(channel(code));
      reply({ ok: true, room: snapshot(room), player: 'left' });
    });

    socket.on('room:join', (payload, reply) => {
      if (typeof reply !== 'function') return;
      if (memberships.has(socket.id)) return reply({ ok: false, error: 'Leave your current room first.' });
      const name = readName(payload);
      if (!name) return reply({ ok: false, error: 'Use a name between 1 and 20 characters.' });
      const code = typeof payload?.code === 'string' ? payload.code.trim().toUpperCase() : '';
      const room = /^[A-F0-9]{6}$/.test(code) ? rooms.get(code) : undefined;
      if (!room) return reply({ ok: false, error: 'Room not found. Check the code and try again.' });
      const player = sides.find(side => !room.players[side]);
      if (!player) return reply({ ok: false, error: 'This room is full. Create a new one to play.' });
      room.players[player] = { socketId: socket.id, name, ready: false, lastInput: 0 };
      memberships.set(socket.id, { code, player });
      void socket.join(channel(code));
      reply({ ok: true, room: snapshot(room), player });
      broadcast(room);
    });

    socket.on('room:ready', (ready, reply) => {
      if (typeof reply !== 'function') return;
      const membership = memberships.get(socket.id);
      const room = membership && rooms.get(membership.code);
      if (!membership || !room) return reply({ ok: false, error: 'Join a room first.' });
      if (typeof ready !== 'boolean' || room.phase !== 'waiting') {
        return reply({ ok: false, error: 'Readiness can only change in the lobby.' });
      }
      room.players[membership.player]!.ready = ready;
      if (sides.every(player => room.players[player]?.ready)) {
        room.game = createGameState();
        room.inputs = { left: 0, right: 0 };
        room.phase = 'playing';
      }
      broadcast(room);
      reply({ ok: true });
    });

    socket.on('player:input', direction => {
      // Exact primitive validation rejects objects containing forged positions,
      // another player's side, ball state, or scores. There is no state-write event.
      if (direction !== -1 && direction !== 0 && direction !== 1) return;
      const membership = memberships.get(socket.id);
      const room = membership && rooms.get(membership.code);
      if (!membership || !room || room.phase !== 'playing') return;
      const seat = room.players[membership.player];
      if (seat?.socketId !== socket.id) return;
      room.inputs[membership.player] = direction;
      seat.lastInput = performance.now();
    });

    socket.on('room:leave', reply => {
      leave();
      if (typeof reply === 'function') reply({ ok: true });
    });
    socket.on('disconnect', leave);
  });

  return { stop: () => loop.stop() };
}
