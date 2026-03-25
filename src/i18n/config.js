import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

// Modular resource bundles
import enResources from './resources/en';
import jaResources from './resources/ja';

const resources = { en: enResources, ja: jaResources };

// Initialize i18next
i18n
  .use(LanguageDetector) // Detects user language
  .use(initReactI18next) // Passes i18n instance to react-i18next
  .init({
    resources,

    // Default language
    fallbackLng: 'en',

    // Default namespace
    defaultNS: 'common',

    // Available namespaces - derive from resources.en keys
    ns: Object.keys(resources.en),

    // Language detection options
    detection: {
      // Order of language detection methods
      order: ['localStorage', 'navigator'],

      // Cache user language preference
      caches: ['localStorage'],

      // LocalStorage key for language preference
      lookupLocalStorage: 'aziron_language',
    },

    // Interpolation options
    interpolation: {
      escapeValue: false, // React already escapes values
    },

    // React specific options
    react: {
      useSuspense: true, // Use React Suspense for async loading
    },

    // Debug mode (disable in production)
    debug: import.meta.env.DEV,
  });

export default i18n;
