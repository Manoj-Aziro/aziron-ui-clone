import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  i18n: {
    use: vi.fn().mockReturnThis(),
    init: vi.fn().mockReturnThis(),
  },
  languageDetector: { name: 'LanguageDetectorMock' },
  initReactI18next: { type: '3rdParty', name: 'initReactI18nextMock' },
}));

vi.mock('i18next', () => ({
  default: mocks.i18n,
}));

vi.mock('i18next-browser-languagedetector', () => ({
  default: mocks.languageDetector,
}));

vi.mock('react-i18next', () => ({
  initReactI18next: mocks.initReactI18next,
}));

vi.mock('../resources/en', () => ({
  default: {
    common: { hello: 'hello' },
    navigation: { home: 'Home' },
  },
}));

vi.mock('../resources/ja', () => ({
  default: {
    common: { hello: 'こんにちは' },
    navigation: { home: 'ホーム' },
  },
}));

import i18n from '../config';

describe('i18n config', () => {
  it('chains plugins and initializes i18next with expected options', () => {
    expect(i18n).toBe(mocks.i18n);
    expect(mocks.i18n.use).toHaveBeenNthCalledWith(1, mocks.languageDetector);
    expect(mocks.i18n.use).toHaveBeenNthCalledWith(2, mocks.initReactI18next);

    expect(mocks.i18n.init).toHaveBeenCalledTimes(1);
    expect(mocks.i18n.init).toHaveBeenCalledWith(
      expect.objectContaining({
        resources: {
          en: {
            common: { hello: 'hello' },
            navigation: { home: 'Home' },
          },
          ja: {
            common: { hello: 'こんにちは' },
            navigation: { home: 'ホーム' },
          },
        },
        fallbackLng: 'en',
        defaultNS: 'common',
        ns: ['common', 'navigation'],
        detection: {
          order: ['localStorage', 'navigator'],
          caches: ['localStorage'],
          lookupLocalStorage: 'aziron_language',
        },
        interpolation: {
          escapeValue: false,
        },
        react: {
          useSuspense: true,
        },
        debug: import.meta.env.DEV,
      })
    );
  });
});
