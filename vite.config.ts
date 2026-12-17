import { defineConfig } from 'vitest/config';
import { themeVariables } from './src/core/theme.ts';

const marker = '/*theme:variables*/';

export default defineConfig({
  base: '/ascii-grapher/',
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
});
