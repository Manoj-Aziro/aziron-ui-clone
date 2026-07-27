import { describe, expect, it } from 'vitest';

import jaAgentChat from '../../locales/ja/agent/agent-chat.json';
import jaAgentValidation from '../../locales/ja/agent/agent-validation.json';
import jaAgentWizardFields from '../../locales/ja/agent/agent-wizard-fields.json';
import jaAgentWizardSummary from '../../locales/ja/agent/agent-wizard-summary.json';
import jaAgentWizard from '../../locales/ja/agent/agent-wizard.json';
import jaAgents from '../../locales/ja/agent/agents.json';
import jaAuth from '../../locales/ja/auth.json';
import jaConnection from '../../locales/ja/connection.json';
import jaCommon from '../../locales/ja/core/common.json';
import jaFlows from '../../locales/ja/flows.json';
import jaKnowledgeHub from '../../locales/ja/features/knowledgeHub.json';
import jaInvoiceAdvancePayments from '../../locales/ja/invoice-advance-payments.json';
import jaInvoiceCommon from '../../locales/ja/invoice-common.json';
import jaInvoiceCurrencyRates from '../../locales/ja/invoice-currency-rates.json';
import jaInvoiceCustomers from '../../locales/ja/invoice-customers.json';
import jaInvoiceDetail from '../../locales/ja/invoice-detail.json';
import jaInvoiceForm from '../../locales/ja/invoice-form.json';
import jaInvoicePayments from '../../locales/ja/invoice-payments.json';
import jaInvoiceProjects from '../../locales/ja/invoice-projects.json';
import jaInvoiceDashboard from '../../locales/ja/invoice/invoice-dashboard.json';
import jaInvoiceList from '../../locales/ja/invoice/invoice-list.json';
import jaInvoiceUsers from '../../locales/ja/invoice-users.json';
import jaInvoiceCreditNotes from '../../locales/ja/invoice/invoice-credit-notes.json';
import jaLogs from '../../locales/ja/logs.json';
import jaNotifications from '../../locales/ja/features/notifications.json';
import jaDashboard from '../../locales/ja/platform/dashboard.json';
import jaSettings from '../../locales/ja/settings.json';
import jaNavigation from '../../locales/ja/ui/navigation.json';
import jaVaultDialog from '../../locales/ja/vault-dialog.json';
import jaVaults from '../../locales/ja/vaults.json';
import jaWorkspace from '../../locales/ja/workspace.json';
import { jaInvoiceReportsBundle } from '../../invoiceReportsBundle';
import jaResources from '../ja';

describe('jaResources', () => {
  it('exposes all expected namespaces and locale objects', () => {
    expect(Object.keys(jaResources).sort()).toEqual(
      [
        'agent-chat',
        'agent-validation',
        'agent-wizard',
        'agent-wizard-fields',
        'agent-wizard-summary',
        'agents',
        'auth',
        'common',
        'connection',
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

    expect(jaResources.common).toBe(jaCommon);
    expect(jaResources.navigation).toBe(jaNavigation);
    expect(jaResources.settings).toBe(jaSettings);
    expect(jaResources.auth).toBe(jaAuth);
    expect(jaResources.dashboard).toBe(jaDashboard);
    expect(jaResources.agents).toBe(jaAgents);
    expect(jaResources['agent-wizard']).toBe(jaAgentWizard);
    expect(jaResources['agent-wizard-fields']).toBe(jaAgentWizardFields);
    expect(jaResources['agent-wizard-summary']).toBe(jaAgentWizardSummary);
    expect(jaResources['agent-validation']).toBe(jaAgentValidation);
    expect(jaResources['agent-chat']).toBe(jaAgentChat);
    expect(jaResources.flows).toBe(jaFlows);
    expect(jaResources.knowledgeHub).toBe(jaKnowledgeHub);
    expect(jaResources.notifications).toBe(jaNotifications);
    expect(jaResources.workspace).toBe(jaWorkspace);
    expect(jaResources.logs).toBe(jaLogs);
    expect(jaResources.vaults).toBe(jaVaults);
    expect(jaResources['vault-dialog']).toBe(jaVaultDialog);
    expect(jaResources['invoice-dashboard']).toBe(jaInvoiceDashboard);
    expect(jaResources['invoice-list']).toBe(jaInvoiceList);
    expect(jaResources['invoice-credit-notes']).toBe(jaInvoiceCreditNotes);
    expect(jaResources['invoice-detail']).toBe(jaInvoiceDetail);
    expect(jaResources['invoice-form']).toBe(jaInvoiceForm);
    expect(jaResources['invoice-customers']).toBe(jaInvoiceCustomers);
    expect(jaResources['invoice-projects']).toBe(jaInvoiceProjects);
    expect(jaResources['invoice-payments']).toBe(jaInvoicePayments);
    expect(jaResources['invoice-reports']).toBe(jaInvoiceReportsBundle);
    expect(jaResources['invoice-users']).toBe(jaInvoiceUsers);
    expect(jaResources['invoice-currency-rates']).toBe(jaInvoiceCurrencyRates);
    expect(jaResources['invoice-advance-payments']).toBe(jaInvoiceAdvancePayments);
    expect(jaResources['invoice-common']).toBe(jaInvoiceCommon);
    expect(jaResources.connection).toBe(jaConnection);
  });
});
