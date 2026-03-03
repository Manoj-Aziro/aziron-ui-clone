import { ThemeProvider as NextThemesProvider } from 'next-themes';
import { useEffect } from 'react';

export function ThemeProvider({ children, ...props }) {
  useEffect(() => {
    const html = document.querySelector('html');

    const theme = window.localStorage.getItem('aziron-ui-theme');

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
