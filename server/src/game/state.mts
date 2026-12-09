import { GAME } from './config.mjs';
import type { GameState } from './types.mjs';

export function createGameState(): GameState {
  return {
    tick: 0,
    paddles: {
      left: { y: (GAME.height - GAME.paddleHeight) / 2 },
      right: { y: (GAME.height - GAME.paddleHeight) / 2 },
    },
    ball: { x: GAME.width / 2, y: GAME.height / 2, vx: 0, vy: 0 },
    score: { left: 0, right: 0 },
    serve: { remaining: GAME.serveDelay, direction: 1 },
  };
}
