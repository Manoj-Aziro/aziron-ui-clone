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

export const LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇺🇸' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', flag: '🇯🇵' },
];

export const THEME_COLOR_MAP = THEME_COLORS.reduce((acc, option) => {
  acc[option.id] = option;
  return acc;
}, {});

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
