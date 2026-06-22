import { ThemeProvider as NextThemesProvider } from 'next-themes';
import { useEffect } from 'react';
import { THEME_STORAGE_KEY } from '@/constants';

export function ThemeProvider({ children, ...props }) {
  useEffect(() => {
    const html = document.querySelector('html');

    const theme = window.localStorage.getItem(THEME_STORAGE_KEY);

    if (theme?.includes('dark')) {
      html.style.colorScheme = 'dark';
    }
  }, []);

  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
