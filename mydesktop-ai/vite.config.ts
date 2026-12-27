
import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  server: {
    port: 3000,
    strictPort: true,
    host: '0.0.0.0',
    proxy: { '/api': { target: 'http://127.0.0.1:'+(process.env.MYDESKTOP_API_PORT || process.env.PORT || '8787'), changeOrigin: true } },
  },
  plugins: [react()],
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
