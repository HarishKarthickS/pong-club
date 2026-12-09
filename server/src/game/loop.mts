import { performance } from 'node:perf_hooks';
import { FIXED_DT, GAME } from './config.mjs';

// After a long pause, discard excess elapsed time instead of blocking the
// event loop with an unbounded backlog of simulation work.
export const MAX_CATCH_UP_STEPS = 5;

export function createFixedStepper(update: (dt: number) => void) {
  let accumulator = 0;

  return {
    advance(elapsedSeconds: number): void {
      if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) {
        throw new RangeError('elapsed time must be finite and non-negative');
      }
      accumulator = Math.min(
        accumulator + elapsedSeconds,
        FIXED_DT * MAX_CATCH_UP_STEPS,
      );

      // A small tolerance avoids losing a tick to floating-point rounding.
      while (accumulator + 1e-9 >= FIXED_DT) {
        accumulator = Math.max(0, accumulator - FIXED_DT);
        update(FIXED_DT);
      }
    },
    reset(): void {
      accumulator = 0;
    },
  };
}

/** The timer wakes the loop; only accumulated monotonic time advances it. */
export function createGameLoop(update: (dt: number) => void) {
  const stepper = createFixedStepper(update);
  let timer: ReturnType<typeof setInterval> | undefined;
  let previousTime = 0;

  return {
    start(): void {
      if (timer !== undefined) return;
      previousTime = performance.now();
      stepper.reset();
      timer = setInterval(() => {
        const now = performance.now();
        const elapsed = (now - previousTime) / 1000;
        previousTime = now;
        stepper.advance(elapsed);
      }, 1000 / GAME.updatesPerSecond);
    },
    stop(): void {
      if (timer === undefined) return;
      clearInterval(timer);
      timer = undefined;
      stepper.reset();
    },
  };
}
