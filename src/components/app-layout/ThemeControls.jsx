import React, { useCallback } from 'react';
import { Sun, Moon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from 'next-themes';
import { THEME_COLORS, DEFAULT_COLOR_ID, getThemeForSelection } from '@/constants/theme-options';
import { applyThemePreference } from '@/lib/theme';
import { cn } from '@/lib/utils';

function findColorForTheme(theme) {
  const match = THEME_COLORS.find((c) => Object.values(c.modes).includes(theme));
  return match ? match.id : DEFAULT_COLOR_ID;
}

export default function ThemeControls({ className = '' }) {
  const { theme, setTheme, systemTheme } = useTheme();

  const effectiveMode = React.useMemo(() => {
    if (theme === 'system') return systemTheme === 'dark' ? 'dark' : 'light';

    // if theme string ends with -dark or equals 'dark'
    if (theme && (theme === 'dark' || theme.endsWith('-dark'))) return 'dark';

    return 'light';
  }, [theme, systemTheme]);

  const currentColor = React.useMemo(() => findColorForTheme(theme), [theme]);

  const toggleMode = useCallback(() => {
    const nextMode = effectiveMode === 'dark' ? 'light' : 'dark';
    const nextTheme = getThemeForSelection(currentColor || DEFAULT_COLOR_ID, nextMode);
    applyThemePreference(nextTheme, setTheme);
  }, [effectiveMode, currentColor, setTheme]);

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <Button
        variant="ghost"
        size="icon"
        className="h-9 w-9 rounded-full"
        aria-label={effectiveMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        title={effectiveMode === 'dark' ? 'Dark mode' : 'Light mode'}
        onClick={toggleMode}
      >
        {effectiveMode === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
      </Button>
    </div>
  );
}
