import { defineConfig } from 'vitest/config';
import path from 'node:path';
// Pass 427: component tests for the single-focus stage (jsdom + Testing Library).
export default defineConfig({ esbuild: { jsx: 'automatic' }, resolve: { alias: { '@': path.resolve(__dirname) } } });
