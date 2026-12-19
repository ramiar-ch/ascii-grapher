import { defineConfig } from 'vitest/config';
import { themes, themeVariables, type ThemeName } from './src/core/theme.ts';

const marker = '/*theme:variables*/';
const variables = (name: ThemeName) => Object.entries(themeVariables(name))
  .map(([key, value]) => `${key}: ${value};`)
  .join(' ');
const rules = [
  `:root { ${variables('paper')} }`,
  `@media (prefers-color-scheme: dark) { :root { ${variables('terminal')} } }`,
  ...Object.keys(themes).map((name) => `[data-theme="${name}"] { ${variables(name as ThemeName)} }`),
].join('\n');

export default defineConfig(({ mode }) => ({
  base: '/ascii-grapher/',
  build: mode === 'test' ? {
    outDir: 'dist-test',
    rolldownOptions: { input: ['index.html', 'tests/fixtures/two-graphers.html', 'tests/fixtures/embed-host.html'] },
  } : {},
  plugins: [{
    name: 'grapher-theme',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes(marker)) throw new Error(`index.html is missing ${marker}`);
        return html.replace(marker, () => rules);
      },
    },
  }],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
}));
