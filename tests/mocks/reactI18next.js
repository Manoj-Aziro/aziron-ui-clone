export function buildUseTranslationMock(dictionary = {}) {
  return (_namespace) => ({
    t: (key, options = {}) => dictionary[key] ?? options.defaultValue ?? key,
    i18n: { language: 'en', changeLanguage: () => Promise.resolve() },
  });
}
