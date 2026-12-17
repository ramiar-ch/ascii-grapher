export type Style = 'fg' | 'accent' | 'grid';

function mix(from: string, to: string, amount: number): string {
  const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const a = channels(from);
  const b = channels(to);
  const out = a.map((v, i) => Math.round(v + ((b[i] ?? v) - v) * amount));
  return '#' + out.map((v) => v.toString(16).padStart(2, '0')).join('');
}

const background = '#F5EFE0';
const foreground = '#2B2B2B';
const accent: string | null = '#B03A2E';

export const theme = {
  colors: {
    background,
    foreground,
    accent,
    grid: mix(foreground, background, 0.78),
  },
  ramp: ' .:-=+*#%@',
  fonts: {
    canvas: '"JetBrains Mono", monospace',
    ui: '"Source Serif 4", Georgia, serif',
  },
  lineHeight: 1.2,
  density: {
    phone: { width: 390, columns: 40 },
    desktop: { width: 1440, columns: 220 },
  },
} as const;

export function styleColor(style: Style): string {
  if (style === 'grid') return theme.colors.grid;
  if (style === 'accent') return theme.colors.accent ?? theme.colors.foreground;
  return theme.colors.foreground;
}

export function themeVariables(): Record<string, string> {
  return {
    '--bg': theme.colors.background,
    '--fg': theme.colors.foreground,
    '--grid': theme.colors.grid,
    '--accent': styleColor('accent'),
    '--font-canvas': theme.fonts.canvas,
    '--font-ui': theme.fonts.ui,
  };
}
