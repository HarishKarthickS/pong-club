import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { FIXED_DT } from '../src/game/config.mjs';
import { createFixedStepper, createGameLoop, MAX_CATCH_UP_STEPS } from '../src/game/loop.mjs';
import { step } from '../src/game/physics.mjs';
import { createGameState } from '../src/game/state.mjs';

test('one second produces exactly 30 updates with a constant timestep', () => {
  const timesteps: number[] = [];
  const stepper = createFixedStepper(dt => timesteps.push(dt));
  for (let i = 0; i < 100; i++) stepper.advance(0.01);
  assert.equal(timesteps.length, 30);
  assert.ok(timesteps.every(dt => dt === FIXED_DT));
});

test('the loop advances the actual engine at 30 ticks per second', () => {
  const state = createGameState();
  const startY = state.paddles.left.y;
  const stepper = createFixedStepper(dt => step(state, { left: -1, right: 0 }, dt));
  for (let i = 0; i < 10; i++) stepper.advance(0.1);
  assert.equal(state.tick, 30);
  assert.equal(state.paddles.left.y, 0);
  assert.equal(state.paddles.right.y, startY);
  assert.equal(state.serve.remaining, 0);
  assert.ok(state.ball.vx > 0);
});

test('timer jitter does not change the number of simulation steps', () => {
  let ticks = 0;
  const stepper = createFixedStepper(() => ticks++);
  for (let i = 0; i < 10; i++) {
    for (const elapsed of [0.005, 0.045, 0.01, 0.04]) stepper.advance(elapsed);
  }
  assert.equal(ticks, 30);
});

test('long stalls limit catch-up work and discard the backlog', () => {
  let ticks = 0;
  const stepper = createFixedStepper(() => ticks++);
  stepper.advance(10);
  assert.equal(ticks, MAX_CATCH_UP_STEPS);
  stepper.advance(0);
  assert.equal(ticks, MAX_CATCH_UP_STEPS);
  stepper.advance(FIXED_DT);
  assert.equal(ticks, MAX_CATCH_UP_STEPS + 1);
});

test('reset discards a partial tick', () => {
  let ticks = 0;
  const stepper = createFixedStepper(() => ticks++);
  stepper.advance(FIXED_DT / 2);
  stepper.reset();
  stepper.advance(FIXED_DT / 2);
  assert.equal(ticks, 0);
});

test('invalid elapsed times are rejected', () => {
  const stepper = createFixedStepper(() => assert.fail('unexpected update'));
  for (const elapsed of [-1, NaN, Infinity]) {
    assert.throws(() => stepper.advance(elapsed), RangeError);
  }
});

test('loop start/stop is idempotent and restarting ignores paused time', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  let ticks = 0;
  const loop = createGameLoop(() => ticks++);
  t.after(() => loop.stop());

  loop.start();
  loop.start();
  now = 100;
  t.mock.timers.tick(100);
  assert.equal(ticks, 3);

  loop.stop();
  loop.stop();
  now = 10000;
  t.mock.timers.tick(10000);
  assert.equal(ticks, 3);

  loop.start();
  now += 100;
  t.mock.timers.tick(100);
  assert.equal(ticks, 6);
});
