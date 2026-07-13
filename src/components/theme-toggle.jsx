import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { THEME_VARIANTS } from '@/constants/theme-options';
import { applyThemePreference } from '@/lib/theme';

export function ThemeToggle() {
  const { setTheme } = useTheme();

  function handleThemeChange(theme) {
    applyThemePreference(theme, setTheme);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Toggle theme">
          <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
          <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
          <span className="sr-only">Toggle theme</span>
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end">
        {THEME_VARIANTS.map((variant) => (
          <DropdownMenuItem key={variant.theme} onClick={() => handleThemeChange(variant.theme)}>
            <variant.icon className="mr-2 h-4 w-4" />
            <span>{variant.label}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
