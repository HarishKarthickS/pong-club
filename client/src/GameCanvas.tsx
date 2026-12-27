import { useEffect, useRef } from 'react';
import type { Player, RoomState } from '../../shared/protocol.js';

interface Props { room: RoomState; player: Player }

export default function GameCanvas({ room, player }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frames = useRef({ previous: room, current: room, received: performance.now() });

  useEffect(() => {
    const current = frames.current.current;
    // Never interpolate across a point reset, a new game, or a lobby transition.
    const continuous = room.phase === 'playing' && current.phase === 'playing'
      && room.game.tick > current.game.tick
      && room.game.score.left === current.game.score.left
      && room.game.score.right === current.game.score.right;
    frames.current = { previous: continuous ? current : room, current: room, received: performance.now() };
  }, [room]);

  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext('2d');
    if (!element || !ctx) return;
    let animation = 0;

    const draw = (now: number) => {
      const { previous, current, received } = frames.current;
      const { court, game } = current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(court.width * dpr);
      const height = Math.round(court.height * dpr);
      if (element.width !== width || element.height !== height) {
        element.width = width;
        element.height = height;
      }
      ctx.setTransform(width / court.width, 0, 0, height / court.height, 0, 0);
      ctx.fillStyle = '#102921';
      ctx.fillRect(0, 0, court.width, court.height);

      // A quiet dot grid adds texture without changing the playing boundaries.
      ctx.fillStyle = '#b9d99b13';
      for (let x = 40; x < court.width; x += 40) {
        for (let y = 40; y < court.height; y += 40) ctx.fillRect(x, y, 1, 1);
      }

      ctx.strokeStyle = '#567447';
      ctx.lineWidth = 1;
      // The server clamps paddles to y=0..height and bounces the ball at the
      // canvas edges. Draw those same bounds, rather than a decorative inset
      // that makes valid movement appear to leave the playing area.
      ctx.strokeRect(0.5, 0.5, court.width - 1, court.height - 1);
      ctx.setLineDash([5, 9]);
      ctx.beginPath();
      ctx.moveTo(court.width / 2, 0);
      ctx.lineTo(court.width / 2, court.height);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(court.width / 2, court.height / 2, 52, 0, Math.PI * 2);
      ctx.stroke();

      // Render one snapshot behind with interpolation only; never predict physics
      // or mutate authoritative state, even for the local player's paddle.
      const alpha = Math.min(1, Math.max(0, (now - received) / (1000 / court.updatesPerSecond)));
      const blend = (from: number, to: number) => from + (to - from) * alpha;
      for (const side of ['left', 'right'] as const) {
        const x = side === 'left' ? court.paddleInset : court.width - court.paddleInset - court.paddleWidth;
        const y = blend(previous.game.paddles[side].y, game.paddles[side].y);
        ctx.fillStyle = side === player ? '#d9f178' : '#9bcdd6';
        ctx.fillRect(x, y, court.paddleWidth, court.paddleHeight);
      }
      ctx.fillStyle = '#f3f5df';
      ctx.beginPath();
      ctx.arc(blend(previous.game.ball.x, game.ball.x), blend(previous.game.ball.y, game.ball.y), court.ballRadius, 0, Math.PI * 2);
      ctx.fill();
      animation = requestAnimationFrame(draw);
    };
    animation = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animation);
  }, [player]);

  return <canvas ref={canvas} className="game-canvas" width={800} height={480}
    role="img" aria-label={`Pong court. You control the ${player} paddle. Score: ${room.game.score.left} to ${room.game.score.right}.`}>
    Your browser needs HTML5 canvas to display the game.
  </canvas>;
}
