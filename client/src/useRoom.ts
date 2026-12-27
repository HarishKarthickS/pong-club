import { useEffect, useRef, useState } from 'react';
import type { ActionResult, JoinResult, Player, RoomState, WinningScore } from '../../shared/protocol.js';
import { socket } from './socket';

export function useRoom() {
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [player, setPlayer] = useState<Player | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const membership = useRef<string | null>(null);
  const pending = useRef(false);

  useEffect(() => {
    // A development hot reload recreates this connection and releases its seat.
    membership.current = null;
    setRoom(null);
    setPlayer(null);
    const onConnect = () => {
      setConnected(true);
      setError(previous => previous.startsWith('The server is unavailable.') ? '' : previous);
    };
    const onDisconnect = () => {
      setConnected(false);
      if (membership.current) setError(`Connection lost. Rejoin room ${membership.current} when you’re back online.`);
      membership.current = null;
      setRoom(null);
      setPlayer(null);
    };
    const onError = () => setError('The server is unavailable. We’re trying to reconnect.');
    const onState = (next: RoomState) => {
      if (next.code === membership.current) setRoom(next);
    };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onError);
    socket.on('room:state', onState);
    socket.connect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onError);
      socket.off('room:state', onState);
      socket.disconnect();
    };
  }, []);

  // A timed-out action may already have reached the server. Reconnecting releases
  // any uncertain seat rather than leaving the client stuck in an invisible room.
  async function request<T>(action: () => Promise<T>): Promise<T | undefined> {
    if (pending.current || !socket.connected) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      return await action();
    } catch {
      socket.disconnect();
      socket.connect();
      setError('That request didn’t finish. Please try joining again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function join(mode: 'create' | 'join', name: string, code: string, winningScore: WinningScore) {
    const result = await request<JoinResult>(() => mode === 'create'
      ? socket.timeout(4000).emitWithAck('room:create', { name, winningScore })
      : socket.timeout(4000).emitWithAck('room:join', { name, code }));
    if (!result) return;
    if (!result.ok) return setError(result.error);
    membership.current = result.room.code;
    const url = new URL(window.location.href);
    url.searchParams.set('room', result.room.code);
    window.history.replaceState(null, '', url);
    setRoom(result.room);
    setPlayer(result.player);
  }

  async function ready() {
    if (!room || !player) return;
    const result = await request<ActionResult>(() =>
      socket.timeout(4000).emitWithAck('room:ready', !room.players[player]?.ready));
    if (result && !result.ok) setError(result.error);
  }

  async function leave() {
    const result = await request<ActionResult>(() => socket.timeout(4000).emitWithAck('room:leave'));
    if (!result) return;
    if (!result.ok) return setError(result.error);
    membership.current = null;
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.replaceState(null, '', url);
    setRoom(null);
    setPlayer(null);
  }

  return { connected, room, player, busy, error, join, ready, leave };
}
