import { Agent } from 'node:http';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Conexão nova por requisição no proxy de desenvolvimento. Com o agente padrão do
// Node (keep-alive desde o Node 19), o http-proxy às vezes reaproveitava uma conexão
// já fechada: cerca de 1 em 10 imagens travava ou levava ECONNRESET, e o escudo
// caía na CDN (bloqueada em algumas redes) e depois na sigla.
const apiAgent = new Agent({ keepAlive: false });

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Bibliotecas grandes em pacotes próprios: o navegador guarda em cache
        // e o 3D só é baixado quando usado.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          // React inteiro junto (inclui jsx-runtime e scheduler, usados por todo o app).
          if (
            /node_modules\/(react|react-dom|react-router|react-router-dom|@remix-run|scheduler)\//.test(
              id,
            )
          ) {
            return 'react';
          }
          if (/node_modules\/three\//.test(id)) return 'three';
          if (/node_modules\/(d3-[a-z]+|topojson-client|i18n-iso-countries)\//.test(id))
            return 'geo';
          // O resto (react-three-fiber, drei...) fica com quem importa: só nos pacotes do 3D.
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3333', agent: apiAgent },
      '/socket.io': { target: 'http://localhost:3333', ws: true },
    },
  },
});
