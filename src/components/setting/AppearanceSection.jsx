import { useCallback, useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DEFAULT_COLOR_ID,
  DEFAULT_MODE_ID,
  THEME_COLOR_MAP,
  THEME_COLORS,
  THEME_MODES,
  getThemeForSelection,
} from '@/constants/theme-options';
import { applyThemePreference } from '@/lib/theme';
import { cn } from '@/lib/utils';

export default function AppearanceSection() {
  // Helper to get correct border color for selected mode
  const getSelectedBorder = () => {
    if (selectedMode === 'system') {
      if (systemTheme === 'dark') return 'white';
      return 'black';
    }
    if (selectedMode === 'dark') return 'white';
    return 'black';
  };

  const getSelectedText = () => {
    if (selectedMode === 'system') {
      if (systemTheme === 'dark') return 'black';
      return 'white';
    }
    if (selectedMode === 'dark') return 'black';
    return 'white';
  };

  const { theme, setTheme, systemTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [selectedColor, setSelectedColor] = useState(DEFAULT_COLOR_ID);
  const [selectedMode, setSelectedMode] = useState(DEFAULT_MODE_ID);
  console.log(getSelectedText());

  useEffect(() => {
    setMounted(true);
  }, []);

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
    if (!mounted) {
      return;
    }

    syncThemeSelection(theme ?? getThemeForSelection(DEFAULT_COLOR_ID, DEFAULT_MODE_ID));
  }, [mounted, syncThemeSelection, systemTheme, theme]);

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

  const handleColorSelect = (colorId) => {
    if (colorId === selectedColor) {
      return;
    }

    setSelectedColor(colorId);
    updateTheme(colorId, selectedMode);
  };

  const handleModeSelect = (modeId) => {
    if (modeId === selectedMode) {
      return;
    }

    setSelectedMode(modeId);
    updateTheme(selectedColor, modeId);
  };

  if (!mounted) {
    return null;
  }

  return (
    <div className="space-y-6">
      <Card className="border-border/60 bg-card hover:bg-card min-h-[calc(100vh-14vh)] overflow-y-auto">
        <CardHeader className="pb-2">
          <div className="flex items-center gap-3">
            <CardTitle className="text-lg">Appearance</CardTitle>
          </div>
        </CardHeader>

        <CardContent className="space-y-8">
          <div className="space-y-4">
            <CardDescription className="text-md text-secondary-foreground">
              Manage your appearance settings and preferences.
            </CardDescription>
            <div>
              <h3 className="text-base font-semibold">Theme Color</h3>
            </div>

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
                          ? `border-${getSelectedBorder()} shadow shadow-primary/30`
                          : 'border-transparent'
                      )}
                    >
                      <span
                        className="h-7 w-7 rounded-full"
                        style={{ backgroundColor: color.swatch }}
                      />
                      {isSelected && (
                        <span
                          className={`absolute -right-1 -top-1 inline-flex h-4 w-4  items-center justify-center rounded-full bg-${getSelectedBorder()} text-${getSelectedText()}`}
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </span>
                    {/* <div>
                      <p className="text-sm font-medium">{color.name}</p>
                      <p className="text-[12px] text-muted-foreground">{color.description}</p>
                    </div> */}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold">Theme Mode</h3>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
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
                          ? `${getSelectedBorder()} shadow-lg shadow-primary/20`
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
                    <div className="space-y-1">
                      <p className="font-medium text-center">{mode.name}</p>
                      {/* <p className="text-sm text-muted-foreground">{mode.description}</p> */}
                    </div>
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
