import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/firestore.rules.spec.js']
  }
});
