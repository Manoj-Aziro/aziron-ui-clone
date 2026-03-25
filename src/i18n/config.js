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
import enAgentWizard from './locales/en/agent-wizard.json';
import enAgentWizardFields from './locales/en/agent-wizard-fields.json';
import enAgentWizardSummary from './locales/en/agent-wizard-summary.json';
import enAgentValidation from './locales/en/agent-validation.json';
import enAgentChat from './locales/en/agent-chat.json';
import enFlows from './locales/en/flows.json';
import enKnowledgeHub from './locales/en/knowledgeHub.json';
import enWorkspace from './locales/en/workspace.json';
import enLogs from './locales/en/logs.json';
import enVaults from './locales/en/vaults.json';
import enVaultDialog from './locales/en/vault-dialog.json';
import enInvoiceDashboard from './locales/en/invoice-dashboard.json';
import enInvoiceList from './locales/en/invoice-list.json';
import enInvoiceDetail from './locales/en/invoice-detail.json';
import enInvoiceForm from './locales/en/invoice-form.json';
import enInvoiceCustomers from './locales/en/invoice-customers.json';
import enInvoiceProjects from './locales/en/invoice-projects.json';
import enInvoicePayments from './locales/en/invoice-payments.json';
import enInvoiceReports from './locales/en/invoice-reports.json';
import enInvoiceCurrencyRates from './locales/en/invoice-currency-rates.json';
import enInvoiceAdvancePayments from './locales/en/invoice-advance-payments.json';
import enInvoiceCommon from './locales/en/invoice-common.json';

import jaCommon from './locales/ja/common.json';
import jaNavigation from './locales/ja/navigation.json';
import jaSettings from './locales/ja/settings.json';
import jaAuth from './locales/ja/auth.json';
import jaDashboard from './locales/ja/dashboard.json';
import jaAgents from './locales/ja/agents.json';
import jaAgentWizard from './locales/ja/agent-wizard.json';
import jaAgentWizardFields from './locales/ja/agent-wizard-fields.json';
import jaAgentWizardSummary from './locales/ja/agent-wizard-summary.json';
import jaAgentValidation from './locales/ja/agent-validation.json';
import jaAgentChat from './locales/ja/agent-chat.json';
import jaFlows from './locales/ja/flows.json';
import jaKnowledgeHub from './locales/ja/knowledgeHub.json';
import jaWorkspace from './locales/ja/workspace.json';
import jaLogs from './locales/ja/logs.json';
import jaVaults from './locales/ja/vaults.json';
import jaVaultDialog from './locales/ja/vault-dialog.json';
import jaInvoiceDashboard from './locales/ja/invoice-dashboard.json';
import jaInvoiceList from './locales/ja/invoice-list.json';
import jaInvoiceDetail from './locales/ja/invoice-detail.json';
import jaInvoiceForm from './locales/ja/invoice-form.json';
import jaInvoiceCustomers from './locales/ja/invoice-customers.json';
import jaInvoiceProjects from './locales/ja/invoice-projects.json';
import jaInvoicePayments from './locales/ja/invoice-payments.json';
import jaInvoiceReports from './locales/ja/invoice-reports.json';
import jaInvoiceCurrencyRates from './locales/ja/invoice-currency-rates.json';
import jaInvoiceAdvancePayments from './locales/ja/invoice-advance-payments.json';
import jaInvoiceCommon from './locales/ja/invoice-common.json';
import jaConnection from './locales/ja/connection.json';

// Language resources configuration
const resources = {
  en: {
    common: enCommon,
    navigation: enNavigation,
    settings: enSettings,
    auth: enAuth,
    dashboard: enDashboard,
    agents: enAgents,
    'agent-wizard': enAgentWizard,
    'agent-wizard-fields': enAgentWizardFields,
    'agent-wizard-summary': enAgentWizardSummary,
    'agent-validation': enAgentValidation,
    'agent-chat': enAgentChat,
    flows: enFlows,
    knowledgeHub: enKnowledgeHub,
    workspace: enWorkspace,
    logs: enLogs,
    vaults: enVaults,
    'vault-dialog': enVaultDialog,
    'invoice-dashboard': enInvoiceDashboard,
    'invoice-list': enInvoiceList,
    'invoice-detail': enInvoiceDetail,
    'invoice-form': enInvoiceForm,
    'invoice-customers': enInvoiceCustomers,
    'invoice-projects': enInvoiceProjects,
    'invoice-payments': enInvoicePayments,
    'invoice-reports': enInvoiceReports,
    'invoice-currency-rates': enInvoiceCurrencyRates,
    'invoice-advance-payments': enInvoiceAdvancePayments,
    'invoice-common': enInvoiceCommon,
  },
  ja: {
    common: jaCommon,
    navigation: jaNavigation,
    settings: jaSettings,
    auth: jaAuth,
    dashboard: jaDashboard,
    agents: jaAgents,
    'agent-wizard': jaAgentWizard,
    'agent-wizard-fields': jaAgentWizardFields,
    'agent-wizard-summary': jaAgentWizardSummary,
    'agent-validation': jaAgentValidation,
    'agent-chat': jaAgentChat,
    flows: jaFlows,
    knowledgeHub: jaKnowledgeHub,
    workspace: jaWorkspace,
    logs: jaLogs,
    vaults: jaVaults,
    'vault-dialog': jaVaultDialog,
    'invoice-dashboard': jaInvoiceDashboard,
    'invoice-list': jaInvoiceList,
    'invoice-detail': jaInvoiceDetail,
    'invoice-form': jaInvoiceForm,
    'invoice-customers': jaInvoiceCustomers,
    'invoice-projects': jaInvoiceProjects,
    'invoice-payments': jaInvoicePayments,
    'invoice-reports': jaInvoiceReports,
    'invoice-currency-rates': jaInvoiceCurrencyRates,
    'invoice-advance-payments': jaInvoiceAdvancePayments,
    'invoice-common': jaInvoiceCommon,
    'connection': jaConnection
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
      'agent-wizard',
      'agent-wizard-fields',
      'agent-wizard-summary',
      'agent-validation',
      'agent-chat',
      'flows',
      'knowledgeHub',
      'workspace',
      'logs',
      'vaults',
      'vault-dialog',
      'invoice-dashboard',
      'invoice-list',
      'invoice-detail',
      'invoice-form',
      'invoice-customers',
      'invoice-projects',
      'invoice-payments',
      'invoice-reports',
      'invoice-currency-rates',
      'invoice-advance-payments',
      'invoice-common',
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
