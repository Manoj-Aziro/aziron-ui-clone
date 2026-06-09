import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookText, Headset, GraduationCap } from 'lucide-react';
import { useTheme } from 'next-themes';

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

import {
  DEFAULT_COLOR_ID,
  DEFAULT_MODE_ID,
  THEME_COLOR_MAP,
  getThemeForSelection,
} from '@/constants/theme-options';

import { applyThemePreference } from '@/lib/theme';
import { Button } from '../ui/button';
import { useTranslation } from 'react-i18next';

export default function SupportSection() {
  const { theme, setTheme, systemTheme } = useTheme();

  const [mounted, setMounted] = useState(false);
  const [selectedColor, setSelectedColor] = useState(DEFAULT_COLOR_ID);
  const [selectedMode, setSelectedMode] = useState(DEFAULT_MODE_ID);
  const { t } = useTranslation('settings', { keyPrefix: 'support' });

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
      title: t('cards.documentation.title', 'Documentation'),
      description: t(
        'cards.documentation.description',
        'Learn how to make the most of Aziron with our comprehensive guides'
      ),
      btn: t('cards.documentation.footerBtn', 'Browse Docs'),
    },
    {
      icon: GraduationCap,
      title: t('cards.tutorials.title', 'Tutorials'),
      description: t(
        'cards.tutorials.description',
        'Step-by-step video tutorials to help you get started quickly'
      ),
      btn: t('cards.tutorials.footerBtn', 'Watch Now'),
    },
    {
      icon: Headset,
      title: t('cards.support.title', 'Support'),
      description: t(
        'cards.support.description',
        'Get help from our 24/7 support team whenever you need it'
      ),
      btn: t('cards.support.footerBtn', 'Contact Us'),
      url: 'https://teams.microsoft.com/l/channel/19%3Ar1LqoCg5VAqUsV02yJKWDLrOrLDkQYb0S96OjSE3Xss1%40thread.tacv2/aziron?groupId=fbf0b784-f2bf-4e69-882a-a4b9b3159453&tenantId=0540b69a-7ff8-497e-a99c-045243c2b269',
    },
  ];

  if (!mounted) return null;

  return (
    <div className="space-y-6">
      <Card className="border-none md:border-secondary bg-card hover:bg-card shadow-none hover:shadow-none md:min-h-[calc(100vh-100px)]">
        <CardHeader className="py-4 border-b border-secondary space-y-0 hidden md:flex">
          <CardTitle className="text-lg text-foreground font-medium">
            {t('title', 'Support')}
          </CardTitle>
          <CardDescription className="text-secondary-foreground">
            {t('description', 'Manage your support settings and preferences.')}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4 pt-4">
          {/* ---------------- display card ---------------- */}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 justify-start 2xl:grid-cols-3 2xl:justify-start">
            {supportCards.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Card
                  key={idx}
                  className="border border-border pt-6 px-6 space-y-4 hover:bg-card/5 max-w-sm mx-auto flex flex-col justify-between"
                >
                  <Icon className="text-primary my-6 ml-2" size={34} />
                  <CardHeader className="space-y-2 p-0">
                    <CardTitle className="text-md font-semibold">{item.title}</CardTitle>
                    <CardDescription className="text-muted-foreground text-sm">
                      {item.description}
                    </CardDescription>
                  </CardHeader>
                  <CardFooter className="pt-0 px-0">
                    <Button
                      variant="az-none"
                      className="px-0 text-primary"
                      onClick={() =>
                        item.url && window.open(item.url, '_blank', 'noopener,noreferrer')
                      }
                    >
                      {item.btn} <ArrowRight className="inline-block" />
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
