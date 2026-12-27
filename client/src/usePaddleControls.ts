import { useCallback, useEffect, useRef } from 'react';
import type { Direction } from '../../shared/protocol.js';
import { socket } from './socket';

/** Inputs describe intent only. The server decides which paddle it belongs to. */
export function usePaddleControls(active: boolean) {
  const direction = useRef<Direction>(0);
  const send = useCallback((next: Direction) => {
    direction.current = next;
    if (socket.connected) socket.emit('player:input', next);
  }, []);

  useEffect(() => {
    if (!active) return;
    const keys = new Set<string>();
    const controlled = new Set(['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS']);
    const update = () => {
      const up = keys.has('ArrowUp') || keys.has('KeyW');
      const down = keys.has('ArrowDown') || keys.has('KeyS');
      send(up === down ? 0 : up ? -1 : 1);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!controlled.has(event.code) || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, select, textarea, [contenteditable="true"]')) return;
      event.preventDefault();
      if (!keys.has(event.code)) { keys.add(event.code); update(); }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (!keys.delete(event.code)) return;
      event.preventDefault();
      update();
    };
    const release = () => { keys.clear(); send(0); };
    const onVisibility = () => { if (document.hidden) release(); };
    // Refresh a held input so the server can expire abandoned input safely.
    const heartbeat = window.setInterval(() => {
      if (direction.current !== 0) send(direction.current);
    }, 200);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(heartbeat);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', onVisibility);
      release();
    };
  }, [active, send]);

  return (next: Direction) => { if (active) send(next); };
}
