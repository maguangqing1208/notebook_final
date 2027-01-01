
import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import {buildMonitor} from './scripts/build-monitor.mjs';

export default defineConfig({
  server: {
    port: 3000,
    strictPort: true,
    host: '0.0.0.0',
    proxy: { '/api': { target: 'http://127.0.0.1:'+(process.env.MYDESKTOP_API_PORT || process.env.PORT || '8787'), changeOrigin: true } },
  },
  plugins: [react(), {
    name:'athelenena-local-monitor',
    configureServer(server){
      server.middlewares.use('/athelenena-connect.mjs', (_req,res)=>{
        res.setHeader('Content-Type','text/javascript; charset=utf-8');
        res.end(buildMonitor());
      });
    },
    generateBundle(){
      this.emitFile({type:'asset', fileName:'athelenena-connect.mjs',source:buildMonitor()});
    }
  }],
  resolve: {
    alias: {
      '@': path.resolve('.'),
    }
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-ui': ['lucide-react'],
          'vendor-ai': ['@google/genai'],
          'vendor-d3': ['d3'],
          'vendor-ocr': ['tesseract.js'],
          'vendor-math': ['mathlive'],
        },
      },
    },
  },
});
