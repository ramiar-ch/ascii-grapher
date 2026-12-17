import { defineConfig } from 'vitest/config';
import { themeVariables } from './src/core/theme.ts';

const marker = '/*theme:variables*/';

export default defineConfig(({ mode }) => ({
  base: '/ascii-grapher/',
  build: mode === 'test' ? {
    outDir: 'dist-test',
    rolldownOptions: { input: ['index.html', 'tests/fixtures/two-graphers.html'] },
  } : {},
  plugins: [{
    name: 'grapher-theme',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes(marker)) throw new Error(`index.html is missing ${marker}`);
        const variables = Object.entries(themeVariables())
          .map(([name, value]) => `${name}: ${value};`)
          .join(' ');
        return html.replace(marker, () => variables);
      },
    },
  }],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
}));
