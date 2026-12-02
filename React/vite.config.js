import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const src = fileURLToPath(new URL('./src', import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': src,
      '@components': `${src}/components`,
      '@pages': `${src}/pages`,
      '@styles': `${src}/styles`,
      '@services': `${src}/services`,
      '@hooks': `${src}/hooks`,
      '@routes': `${src}/routes`,
      '@helpers': `${src}/helpers`,
    },
  },
  server: {
    port: 3000,
    open: false,
    proxy: {
      '/api': { target: process.env.RTC_API_PROXY || 'http://127.0.0.1:8090', changeOrigin: true },
      '/openapi.json': { target: process.env.RTC_API_PROXY || 'http://127.0.0.1:8090', changeOrigin: true },
    },
  },
});
