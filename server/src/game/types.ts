export type Player = 'left' | 'right';

// Negative moves up, positive moves down. Clients never supply positions.
export type Direction = -1 | 0 | 1;
export type PlayerInputs = Record<Player, Direction>;

export interface GameState {
  tick: number;
  paddles: Record<Player, { y: number }>;
  ball: { x: number; y: number; vx: number; vy: number };
  score: Record<Player, number>;
  serve: { remaining: number; direction: -1 | 1 };
}
