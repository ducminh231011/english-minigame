import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const repoName = process.env.GITHUB_REPOSITORY?.split('/')[1] ?? 'english-minigame';

export default defineConfig({
  base: process.env.GITHUB_ACTIONS === 'true' ? `/${repoName}/` : '/',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: [],
  },
});
