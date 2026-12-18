import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * Einstellungen für den Build und die Tests.
 *
 * jsdom baut im Test einen Browser nach, damit Komponenten ohne echten
 * Chrome gerendert werden können.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
  },
});
