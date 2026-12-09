import assert from 'node:assert/strict';
import test from 'node:test';
import { FIXED_DT, GAME } from '../src/game/config.mjs';
import { step } from '../src/game/physics.mjs';
import { createGameState } from '../src/game/state.mjs';
import type { PlayerInputs } from '../src/game/types.mjs';

const idle: PlayerInputs = { left: 0, right: 0 };
const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);

function activeGame() {
  const state = createGameState();
  state.serve.remaining = 0;
  return state;
}

test('new games have independent state and a stationary ball during the serve delay', () => {
  const state = createGameState();
  step(state, idle);
  assert.equal(state.tick, 1);
  assert.equal(state.ball.x, GAME.width / 2);
  assert.equal(state.ball.vx, 0);
  state.score.left = 10;
  assert.equal(createGameState().score.left, 0);
});

test('paddles move at the configured speed and clamp at both court edges', () => {
  const state = activeGame();
  const start = state.paddles.left.y;
  step(state, { left: -1, right: 1 });
  near(state.paddles.left.y, start - GAME.paddleSpeed * FIXED_DT);
  near(state.paddles.right.y, start + GAME.paddleSpeed * FIXED_DT);
  for (let i = 0; i < 60; i++) step(state, { left: -1, right: 1 });
  assert.equal(state.paddles.left.y, 0);
  assert.equal(state.paddles.right.y, GAME.height - GAME.paddleHeight);
});

test('ball movement uses velocity in pixels per second', () => {
  const state = activeGame();
  state.ball.vx = 120;
  state.ball.vy = -60;
  step(state, idle);
  near(state.ball.x, GAME.width / 2 + 4);
  near(state.ball.y, GAME.height / 2 - 2);
});

test('top and bottom walls reflect velocity and preserve remaining tick movement', () => {
  for (const top of [true, false]) {
    const state = activeGame();
    state.ball.y = top ? GAME.ballRadius + 1 : GAME.height - GAME.ballRadius - 1;
    state.ball.vy = top ? -90 : 90;
    step(state, idle);
    assert.equal(state.ball.vy, top ? 90 : -90);
    near(state.ball.y, top ? GAME.ballRadius + 2 : GAME.height - GAME.ballRadius - 2);
  }
});

test('both paddles return center hits horizontally, preserving configured speed', () => {
  for (const left of [true, false]) {
    const state = activeGame();
    state.ball.x = left ? 50 : GAME.width - 50;
    state.ball.vx = left ? -GAME.ballSpeed : GAME.ballSpeed;
    step(state, idle);
    near(state.ball.vx, left ? GAME.ballSpeed : -GAME.ballSpeed);
    near(state.ball.vy, 0);
    assert.equal(state.score.left + state.score.right, 0);
  }
});

test('paddle edges produce angled returns with constant total speed', () => {
  for (const offset of [-30, 30]) {
    const state = activeGame();
    state.ball.x = 50;
    state.ball.y += offset;
    state.ball.vx = -GAME.ballSpeed;
    step(state, idle);
    assert.ok(state.ball.vx > 0);
    assert.equal(Math.sign(state.ball.vy), Math.sign(offset));
    near(Math.hypot(state.ball.vx, state.ball.vy), GAME.ballSpeed);
  }
});

test('swept collisions catch a fast ball that crosses a paddle within one tick', () => {
  const state = activeGame();
  state.ball.x = 100;
  state.ball.vx = -6000;
  step(state, idle);
  assert.ok(state.ball.vx > 0);
  assert.ok(state.ball.x > GAME.paddleInset + GAME.paddleWidth + GAME.ballRadius);
  assert.equal(state.score.right, 0);
});

test('a ball moving away from or already behind a paddle does not bounce', () => {
  const state = activeGame();
  state.ball.x = 40;
  state.ball.vx = -90;
  step(state, idle);
  assert.equal(state.ball.vx, -90);
  state.ball.x = 50;
  state.ball.vx = 90;
  step(state, idle);
  assert.equal(state.ball.vx, 90);
});

test('a wall bounce can be followed by a paddle bounce in the same tick', () => {
  const state = activeGame();
  state.paddles.left.y = 0;
  state.ball = { x: 50, y: 9, vx: -360, vy: -120 };
  step(state, idle);
  assert.ok(state.ball.vx > 0);
  assert.ok(state.ball.y >= GAME.ballRadius);
  assert.equal(state.score.right, 0);
});

test('crossing either goal scores once, resets the rally, and serves toward the conceding player', () => {
  for (const left of [true, false]) {
    const state = activeGame();
    state.score = { left: 2, right: 3 };
    state.ball = { x: left ? 0 : GAME.width, y: 20, vx: left ? -360 : 360, vy: 0 };
    state.paddles.left.y = 0;
    step(state, idle);
    assert.deepEqual(state.score, { left: left ? 2 : 3, right: left ? 4 : 3 });
    assert.deepEqual(state.ball, createGameState().ball);
    assert.deepEqual(state.paddles, createGameState().paddles);
    assert.equal(state.serve.direction, left ? -1 : 1);
    step(state, idle);
    assert.equal(state.score.left + state.score.right, 6);
    for (let i = 1; i < 30; i++) step(state, idle);
    near(state.serve.remaining, 0);
    assert.equal(Math.sign(state.ball.vx), left ? -1 : 1);
    near(Math.hypot(state.ball.vx, state.ball.vy), GAME.ballSpeed);
  }
});

test('a point is awarded only after the whole ball crosses the boundary', () => {
  const state = activeGame();
  state.ball = { x: 0, y: 20, vx: -90, vy: 0 };
  step(state, idle);
  assert.equal(state.score.right, 0);
  step(state, idle);
  assert.equal(state.score.right, 0);
  step(state, idle);
  assert.equal(state.score.right, 1);
});

test('identical starting states and input sequences produce identical results', () => {
  const first = createGameState();
  const second = createGameState();
  for (let i = 0; i < 900; i++) {
    const inputs: PlayerInputs = { left: i % 60 < 30 ? -1 : 1, right: i % 90 < 45 ? 1 : -1 };
    step(first, inputs);
    step(second, inputs);
    assert.ok(first.ball.y >= GAME.ballRadius && first.ball.y <= GAME.height - GAME.ballRadius);
  }
  assert.deepEqual(first, second);
});

test('invalid timesteps fail before modifying state', () => {
  const state = createGameState();
  for (const dt of [0, -1, NaN, Infinity]) {
    assert.throws(() => step(state, idle, dt), RangeError);
  }
  assert.deepEqual(state, createGameState());
});
