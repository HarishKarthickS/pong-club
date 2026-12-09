import { FIXED_DT, GAME } from './config.mjs';
import { createGameState } from './state.mjs';
import type { GameState, Player, PlayerInputs } from './types.mjs';

const EPSILON = 1e-9;
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

type Collision =
  | { time: number; kind: 'wall' }
  | { time: number; kind: 'paddle' | 'goal'; player: Player };

/** Advance the supplied state in place. No clocks, randomness, or networking. */
export function step(state: GameState, inputs: PlayerInputs, dt = FIXED_DT): void {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new RangeError('dt must be a positive, finite number of seconds');
  }

  state.tick += 1;
  for (const player of ['left', 'right'] as const) {
    state.paddles[player].y = clamp(
      state.paddles[player].y + inputs[player] * GAME.paddleSpeed * dt,
      0,
      GAME.height - GAME.paddleHeight,
    );
  }

  if (state.serve.remaining > 0) {
    const timeAfterServe = dt - state.serve.remaining;
    state.serve.remaining = Math.max(0, -timeAfterServe);
    if (state.serve.remaining > EPSILON) return;

    state.serve.remaining = 0;
    // A fixed opening angle makes the simulation fully repeatable.
    state.ball.vx = state.serve.direction * GAME.ballSpeed * Math.cos(Math.PI / 12);
    state.ball.vy = GAME.ballSpeed * Math.sin(Math.PI / 12);
    dt = Math.max(0, timeAfterServe);
  }

  moveBall(state, dt);
}

function moveBall(state: GameState, remaining: number): void {
  const ball = state.ball;

  // Resolve the earliest impact, then use the rest of the tick after the bounce.
  // Sweeping to paddle faces prevents fast balls from passing through paddles.
  while (remaining > EPSILON) {
    let collision: Collision | undefined;
    const consider = (candidate: Collision) => {
      if (candidate.time >= 0 && candidate.time <= remaining &&
          (!collision || candidate.time < collision.time)) {
        collision = candidate;
      }
    };

    if (ball.vy < 0) {
      consider({ time: (GAME.ballRadius - ball.y) / ball.vy, kind: 'wall' });
    } else if (ball.vy > 0) {
      consider({ time: (GAME.height - GAME.ballRadius - ball.y) / ball.vy, kind: 'wall' });
    }

    if (ball.vx !== 0) {
      const player: Player = ball.vx < 0 ? 'left' : 'right';
      const face = player === 'left'
        ? GAME.paddleInset + GAME.paddleWidth + GAME.ballRadius
        : GAME.width - GAME.paddleInset - GAME.paddleWidth - GAME.ballRadius;
      const time = (face - ball.x) / ball.vx;
      const impactY = ball.y + ball.vy * time;
      const paddleY = state.paddles[player].y;

      // Paddles move first each tick. Treat each as a rectangle expanded by
      // the ball radius, using its final position for this tick's collisions.
      if (impactY >= paddleY - GAME.ballRadius &&
          impactY <= paddleY + GAME.paddleHeight + GAME.ballRadius) {
        consider({ time, kind: 'paddle', player });
      }

      const goalX = player === 'left' ? -GAME.ballRadius : GAME.width + GAME.ballRadius;
      consider({ time: (goalX - ball.x) / ball.vx, kind: 'goal', player });
    }

    const travelTime = collision?.time ?? remaining;
    ball.x += ball.vx * travelTime;
    ball.y += ball.vy * travelTime;
    remaining -= travelTime;
    if (!collision) return;

    if (collision.kind === 'wall') {
      ball.vy = -ball.vy;
    } else if (collision.kind === 'paddle') {
      const player = collision.player;
      const center = state.paddles[player].y + GAME.paddleHeight / 2;
      const offset = clamp((ball.y - center) / (GAME.paddleHeight / 2), -1, 1);
      const angle = offset * GAME.maxBounceAngle;
      ball.vx = (player === 'left' ? 1 : -1) * GAME.ballSpeed * Math.cos(angle);
      ball.vy = GAME.ballSpeed * Math.sin(angle);
    } else {
      scorePoint(state, collision.player);
      return;
    }
  }
}

function scorePoint(state: GameState, concedingPlayer: Player): void {
  const scorer = concedingPlayer === 'left' ? 'right' : 'left';
  state.score[scorer] += 1;

  // Start a fresh rally without losing the running score or simulation tick.
  const reset = createGameState();
  state.paddles = reset.paddles;
  state.ball = reset.ball;
  state.serve = reset.serve;
  state.serve.direction = concedingPlayer === 'left' ? -1 : 1;
}
