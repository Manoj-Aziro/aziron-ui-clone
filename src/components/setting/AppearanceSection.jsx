import { useState, useEffect } from 'react';
import { Check, Palette } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

// Theme mode options
const THEME_MODES = [
  {
    id: 'light',
    name: 'Light',
    description: 'Clean and bright interface',
    cssClass: 'bg-white text-gray-900',
  },
  {
    id: 'dark',
    name: 'Dark',
    description: 'Easy on the eyes in low light',
    cssClass: 'bg-gray-900 text-gray-100',
  },
  {
    id: 'system',
    name: 'System',
    description: 'Follows your system preference',
    cssClass: 'bg-gradient-to-br from-white via-gray-100 to-gray-900 text-gray-700',
  },
];

export default function AppearanceSection() {
  const { theme, setTheme, systemTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // Prevent hydration mismatch
  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return null;
  }

  const currentTheme = theme === 'system' ? systemTheme : theme;

  const handleThemeChange = (themeId) => {
    setTheme(themeId);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Appearance</h1>
        <p className="text-muted-foreground mt-2">
          Manage your appearance settings and preferences.
        </p>
      </div>

      <Card className="border-border/60 bg-card/80">
        <CardHeader className="pb-6">
          <div className="flex items-center gap-3">
            {/* <div className="p-2 rounded-lg bg-primary/10">
              <Palette className="h-5 w-5 text-primary" />
            </div> */}
            <div>
              <CardTitle className="text-lg">Theme Preferences</CardTitle>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          <div>
            <CardDescription className="text-md">
              Customize how the application looks on your device
            </CardDescription>
            <h3 className="text-sm font-medium mt-2 mb-4">Theme mode</h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {THEME_MODES.map((themeOption) => {
                const isSelected = theme === themeOption.id;

                return (
                  <div
                    key={themeOption.id}
                    className="relative cursor-pointer"
                    onClick={() => handleThemeChange(themeOption.id)}
                  >
                    {/* Theme Preview */}
                    <div
                      className={`
                      relative w-full h-32 rounded-md mb-3 overflow-hidden border-2 transition-all duration-200 hover:shadow-md
                      ${
                        isSelected
                          ? 'border-blue-500 shadow-md ring-blue-500'
                          : 'border-border hover:border-border/80'
                      }
                    `}
                    >
                      {/* Theme mockup interface */}
                      <div
                        className={`
                        w-full h-full flex flex-col items-left justify-center space-y-2 px-2
                        ${
                          themeOption.id === 'light'
                            ? 'bg-white'
                            : themeOption.id === 'dark'
                              ? 'bg-gray-900'
                              : 'bg-gradient-to-br from-white to-gray-900'
                        }
                      `}
                      >
                        <div
                          className={`
                          h-2 w-full rounded-sm
                          ${
                            themeOption.id === 'light'
                              ? 'bg-gray-300'
                              : themeOption.id === 'dark'
                                ? 'bg-gray-600'
                                : 'bg-gray-400'
                          }
                        `}
                        />
                        <div
                          className={`
                          h-2 w-4/5 rounded-sm
                          ${
                            themeOption.id === 'light'
                              ? 'bg-gray-300'
                              : themeOption.id === 'dark'
                                ? 'bg-gray-600'
                                : 'bg-gray-400'
                          }
                        `}
                        />
                      </div>

                      {/* Selection indicator */}
                      {isSelected && (
                        <div className="absolute top-2 right-2">
                          <div className="flex items-center justify-center w-6 h-6 bg-blue-500 rounded-full shadow-lg">
                            <Check className="h-4 w-4 text-white" />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Theme Details */}
                    <div className="space-y-1">
                      <h4
                        className={`font-medium text-sm text-center
                                            ${isSelected && 'text-blue-500'}`}
                      >
                        {themeOption.name}
                      </h4>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
