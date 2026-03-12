import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookText, Headset, GraduationCap } from 'lucide-react';
import { useTheme } from 'next-themes';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import {
  DEFAULT_COLOR_ID,
  DEFAULT_MODE_ID,
  THEME_COLOR_MAP,
  getThemeForSelection,
} from '@/constants/theme-options';

import { applyThemePreference } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { Button } from '../ui/button';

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

export default function SupportSection() {
  const { theme, setTheme, systemTheme } = useTheme();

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

  const supportCards = [
    {
      icon: BookText,
      title: 'Documentation',
      description: 'Learn how to make the most of Aziron with our comprehensive guides',
      btn: 'Browse Docs',
    },
    {
      icon: GraduationCap,
      title: 'Tutorials',
      description: 'Step-by-step video tutorials to help you get started quickly',
      btn: 'Watch Now',
    },
    {
      icon: Headset,
      title: 'Support',
      description: 'Get help from our 24/7 support team whenever you need it',
      btn: 'Contact Us',
    },
  ];

  if (!mounted) return null;

  return (
    <div className="space-y-6">
      <Card className="border-border/60 bg-card hover:bg-card min-h-[calc(100vh-14vh)] overflow-y-auto">
        <CardHeader className="pb-2">
          <div className="flex items-center gap-3">
            <CardTitle className="text-lg">Support</CardTitle>
          </div>
        </CardHeader>

        <CardContent className="space-y-8">
          <div className="space-y-4">
            <CardDescription className="text-md text-secondary-foreground">
              Manage your support settings and preferences.
            </CardDescription>
          </div>

          {/* ---------------- display card ---------------- */}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 justify-start 2xl:grid-cols-5 2xl:justify-start">
            {supportCards.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Card
                  key={idx}
                  className="border border-border pt-6 px-6 space-y-4 hover:bg-card/5 max-w-sm mx-auto"
                >
                  <CardHeader className="space-y-2 p-0">
                    <Icon className="text-primary my-6 ml-2" size={34} />
                    <CardTitle className="text-md font-semibold">{item.title}</CardTitle>
                    <CardDescription className="text-muted-foreground text-sm">
                      {item.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-0 px-0">
                    <Button variant="az-none" className="px-0 text-primary">
                      {item.btn} <ArrowRight className="inline-block" />
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
