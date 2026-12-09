import { useEffect, useState } from 'react';
import { socket } from './socket';

export default function App() {
  const [status, setStatus] = useState('Connecting');

  useEffect(() => {
    const onConnect = () => setStatus('Connected');
    const onDisconnect = () => setStatus('Disconnected');
    const onConnectError = () => setStatus('Server unavailable — retrying');

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.connect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.disconnect();
    };
  }, []);

  return (
    <main>
      <h1>Multiplayer Pong</h1>
      <p>Project initialized. Gameplay is coming later.</p>
      <p role="status">Server: {status}</p>
    </main>
  );
}
