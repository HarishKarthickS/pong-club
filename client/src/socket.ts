import { io } from 'socket.io-client';

// Use the Vite proxy in development and the same origin when deployed.
export const socket = io({ autoConnect: false });
