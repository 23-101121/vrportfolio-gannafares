import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

/* VR headsets only allow WebXR on https, so the dev server runs on https.
   `host: true` lets a headset on the same Wi-Fi open https://<this-PC's-IP>:5195 */
export default defineConfig({
  base: './',
  plugins: [basicSsl()],
  server: { port: 5195, strictPort: true, host: true },
  preview: { port: 5196, host: true },
});
