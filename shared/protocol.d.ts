// Type-only contract shared by the browser and server. No physics runs here.
export type Player = 'left' | 'right';
export type WinningScore = 5 | 7 | 11;
export type Direction = -1 | 0 | 1;
export type PlayerInputs = Record<Player, Direction>;

export interface GameState {
  tick: number;
  paddles: Record<Player, { y: number }>;
  ball: { x: number; y: number; vx: number; vy: number };
  score: Record<Player, number>;
  serve: { remaining: number; direction: -1 | 1 };
}

export interface CourtConfig {
  width: number;
  height: number;
  paddleWidth: number;
  paddleHeight: number;
  paddleInset: number;
  ballRadius: number;
  updatesPerSecond: number;
}

export interface RoomState {
  code: string;
  phase: 'waiting' | 'playing' | 'finished';
  winningScore: WinningScore;
  winner: Player | null;
  players: Record<Player, { name: string; ready: boolean } | null>;
  game: GameState;
  court: CourtConfig;
}

export type ActionResult = { ok: true } | { ok: false; error: string };
export type JoinResult = { ok: true; room: RoomState; player: Player } | { ok: false; error: string };

export interface ClientEvents {
  'room:create': (payload: { name: string; winningScore?: WinningScore }, reply: (result: JoinResult) => void) => void;
  'room:join': (payload: { name: string; code: string }, reply: (result: JoinResult) => void) => void;
  'room:ready': (ready: boolean, reply: (result: ActionResult) => void) => void;
  'room:leave': (reply: (result: ActionResult) => void) => void;
  'player:input': (direction: Direction) => void;
}

export interface ServerEvents {
  'room:state': (room: RoomState) => void;
}
