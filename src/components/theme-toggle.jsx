import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';

const THEMES = [
  {
    name: 'light',
    icon: Sun,
    label: 'Light',
  },
  {
    name: 'dark',
    icon: Moon,
    label: 'Dark',
  },
  {
    name: 'graphite',
    icon: Sun,
    label: 'Graphite',
  },
  {
    name: 'graphite-dark',
    icon: Moon,
    label: 'Graphite Dark',
  },
  {
    name: 'orange',
    icon: Sun,
    label: 'Orange',
  },
  {
    name: 'orange-dark',
    icon: Moon,
    label: 'Orange Dark',
  },
  {
    name: 'amethyst',
    icon: Sun,
    label: 'Amethyst',
  },
  {
    name: 'amethyst-dark',
    icon: Moon,
    label: 'Amethyst Dark',
  },
  // {
  //   name: 'system',
  //   icon: Laptop,
  //   label: 'System',
  // },
];

export function ThemeToggle() {
  const { setTheme } = useTheme();

  function handleThemeChange(theme) {
    const html = document.querySelector('html');
    setTheme(theme);

    // setTheme not letting color-scheme update, hence setTimeout
    setTimeout(() => {
      html.style.removeProperty('color-scheme');
      html.style.colorScheme = theme.includes('dark') ? 'dark' : 'light';
    }, 0);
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
        {THEMES.map((theme) => (
          <DropdownMenuItem key={theme.name} onClick={() => handleThemeChange(theme.name)}>
            <theme.icon className="mr-2 h-4 w-4" />
            <span>{theme.label}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
