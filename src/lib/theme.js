export function applyThemePreference(themeName, setTheme) {
  if (!themeName || typeof setTheme !== 'function') {
    return;
  }

  setTheme(themeName);

  if (typeof document === 'undefined') {
    return;
  }

  const html = document.documentElement;

  setTimeout(() => {
    if (!html) {
      return;
    }

    html.style.removeProperty('color-scheme');
    html.style.colorScheme = themeName.includes('dark') ? 'dark' : 'light';
  }, 0);
}
