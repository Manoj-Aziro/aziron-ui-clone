import { describe, expect, it } from 'vitest';

import enAgentChat from '../../locales/en/agent/agent-chat.json';
import enAgentValidation from '../../locales/en/agent/agent-validation.json';
import enAgentWizardFields from '../../locales/en/agent/agent-wizard-fields.json';
import enAgentWizardSummary from '../../locales/en/agent/agent-wizard-summary.json';
import enAgentWizard from '../../locales/en/agent/agent-wizard.json';
import enAgents from '../../locales/en/agent/agents.json';
import enAuth from '../../locales/en/auth.json';
import enCommon from '../../locales/en/core/common.json';
import enFlows from '../../locales/en/flows.json';
import enKnowledgeHub from '../../locales/en/features/knowledgeHub.json';
import enInvoiceAdvancePayments from '../../locales/en/invoice-advance-payments.json';
import enInvoiceCommon from '../../locales/en/invoice-common.json';
import enInvoiceCurrencyRates from '../../locales/en/invoice/invoice-currency-rates.json';
import enInvoiceCustomers from '../../locales/en/invoice-customers.json';
import enInvoiceDetail from '../../locales/en/invoice-detail.json';
import enInvoiceForm from '../../locales/en/invoice-form.json';
import enInvoicePayments from '../../locales/en/invoice/invoice-payments.json';
import enInvoiceProjects from '../../locales/en/invoice-projects.json';
import enInvoiceDashboard from '../../locales/en/invoice/invoice-dashboard.json';
import enInvoiceList from '../../locales/en/invoice/invoice-list.json';
import enInvoiceUsers from '../../locales/en/invoice-users.json';
import enInvoiceCreditNotes from '../../locales/en/invoice/invoice-credit-notes.json';
import enLogs from '../../locales/en/logs.json';
import enNotifications from '../../locales/en/features/notifications.json';
import enDashboard from '../../locales/en/platform/dashboard.json';
import enSettings from '../../locales/en/settings.json';
import enNavigation from '../../locales/en/ui/navigation.json';
import enVaultDialog from '../../locales/en/vault-dialog.json';
import enVaults from '../../locales/en/vaults.json';
import enWorkspace from '../../locales/en/workspace.json';
import { enInvoiceReportsBundle } from '../../invoiceReportsBundle';
import enResources from '../en';

describe('enResources', () => {
  it('exposes all expected namespaces and locale objects', () => {
    expect(Object.keys(enResources).sort()).toEqual(
      [
        'agent-chat',
        'agent-validation',
        'agent-wizard',
        'agent-wizard-fields',
        'agent-wizard-summary',
        'agents',
        'auth',
        'common',
        'dashboard',
        'flows',
        'invoice-advance-payments',
        'invoice-common',
        'invoice-currency-rates',
        'invoice-customers',
        'invoice-dashboard',
        'invoice-detail',
        'invoice-form',
        'invoice-list',
        'invoice-credit-notes',
        'invoice-payments',
        'invoice-projects',
        'invoice-reports',
        'invoice-users',
        'knowledgeHub',
        'logs',
        'marketplace',
        'navigation',
        'notifications',
        'settings',
        'skills',
        'vault-dialog',
        'vaults',
        'workspace',
      ].sort()
    );

    expect(enResources.common).toBe(enCommon);
    expect(enResources.navigation).toBe(enNavigation);
    expect(enResources.settings).toBe(enSettings);
    expect(enResources.auth).toBe(enAuth);
    expect(enResources.dashboard).toBe(enDashboard);
    expect(enResources.agents).toBe(enAgents);
    expect(enResources['agent-wizard']).toBe(enAgentWizard);
    expect(enResources['agent-wizard-fields']).toBe(enAgentWizardFields);
    expect(enResources['agent-wizard-summary']).toBe(enAgentWizardSummary);
    expect(enResources['agent-validation']).toBe(enAgentValidation);
    expect(enResources['agent-chat']).toBe(enAgentChat);
    expect(enResources.flows).toBe(enFlows);
    expect(enResources.knowledgeHub).toBe(enKnowledgeHub);
    expect(enResources.notifications).toBe(enNotifications);
    expect(enResources.workspace).toBe(enWorkspace);
    expect(enResources.logs).toBe(enLogs);
    expect(enResources.vaults).toBe(enVaults);
    expect(enResources['vault-dialog']).toBe(enVaultDialog);
    expect(enResources['invoice-dashboard']).toBe(enInvoiceDashboard);
    expect(enResources['invoice-list']).toBe(enInvoiceList);
    expect(enResources['invoice-credit-notes']).toBe(enInvoiceCreditNotes);
    expect(enResources['invoice-detail']).toBe(enInvoiceDetail);
    expect(enResources['invoice-form']).toBe(enInvoiceForm);
    expect(enResources['invoice-customers']).toBe(enInvoiceCustomers);
    expect(enResources['invoice-projects']).toBe(enInvoiceProjects);
    expect(enResources['invoice-payments']).toBe(enInvoicePayments);
    expect(enResources['invoice-reports']).toBe(enInvoiceReportsBundle);
    expect(enResources['invoice-users']).toBe(enInvoiceUsers);
    expect(enResources['invoice-currency-rates']).toBe(enInvoiceCurrencyRates);
    expect(enResources['invoice-advance-payments']).toBe(enInvoiceAdvancePayments);
    expect(enResources['invoice-common']).toBe(enInvoiceCommon);
  });
});
