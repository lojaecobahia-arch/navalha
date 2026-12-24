import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const agora = new Date();
const VERSAO = `${agora.getFullYear()}.${agora.getMonth() + 1}.${agora.getDate()}.${String(agora.getHours()).padStart(2, '0')}${String(agora.getMinutes()).padStart(2, '0')}`;

export default defineConfig({
  plugins: [react()],
  define: { __VERSAO__: JSON.stringify(VERSAO) },
  server: {
    port: 5180,
    host: true,
    proxy: {
      '/api': 'http://localhost:3333',
      '/socket.io': { target: 'http://localhost:3333', ws: true },
    },
  },
});
