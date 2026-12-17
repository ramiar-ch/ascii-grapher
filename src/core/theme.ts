export type Style = 'fg' | 'accent' | 'grid';
export type Hex = `#${string}`;
export const swatches = ['accent', 'blue', 'teal', 'violet', 'copper', 'pink', 'lime', 'slate'] as const;
type Swatch = typeof swatches[number];
export type CurveColor = Swatch | Hex;
export type Ink = Style | CurveColor | 'label';

function mix(from: string, to: string, amount: number): string {
  const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const a = channels(from);
  const b = channels(to);
  const out = a.map((v, i) => Math.round(v + ((b[i] ?? v) - v) * amount));
  return '#' + out.map((v) => v.toString(16).padStart(2, '0')).join('');
}

function palette(
  name: string, background: Hex, foreground: Hex, label: Hex, colors: Record<Swatch, Hex>,
) {
  return { name, background, foreground, label, grid: mix(foreground, background, 0.78), ...colors };
}

export const themes = {
  paper: palette('Paper', '#F5EFE0', '#2B2B2B', '#675E50', {
    accent: '#B03A2E', blue: '#2355A2', teal: '#006960', violet: '#75449C',
    copper: '#8C5100', pink: '#A21D62', lime: '#52660C', slate: '#48576B',
  }),
  terminal: palette('Terminal', '#08150F', '#B2E8BF', '#80AF91', {
    accent: '#60FA86', blue: '#79A9FF', teal: '#49E4DF', violet: '#C7A1FF',
    copper: '#FFAB65', pink: '#FF83B2', lime: '#D1E665', slate: '#D8E3E0',
  }),
  amber: palette('Amber', '#1B1006', '#FFDDA1', '#C39D72', {
    accent: '#FFB726', blue: '#87BFFF', teal: '#6DDFCE', violet: '#D2A5FF',
    copper: '#FF8961', pink: '#FF93BB', lime: '#C4E679', slate: '#E7DED2',
  }),
  'high-contrast': palette('High Contrast', '#000000', '#FFFFFF', '#FFFFFF', {
    accent: '#FFFF00', blue: '#7DACFF', teal: '#00FFFF', violet: '#E699FF',
    copper: '#FF924D', pink: '#FF79AD', lime: '#81FF4A', slate: '#E4ECFF',
  }),
};

export type ThemeName = keyof typeof themes;

export function parseTheme(value: string | null): ThemeName | undefined {
  const name = value?.trim().toLowerCase().replace(/\s+/g, '-');
  return name && Object.hasOwn(themes, name) ? name as ThemeName : undefined;
}

export function parseHex(value: string): Hex | undefined {
  const digits = value.trim().replace(/^#/, '').toUpperCase();
  if (!/^(?:[0-9A-F]{3}|[0-9A-F]{6})$/.test(digits)) return undefined;
  return `#${digits.length === 3 ? digits.replace(/./g, '$&$&') : digits}`;
}

export function curveColor(color: CurveColor, name: ThemeName): Hex {
  return color.startsWith('#') ? color as Hex : themes[name][color as Swatch];
}

export function contrast(first: Hex, second: Hex): number {
  function luminance(hex: Hex): number {
    const channel = (i: number) => {
      const value = parseInt(hex.slice(i, i + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  }
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export const theme = {
  colors: themes.paper,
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

export function styleColor(ink: Ink, name: ThemeName = 'paper'): string {
  if (ink === 'fg') return themes[name].foreground;
  if (ink === 'grid' || ink === 'label') return themes[name][ink];
  return curveColor(ink, name);
}

export function themeVariables(name: ThemeName = 'paper'): Record<string, string> {
  const colors = themes[name];
  return {
    'color-scheme': name === 'paper' ? 'light' : 'dark',
    '--bg': colors.background,
    '--fg': colors.foreground,
    '--grid': colors.grid,
    '--accent': colors.accent,
    '--font-canvas': theme.fonts.canvas,
    '--font-ui': theme.fonts.ui,
  };
}
