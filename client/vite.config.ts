import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.PORT ?? 5173),
    strictPort: true,
    // vercel dev owns cross-service routing and supplies each service's PORT.
    // These localhost proxies are only for the standalone npm run dev workflow.
    proxy: process.env.VERCEL ? undefined : {
      '/api': 'http://localhost:3001',
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true,
      },
    },
  },
});
