import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' keeps asset URLs relative so the same build deploys to
// Netlify, Vercel, or a GitHub Pages project sub-path without changes.
export default defineConfig({
  plugins: [react()],
  base: './',
});
