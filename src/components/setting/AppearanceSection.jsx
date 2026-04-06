import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useTranslation } from 'react-i18next';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import {
  DEFAULT_COLOR_ID,
  DEFAULT_MODE_ID,
  THEME_COLOR_MAP,
  THEME_COLORS,
  getThemeForSelection,
} from '@/constants/theme-options';

import { applyThemePreference } from '@/lib/theme';
import { cn } from '@/lib/utils';
import LanguageSelector from './LanguageSelector';

/* -------------------------------- */
/* Tailwind Safe Class Maps         */
/* -------------------------------- */

const BORDER_CLASSES = {
  white: 'border-white',
  black: 'border-black',
};

const BG_CLASSES = {
  white: 'bg-white',
  black: 'bg-black',
};

const TEXT_CLASSES = {
  white: 'text-white',
  black: 'text-black',
};

export default function AppearanceSection() {
  const { theme, setTheme, systemTheme } = useTheme();
  const { t } = useTranslation('settings', { keyPrefix: 'appearance' });

  const [mounted, setMounted] = useState(false);
  const [selectedColor, setSelectedColor] = useState(DEFAULT_COLOR_ID);
  const [selectedMode, setSelectedMode] = useState(DEFAULT_MODE_ID);

  /* -------------------------------- */
  /* Mount Fix for Next Themes        */
  /* -------------------------------- */

  useEffect(() => {
    setMounted(true);
  }, []);

  /* -------------------------------- */
  /* Selected Border Color            */
  /* -------------------------------- */

  const selectedBorder = useMemo(() => {
    if (selectedMode === 'system') {
      return systemTheme === 'dark' ? 'white' : 'black';
    }

    return selectedMode === 'dark' ? 'white' : 'black';
  }, [selectedMode, systemTheme]);

  /* -------------------------------- */
  /* Selected Check Text Color        */
  /* -------------------------------- */

  const selectedText = useMemo(() => {
    if (selectedMode === 'system') {
      return systemTheme === 'dark' ? 'black' : 'white';
    }

    return selectedMode === 'dark' ? 'black' : 'white';
  }, [selectedMode, systemTheme]);

  /* -------------------------------- */
  /* Sync Theme From Next Themes      */
  /* -------------------------------- */

  const syncThemeSelection = useCallback((activeTheme) => {
    if (activeTheme === 'system') {
      setSelectedColor(DEFAULT_COLOR_ID);
      setSelectedMode('system');
      return;
    }

    const [colorId, colorOption] = Object.entries(THEME_COLOR_MAP).find(([, option]) =>
      Object.values(option.modes).includes(activeTheme)
    ) ?? [DEFAULT_COLOR_ID, THEME_COLOR_MAP[DEFAULT_COLOR_ID]];

    const [modeId] = Object.entries(colorOption.modes).find(
      ([, value]) => value === activeTheme
    ) ?? [activeTheme === 'dark' ? 'dark' : DEFAULT_MODE_ID];

    setSelectedColor(colorId);
    setSelectedMode(modeId);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    syncThemeSelection(theme ?? getThemeForSelection(DEFAULT_COLOR_ID, DEFAULT_MODE_ID));
  }, [mounted, theme, systemTheme, syncThemeSelection]);

  /* -------------------------------- */
  /* Update Theme                     */
  /* -------------------------------- */

  const updateTheme = useCallback(
    (colorId, modeId) => {
      if (modeId === 'system') {
        setTheme('system');

        if (typeof document !== 'undefined') {
          const html = document.documentElement;
          const resolvedScheme = systemTheme === 'dark' ? 'dark' : 'light';

          setTimeout(() => {
            html.style.removeProperty('color-scheme');
            html.style.colorScheme = resolvedScheme;
          }, 0);
        }

        return;
      }

      const nextTheme = getThemeForSelection(colorId, modeId);

      if (nextTheme) {
        applyThemePreference(nextTheme, setTheme);
      }
    },
    [setTheme, systemTheme]
  );

  /* -------------------------------- */
  /* Color Select                     */
  /* -------------------------------- */

  const handleColorSelect = (colorId) => {
    if (colorId === selectedColor) return;

    setSelectedColor(colorId);
    updateTheme(colorId, selectedMode);
  };

  /* -------------------------------- */
  /* Mode Select                      */
  /* -------------------------------- */

  const handleModeSelect = (modeId) => {
    if (modeId === selectedMode) return;

    setSelectedMode(modeId);
    updateTheme(selectedColor, modeId);
  };

  if (!mounted) return null;

  const THEME_MODES = [
    {
      id: 'light',
      name: t('themeLight', 'Light'),
      description: 'Bright backgrounds and crisp surfaces.',
      preview: {
        background: 'bg-white',
        barPrimary: 'bg-slate-200',
        barSecondary: 'bg-slate-100',
      },
    },
    {
      id: 'dark',
      name: t('themeDark', 'Dark'),
      description: 'Low-light friendly, high-contrast UI.',
      preview: {
        background: 'bg-slate-900',
        barPrimary: 'bg-slate-700',
        barSecondary: 'bg-slate-600',
      },
    },
    {
      id: 'system',
      name: t('themeSystem', 'System'),
      description: 'Match your device preference automatically.',
      preview: {
        background: 'bg-gradient-to-br from-white via-slate-400 to-slate-900',
        barPrimary: 'bg-white/70',
        barSecondary: 'bg-white/70',
      },
    },
  ];

  // Use comma-separated env for disabled features
  const disabledFeatures = (import.meta.env.VITE_DISABLE_FEATURE || '')
    .split(',')
    .map((f) => f.trim())
    .filter(Boolean);
  const showLanguageSelector = !disabledFeatures.includes('multi-language');

  return (
    <div className="space-y-6">
      <Card className="border-secondary bg-card hover:bg-card shadow-none hover:shadow-none md:min-h-[calc(100vh-100px)]">
        <CardHeader className="py-4 border-b border-secondary space-y-0 hidden md:flex">
          <CardTitle className="text-lg text-foreground font-medium">{t('title')}</CardTitle>
          <CardDescription className="text-secondary-foreground">
            {t('description')}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-8 pt-4 md:max-h-[calc(100vh-200px)] overflow-y-auto">
          {/* ---------------- Language Selector ---------------- */}
          {showLanguageSelector && <LanguageSelector />}

          {/* ---------------- Theme Colors ---------------- */}

          <div className="space-y-4">
            <h3 className="text-base font-semibold text-foreground">
              {t('themeColor', 'Theme Color')}
            </h3>

            <div className="flex flex-wrap gap-4">
              {THEME_COLORS.map((color) => {
                const isSelected = color.id === selectedColor;

                return (
                  <button
                    key={color.id}
                    type="button"
                    className={cn(
                      'flex w-7 flex-col items-center gap-2 text-center',
                      isSelected ? 'text-primary' : 'text-muted-foreground'
                    )}
                    onClick={() => handleColorSelect(color.id)}
                  >
                    <span
                      className={cn(
                        'relative inline-flex h-9 w-9 items-center justify-center rounded-full border-2 transition-shadow',
                        isSelected
                          ? `${BORDER_CLASSES[selectedBorder]} shadow shadow-primary/30`
                          : 'border-transparent'
                      )}
                    >
                      <span
                        className="h-7 w-7 rounded-full"
                        style={{ backgroundColor: color.swatch }}
                      />

                      {isSelected && (
                        <span
                          className={cn(
                            'absolute -right-1 -top-1 inline-flex h-3 w-3 items-center justify-center rounded-full',
                            BG_CLASSES[selectedBorder],
                            TEXT_CLASSES[selectedText]
                          )}
                        >
                          <Check className="h-2 w-2" />
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ---------------- Theme Mode ---------------- */}

          <div className="space-y-4">
            <h3 className="text-xl font-medium text-foreground">{t('themeMode', 'Theme Mode')}</h3>

            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3">
              {THEME_MODES.map((mode) => {
                const isSelected = selectedMode === mode.id;

                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => handleModeSelect(mode.id)}
                    className={cn(
                      'group text-left',
                      isSelected ? 'text-primary' : 'text-foreground'
                    )}
                  >
                    <div
                      className={cn(
                        'relative mb-3 h-32 w-full overflow-hidden rounded-xl border-2 transition-all duration-200',
                        isSelected
                          ? `${BORDER_CLASSES[selectedBorder]} shadow-lg shadow-primary/20`
                          : 'border-border group-hover:border-foreground/40'
                      )}
                    >
                      <div
                        className={cn(
                          'flex h-full w-full flex-col justify-center gap-3 px-4',
                          mode.preview.background
                        )}
                      >
                        <span className={cn('h-3 w-full rounded-md', mode.preview.barPrimary)} />
                        <span className={cn('h-3 w-3/4 rounded-md', mode.preview.barSecondary)} />
                      </div>

                      {isSelected && (
                        <span className="absolute right-3 top-3 inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Check className="h-4 w-4" />
                        </span>
                      )}
                    </div>

                    <p className="font-medium text-center text-foreground">{mode.name}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
