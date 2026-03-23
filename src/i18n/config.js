import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

// Import translation files
import enCommon from './locales/en/common.json';
import enNavigation from './locales/en/navigation.json';
import enSettings from './locales/en/settings.json';
import enAuth from './locales/en/auth.json';
import enDashboard from './locales/en/dashboard.json';
import enAgents from './locales/en/agents.json';
import enFlows from './locales/en/flows.json';
import enKnowledgeHub from './locales/en/knowledgeHub.json';
import enInvoices from './locales/en/invoices.json';

import jaCommon from './locales/ja/common.json';
import jaNavigation from './locales/ja/navigation.json';
import jaSettings from './locales/ja/settings.json';
import jaAuth from './locales/ja/auth.json';
import jaDashboard from './locales/ja/dashboard.json';
import jaAgents from './locales/ja/agents.json';
import jaFlows from './locales/ja/flows.json';
import jaKnowledgeHub from './locales/ja/knowledgeHub.json';
import jaInvoices from './locales/ja/invoices.json';

// Language resources configuration
const resources = {
  en: {
    common: enCommon,
    navigation: enNavigation,
    settings: enSettings,
    auth: enAuth,
    dashboard: enDashboard,
    agents: enAgents,
    flows: enFlows,
    knowledgeHub: enKnowledgeHub,
    invoices: enInvoices,
  },
  ja: {
    common: jaCommon,
    navigation: jaNavigation,
    settings: jaSettings,
    auth: jaAuth,
    dashboard: jaDashboard,
    agents: jaAgents,
    flows: jaFlows,
    knowledgeHub: jaKnowledgeHub,
    invoices: jaInvoices,
  },
};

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

    // Available namespaces
    ns: [
      'common',
      'navigation',
      'settings',
      'auth',
      'dashboard',
      'agents',
      'flows',
      'knowledgeHub',
      'invoices',
    ],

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
