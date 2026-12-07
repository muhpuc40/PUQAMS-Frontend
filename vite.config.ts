import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  // Backend that "npm run dev" forwards /api calls to. Defaults to the
  // local API ("http" profile in the backend's launchSettings.json). To
  // test against the hosted API instead, add to .env:
  //   VITE_PROXY_TARGET=http://puqams.runasp.net
  // (Production on Netlify uses public/_redirects, not this setting.)
  const proxyTarget = env.VITE_PROXY_TARGET || 'http://localhost:5059';

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        // "@/components/ui" -> "src/components/ui"
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
