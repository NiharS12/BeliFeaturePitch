import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the same build works on GitHub Pages, Netlify, Vercel or a plain folder.
export default defineConfig({
    base: './',
    plugins: [react()],
    build: { target: 'es2022', sourcemap: false },
});
