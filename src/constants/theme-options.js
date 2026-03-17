import { Moon, Sun } from 'lucide-react';

export const DEFAULT_COLOR_ID = 'default';
export const DEFAULT_MODE_ID = 'light';

export const THEME_COLORS = [
  {
    id: 'default',
    name: 'Aurora',
    swatch: '#2563EB',
    modes: {
      light: 'light',
      dark: 'dark',
    },
  },
  {
    id: 'graphite',
    name: 'Graphite',
    swatch: '#606060',
    modes: {
      light: 'graphite',
      dark: 'graphite-dark',
    },
  },
  {
    id: 'orange',
    name: 'Orange',
    swatch: '#F59E0B',
    modes: {
      light: 'orange',
      dark: 'orange-dark',
    },
  },
  {
    id: 'amethyst',
    name: 'Amethyst',
    swatch: '#8A79AB',
    modes: {
      light: 'amethyst',
      dark: 'amethyst-dark',
    },
  },
];

export const THEME_COLOR_MAP = THEME_COLORS.reduce((acc, option) => {
  acc[option.id] = option;
  return acc;
}, {});

export const THEME_MODES = [
  {
    id: 'light',
    name: 'Light',
    description: 'Bright backgrounds and crisp surfaces.',
    preview: {
      background: 'bg-white',
      barPrimary: 'bg-slate-200',
      barSecondary: 'bg-slate-100',
    },
  },
  {
    id: 'dark',
    name: 'Dark',
    description: 'Low-light friendly, high-contrast UI.',
    preview: {
      background: 'bg-slate-900',
      barPrimary: 'bg-slate-700',
      barSecondary: 'bg-slate-600',
    },
  },
  {
    id: 'system',
    name: 'System',
    description: 'Match your device preference automatically.',
    preview: {
      background: 'bg-gradient-to-br from-white via-slate-400 to-slate-900',
      barPrimary: 'bg-white/70',
      barSecondary: 'bg-white/70',
    },
  },
];

const DEFAULT_LABELS = {
  light: 'Light',
  dark: 'Dark',
};

export const THEME_VARIANTS = THEME_COLORS.flatMap((color) =>
  Object.entries(color.modes).map(([mode, themeName]) => {
    const isDark = mode === 'dark';
    const icon = isDark ? Moon : Sun;
    const label =
      color.id === DEFAULT_COLOR_ID
        ? (DEFAULT_LABELS[mode] ?? color.name)
        : `${color.name}${isDark ? ' Dark' : ''}`;

    return {
      theme: themeName,
      colorId: color.id,
      mode,
      icon,
      label,
    };
  })
);

export function getThemeForSelection(colorId, modeId) {
  const colorOption = THEME_COLOR_MAP[colorId] ?? THEME_COLOR_MAP[DEFAULT_COLOR_ID];

  return colorOption?.modes[modeId] ?? colorOption?.modes[DEFAULT_MODE_ID];
}
