// Positions and sizes are pixels; speeds are pixels per second.
export const GAME = {
  width: 800,
  height: 480,
  paddleWidth: 12,
  paddleHeight: 80,
  paddleInset: 24,
  paddleSpeed: 300,
  ballRadius: 8,
  ballSpeed: 360,
  maxBounceAngle: Math.PI / 3,
  serveDelay: 1,
  updatesPerSecond: 30,
} as const;

export const FIXED_DT = 1 / GAME.updatesPerSecond;
