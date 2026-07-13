import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Box,
  BriefcaseBusiness,
  CheckCircle2,
  Cloud,
  Database,
  ExternalLink,
  KeyRound,
  Loader2,
  Mail,
  MessageSquareText,
  Plus,
  RefreshCcw,
  Server,
  Trash2,
  Unplug,
  Upload,
  UserRound,
} from 'lucide-react';
import PropTypes from 'prop-types';
import { FaGithub } from 'react-icons/fa';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import oneDriveIcon from '@/assets/svg/onedrive-icon.svg';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import GitHubAppCard from '@/components/setting/GitHubAppCard';
import GerritConfigCard from '@/components/setting/GerritConfigCard';
import GerritAccessCard from '@/components/pulse/GerritAccessCard';
import { isAdminUser, useAuthUser } from '@/hooks/use-auth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  connectAppConnection,
  deleteAppConnection,
  fetchAppConnections,
  fetchAppConnectionProviders,
  refreshAppConnection,
  startAppConnection,
} from '@/lib/appConnections';
import { cn } from '@/lib/utils';

const getInitialAppId = () => {
  if (typeof window === 'undefined') {
    return 'microsoft';
  }

  const requestedApp = new URLSearchParams(window.location.search).get('app');
  return FALLBACK_APP_CONNECT_PROVIDERS.some((app) => app.id === requestedApp)
    ? requestedApp
    : 'outlook';
};

const AUTH_TYPE_LABELS = {
  oauth_auth_code: 'OAuth',
  oauth_client_credentials: 'Client credentials',
  api_token: 'API token',
  aws_sigv4: 'AWS SigV4',
  session_token: 'Session token',
  client_headers: 'Client headers',
};

const field = (key, label, type, required, placeholder = '', help = '', options = []) => ({
  key,
  label,
  type,
  required,
  placeholder,
  help,
  options,
});

const secretField = (key, label, required) => ({
  key,
  label,
  type: 'password',
  required,
  secret: true,
});

const jsonSecretField = (key, label, required, placeholder = '', help = '') => ({
  key,
  label,
  type: 'json',
  required,
  placeholder,
  help,
  secret: true,
});

const appConnectAppPropType = PropTypes.shape({
  id: PropTypes.string,
});

const providerStatePropType = PropTypes.shape({
  key: PropTypes.string,
  label: PropTypes.string,
});

const appConnectFieldPropType = PropTypes.shape({
  key: PropTypes.string,
  label: PropTypes.string,
  type: PropTypes.string,
  required: PropTypes.bool,
  placeholder: PropTypes.string,
  help: PropTypes.string,
  options: PropTypes.arrayOf(PropTypes.string),
  secret: PropTypes.bool,
});

const microsoftSetupFields = [
  field(
    'tenant_id',
    'Tenant ID',
    'text',
    false,
    'common',
    'Optional Microsoft tenant ID. Defaults to common.'
  ),
];

const FALLBACK_APP_CONNECT_PROVIDERS = [
  {
    id: 'outlook',
    provider: 'microsoft',
    connectionProvider: 'microsoft',
    name: 'Outlook',
    providerLabel: 'OAuth',
    description: 'Microsoft Outlook mailbox access for email workflows.',
    scopes: ['User.Read', 'Mail.Send', 'offline_access'],
    isAvailable: true,
    authType: 'oauth_auth_code',
    setupFields: microsoftSetupFields,
    credentialFields: [],
    configuredState: 'configured',
  },
  {
    id: 'teams',
    provider: 'microsoft',
    connectionProvider: 'microsoft',
    name: 'Microsoft Teams',
    providerLabel: 'OAuth',
    description: 'Microsoft Teams identity for collaboration workflows.',
    scopes: ['User.Read', 'Team.ReadBasic.All', 'offline_access'],
    isAvailable: true,
    authType: 'oauth_auth_code',
    setupFields: microsoftSetupFields,
    credentialFields: [],
    configuredState: 'configured',
  },
  {
    id: 'onedrive',
    provider: 'microsoft',
    connectionProvider: 'microsoft',
    name: 'OneDrive',
    providerLabel: 'OAuth',
    description: 'OneDrive file access for document and knowledge workflows.',
    scopes: ['User.Read', 'Files.Read', 'Files.ReadWrite', 'offline_access'],
    isAvailable: true,
    authType: 'oauth_auth_code',
    setupFields: microsoftSetupFields,
    credentialFields: [],
    configuredState: 'configured',
  },
  {
    id: 'azure_user',
    provider: 'microsoft',
    connectionProvider: 'microsoft',
    name: 'Azure user',
    providerLabel: 'OAuth',
    description: 'Microsoft Entra user identity for Azure user workflows.',
    scopes: ['User.Read', 'offline_access'],
    isAvailable: true,
    authType: 'oauth_auth_code',
    setupFields: microsoftSetupFields,
    credentialFields: [],
    configuredState: 'configured',
  },
  {
    id: 'github',
    provider: 'github',
    connectionProvider: 'github',
    name: 'GitHub',
    providerLabel: 'OAuth App',
    description: 'Per-user GitHub OAuth — each user connects their own account to access repos.',
    scopes: ['repo', 'read:user', 'user:email'],
    isAvailable: true,
    authType: 'oauth_auth_code',
    setupFields: [],
    credentialFields: [],
    configuredState: 'configured',
  },
  {
    id: 'codex_cli',
    provider: 'codex_cli',
    connectionProvider: 'codex_cli',
    name: 'Codex CLI',
    providerLabel: 'API token',
    description: 'OpenAI Codex CLI auth JSON for org-scoped LLM transport.',
    scopes: [],
    isAvailable: true,
    authType: 'api_token',
    setupFields: [],
    credentialFields: [
      jsonSecretField(
        'auth_json',
        'Codex auth.json',
        true,
        '{"auth_mode":"chatgpt","tokens":{"id_token":"...","access_token":"...","refresh_token":"...","account_id":"..."}}',
        'Paste the full Codex auth.json content or upload the auth.json file.'
      ),
    ],
    configuredState: 'needs_account_setup',
  },
  {
    id: 'claude_cli',
    provider: 'claude_cli',
    connectionProvider: 'claude_cli',
    name: 'Claude CLI',
    providerLabel: 'API token',
    description: 'Claude CLI OAuth token for per-user LLM transport.',
    scopes: [],
    isAvailable: true,
    authType: 'api_token',
    setupFields: [],
    credentialFields: [secretField('oauth_token', 'OAuth token', true)],
    configuredState: 'needs_account_setup',
  },
  {
    id: 'slack',
    provider: 'slack',
    connectionProvider: 'slack',
    name: 'Slack',
    providerLabel: 'OAuth',
    description: 'Slack workspace identity for chat and workflow automation.',
    scopes: ['users:read', 'users:read.email', 'team:read'],
    isAvailable: false,
    authType: 'oauth_auth_code',
    setupFields: [],
    credentialFields: [],
    configuredState: 'needs_backend_env',
  },
  {
    id: 'jira',
    provider: 'jira',
    connectionProvider: 'jira',
    name: 'Jira',
    providerLabel: 'OAuth',
    description: 'Atlassian Jira Cloud access through OAuth 3LO.',
    scopes: ['read:me', 'read:jira-user', 'read:jira-work', 'offline_access'],
    isAvailable: false,
    authType: 'oauth_auth_code',
    setupFields: [],
    credentialFields: [],
    configuredState: 'needs_backend_env',
  },
  {
    id: 'confluence',
    provider: 'confluence',
    connectionProvider: 'confluence',
    name: 'Confluence',
    providerLabel: 'OAuth',
    description: 'Atlassian Confluence Cloud access through OAuth 3LO.',
    scopes: ['read:me', 'read:confluence-content.all', 'offline_access'],
    isAvailable: false,
    authType: 'oauth_auth_code',
    setupFields: [],
    credentialFields: [],
    configuredState: 'needs_backend_env',
  },
  {
    id: 'zoho',
    provider: 'zoho',
    connectionProvider: 'zoho',
    name: 'Zoho',
    providerLabel: 'OAuth',
    description: 'Zoho account OAuth access for CRM and business app APIs.',
    scopes: ['ZohoProfile.userinfo.READ'],
    isAvailable: false,
    authType: 'oauth_auth_code',
    setupFields: [
      {
        ...field('region', 'Data center', 'select', false, '', 'Zoho account region.', [
          'com',
          'eu',
          'in',
          'com.au',
          'jp',
          'ca',
        ]),
        default: 'com',
      },
    ],
    credentialFields: [],
    configuredState: 'needs_backend_env',
  },
  {
    id: 'netsuite',
    provider: 'netsuite',
    connectionProvider: 'netsuite',
    name: 'Oracle NetSuite',
    providerLabel: 'OAuth',
    description: 'NetSuite OAuth 2.0 access for SuiteTalk REST APIs.',
    scopes: ['rest_webservices'],
    isAvailable: false,
    authType: 'oauth_auth_code',
    setupFields: [
      field(
        'account_id',
        'Account ID',
        'text',
        true,
        '1234567_SB1',
        'NetSuite account ID used in OAuth and REST URLs.'
      ),
    ],
    credentialFields: [],
    configuredState: 'needs_backend_env',
  },
  {
    id: 'servicenow',
    provider: 'servicenow',
    connectionProvider: 'servicenow',
    name: 'ServiceNow',
    providerLabel: 'Client credentials',
    description: 'ServiceNow instance access using OAuth client credentials.',
    scopes: [],
    isAvailable: true,
    authType: 'oauth_client_credentials',
    setupFields: [
      field(
        'instance_url',
        'Instance URL',
        'url',
        true,
        'https://example.service-now.com',
        'ServiceNow instance base URL.'
      ),
    ],
    credentialFields: [
      field('client_id', 'Client ID', 'text', true, '', 'ServiceNow OAuth client ID.'),
      secretField('client_secret', 'Client secret', true),
    ],
    configuredState: 'needs_account_setup',
  },
  {
    id: 'keka',
    provider: 'keka',
    connectionProvider: 'keka',
    name: 'Keka',
    providerLabel: 'Client credentials',
    description: 'Keka HR API access using the API token grant.',
    scopes: [],
    isAvailable: true,
    authType: 'oauth_client_credentials',
    setupFields: [
      field(
        'base_url',
        'API base URL',
        'url',
        true,
        'https://api.keka.com',
        'Keka API base URL for your tenant.'
      ),
      field(
        'token_url',
        'Token URL',
        'url',
        false,
        'https://login.keka.com/connect/token',
        'Optional Keka token endpoint override.'
      ),
    ],
    credentialFields: [
      field('client_id', 'Client ID', 'text', true, '', 'Keka API client ID.'),
      secretField('client_secret', 'Client secret', true),
      secretField('api_key', 'API key', true),
    ],
    configuredState: 'needs_account_setup',
  },
  {
    id: 'azure_service_principal',
    provider: 'azure_service_principal',
    connectionProvider: 'azure_service_principal',
    name: 'Azure service principal',
    providerLabel: 'Client credentials',
    description: 'Azure Resource Manager access using client credentials.',
    scopes: [],
    isAvailable: true,
    authType: 'oauth_client_credentials',
    setupFields: [
      field(
        'tenant_id',
        'Tenant ID',
        'text',
        true,
        '00000000-0000-0000-0000-000000000000',
        'Microsoft Entra tenant ID.'
      ),
    ],
    credentialFields: [
      field('client_id', 'Client ID', 'text', true, '', 'Azure application client ID.'),
      secretField('client_secret', 'Client secret', true),
    ],
    configuredState: 'needs_account_setup',
  },
  {
    id: 'mynexthire',
    provider: 'mynexthire',
    connectionProvider: 'mynexthire',
    name: 'MyNextHire',
    providerLabel: 'Client headers',
    description: 'MyNextHire ATS Core API access for Talent Assurance data import.',
    scopes: [],
    isAvailable: true,
    authType: 'client_headers',
    setupFields: [
      field(
        'base_url',
        'Core API base URL',
        'url',
        true,
        'https://aziro.prod.us1.mynexthire.io/d18',
        'Tenant Core API base URL from MyNextHire developer documentation.'
      ),
    ],
    credentialFields: [
      field('client_id', 'Client ID', 'text', true, '', 'MyNextHire client ID.'),
      secretField('client_secret', 'Client secret', true),
    ],
    configuredState: 'needs_account_setup',
  },
  {
    id: 'dockerhub',
    provider: 'dockerhub',
    connectionProvider: 'dockerhub',
    name: 'Docker Hub',
    providerLabel: 'API token',
    description: 'Docker Hub API access using a username and personal access token.',
    scopes: [],
    isAvailable: true,
    authType: 'api_token',
    setupFields: [],
    credentialFields: [
      field('username', 'Username', 'text', true, 'docker-user', 'Docker Hub username.'),
      secretField('token', 'Personal access token', true),
    ],
    configuredState: 'needs_account_setup',
  },
  {
    id: 'odoo',
    provider: 'odoo',
    connectionProvider: 'odoo',
    name: 'Odoo',
    providerLabel: 'API token',
    description: 'Odoo API access using database, username, and API key.',
    scopes: [],
    isAvailable: true,
    authType: 'api_token',
    setupFields: [
      field('base_url', 'Odoo URL', 'url', true, 'https://example.odoo.com', 'Odoo server URL.'),
      field('database', 'Database', 'text', true, 'production', 'Odoo database name.'),
    ],
    credentialFields: [
      field(
        'username',
        'Username',
        'text',
        true,
        'user@example.com',
        'Odoo login email or username.'
      ),
      secretField('api_key', 'API key', true),
    ],
    configuredState: 'needs_account_setup',
  },
  {
    id: 'aws',
    provider: 'aws',
    connectionProvider: 'aws',
    name: 'AWS',
    providerLabel: 'AWS SigV4',
    description: 'AWS API access using access keys and SigV4 signing.',
    scopes: [],
    isAvailable: true,
    authType: 'aws_sigv4',
    setupFields: [
      field(
        'region',
        'Region',
        'text',
        true,
        'us-east-1',
        'AWS region used for verification and request signing.'
      ),
      field(
        'service',
        'Service',
        'text',
        false,
        'execute-api',
        'AWS service signing name for generic requests.'
      ),
      field(
        'base_url',
        'Base URL',
        'url',
        false,
        'https://service.region.amazonaws.com',
        'Optional AWS service base URL.'
      ),
    ],
    credentialFields: [
      secretField('access_key_id', 'Access key ID', true),
      secretField('secret_access_key', 'Secret access key', true),
      secretField('session_token', 'Session token', false),
    ],
    configuredState: 'needs_account_setup',
  },
  {
    id: 'vmware_vcenter',
    provider: 'vmware_vcenter',
    connectionProvider: 'vmware_vcenter',
    name: 'VMware vCenter',
    providerLabel: 'Session token',
    description: 'vCenter REST API access using a session token.',
    scopes: [],
    isAvailable: true,
    authType: 'session_token',
    setupFields: [
      field(
        'base_url',
        'vCenter URL',
        'url',
        true,
        'https://vcenter.example.com',
        'vCenter server base URL.'
      ),
    ],
    credentialFields: [
      field(
        'username',
        'Username',
        'text',
        true,
        'administrator@vsphere.local',
        'vCenter username.'
      ),
      secretField('password', 'Password', true),
    ],
    configuredState: 'needs_account_setup',
  },
  {
    id: 'gerrit',
    provider: 'gerrit',
    connectionProvider: 'gerrit',
    name: 'Gerrit',
    providerLabel: 'Server config',
    description:
      'Gerrit Code Review server — bot credentials + webhook token for reviews, RCA and automation.',
    scopes: [],
    isAvailable: true,
    authType: 'server_config',
    setupFields: [],
    credentialFields: [],
    configuredState: 'needs_account_setup',
  },
];

const CONNECTION_STATUS_CLASS = {
  active:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300',
  expired:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
  revoked:
    'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300',
  error:
    'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300',
};

const PROVIDER_STATE_CLASS = {
  connected:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300',
  configured:
    'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300',
  needs_backend_env:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
  needs_account_setup:
    'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300',
  error:
    'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300',
};

function appFromCatalog(item) {
  return {
    id: item.id,
    provider: item.provider || item.id,
    connectionProvider: item.connection_provider || item.provider || item.id,
    name: item.label || item.id,
    providerLabel: AUTH_TYPE_LABELS[item.auth_type] || item.auth_type || 'App Connect',
    description: item.description || '',
    scopes: Array.isArray(item.scopes) ? item.scopes : [],
    isAvailable: Boolean(item.configured),
    authType: item.auth_type || 'oauth_auth_code',
    setupFields: Array.isArray(item.setup_fields) ? item.setup_fields : [],
    credentialFields: Array.isArray(item.credential_fields) ? item.credential_fields : [],
    configuredState:
      item.configured_state || (item.configured ? 'configured' : 'needs_backend_env'),
  };
}

function providerState(app, count) {
  if (count > 0) {
    return { key: 'connected', label: 'Connected' };
  }
  if (!app.isAvailable && app.configuredState === 'needs_backend_env') {
    return { key: 'needs_backend_env', label: 'Needs backend env' };
  }
  if (app.configuredState === 'needs_account_setup') {
    return { key: 'needs_account_setup', label: 'Needs account setup' };
  }
  return { key: 'configured', label: 'Configured' };
}

function connectionProviderForApp(app) {
  return app?.connectionProvider || app?.provider || app?.id;
}

function isReusableServiceApp(app) {
  return Boolean(app && connectionProviderForApp(app) !== app.id);
}

function connectionsForApp(app, connections) {
  const provider = connectionProviderForApp(app);
  return connections.filter((connection) => connection.provider === provider);
}

function requiredFieldsForApp(app) {
  return [...(app?.setupFields || []), ...(app?.credentialFields || [])].filter(
    (field) => field.required
  );
}

function createInitialForm(app, reusableConnections = []) {
  const setup = {};
  const credentials = {};
  app.setupFields.forEach((field) => {
    setup[field.key] = field.default || '';
  });
  app.credentialFields.forEach((field) => {
    credentials[field.key] = '';
  });
  return {
    setup,
    credentials,
    mode: isReusableServiceApp(app) && reusableConnections.length > 0 ? 'reuse' : 'new',
    connectionId: reusableConnections[0]?.id || '',
  };
}

function compactFormSection(values) {
  return Object.fromEntries(
    Object.entries(values || {}).filter(([, value]) => String(value || '').trim() !== '')
  );
}

function findMissingRequiredFields(fields, values) {
  return fields.filter(
    (field) => field.required && String(values?.[field.key] || '').trim() === ''
  );
}

function getErrorMessage(error, fallback) {
  return (
    error?.response?.data?.error || error?.response?.data?.message || error?.message || fallback
  );
}

function formatDateTime(value) {
  if (!value) {
    return 'Not available';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Not available';
  }

  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatShortDate(value) {
  if (!value) {
    return 'Not available';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Not available';
  }

  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function cleanAppConnectQuery() {
  if (typeof window === 'undefined') {
    return;
  }

  const params = new URLSearchParams(window.location.search);
  params.delete('app_connect_auth');
  params.delete('app');

  const nextQuery = params.toString();
  const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
  window.history.replaceState({}, '', nextUrl);
}

function AppIcon({ app, className }) {
  if (app.id === 'onedrive' || app.id === 'microsoft') {
    return (
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-lg border border-sky-100 bg-sky-50 text-sky-700',
          className
        )}
      >
        <img src={oneDriveIcon} alt="" className="h-7 w-7" />
      </span>
    );
  }

  if (app.id === 'outlook') {
    return (
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-lg border border-sky-100 bg-sky-50 text-sky-700',
          className
        )}
      >
        <Mail className="h-5 w-5" />
      </span>
    );
  }

  if (app.id === 'azure_user') {
    return (
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-lg border border-cyan-100 bg-cyan-50 text-cyan-700',
          className
        )}
      >
        <UserRound className="h-5 w-5" />
      </span>
    );
  }

  if (app.id === 'github') {
    return (
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-lg border border-border bg-background text-foreground',
          className
        )}
      >
        <FaGithub className="h-6 w-6" />
      </span>
    );
  }

  if (app.id === 'codex_cli' || app.id === 'claude_cli') {
    return (
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700',
          className
        )}
      >
        <KeyRound className="h-5 w-5" />
      </span>
    );
  }

  if (app.id === 'slack') {
    return (
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-lg border border-emerald-100 bg-emerald-50 text-emerald-700',
          className
        )}
      >
        <MessageSquareText className="h-5 w-5" />
      </span>
    );
  }

  if (app.id === 'jira' || app.id === 'confluence') {
    return (
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-700',
          className
        )}
      >
        <BriefcaseBusiness className="h-5 w-5" />
      </span>
    );
  }

  if (app.id === 'aws' || app.id === 'azure_service_principal') {
    return (
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-lg border border-orange-100 bg-orange-50 text-orange-700',
          className
        )}
      >
        <Cloud className="h-5 w-5" />
      </span>
    );
  }

  if (
    app.id === 'servicenow' ||
    app.id === 'keka' ||
    app.id === 'vmware_vcenter' ||
    app.id === 'mynexthire'
  ) {
    return (
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-lg border border-cyan-100 bg-cyan-50 text-cyan-700',
          className
        )}
      >
        <Server className="h-5 w-5" />
      </span>
    );
  }

  if (app.id === 'odoo' || app.id === 'netsuite' || app.id === 'zoho') {
    return (
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-lg border border-violet-100 bg-violet-50 text-violet-700',
          className
        )}
      >
        <Database className="h-5 w-5" />
      </span>
    );
  }

  if (app.id === 'dockerhub') {
    return (
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700',
          className
        )}
      >
        <Box className="h-5 w-5" />
      </span>
    );
  }

  if (app.id === 'teams') {
    return (
      <span
        className={cn(
          'relative flex size-11 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-700',
          className
        )}
      >
        <MessageSquareText className="h-5 w-5" />
        <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded bg-indigo-600 text-[11px] font-semibold text-white">
          T
        </span>
      </span>
    );
  }

  if (app.id === 'gerrit') {
    return (
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-lg border border-sky-100 bg-sky-50 text-sky-700',
          className
        )}
      >
        <Server className="h-5 w-5" />
      </span>
    );
  }

  return (
    <span
      className={cn(
        'flex size-11 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-700',
        className
      )}
    >
      <KeyRound className="h-5 w-5" />
    </span>
  );
}
AppIcon.propTypes = {
  app: appConnectAppPropType,
  className: PropTypes.string,
};

function StatusBadge({ status }) {
  const normalizedStatus = String(status || 'active').toLowerCase();

  return (
    <Badge
      variant="outline"
      className={cn(
        'capitalize',
        CONNECTION_STATUS_CLASS[normalizedStatus] || CONNECTION_STATUS_CLASS.revoked
      )}
    >
      {normalizedStatus}
    </Badge>
  );
}
StatusBadge.propTypes = {
  status: PropTypes.string,
};

function ProviderStateBadge({ state }) {
  return (
    <Badge
      variant="outline"
      className={cn('bg-background', PROVIDER_STATE_CLASS[state.key] || PROVIDER_STATE_CLASS.error)}
    >
      {state.label}
    </Badge>
  );
}
ProviderStateBadge.propTypes = {
  state: providerStatePropType,
};

function FormField({ field, value, onChange }) {
  const inputId = `app-connect-${field.key}`;
  const fileInputId = `${inputId}-file`;
  const handleJSONFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    try {
      onChange(await file.text());
    } catch {
      toast.error('Failed to read JSON file');
    } finally {
      event.target.value = '';
    }
  };

  return (
    <div className={cn('space-y-1.5', field.type === 'json' && 'sm:col-span-2')}>
      <Label htmlFor={inputId} className="text-xs">
        {field.label}
        {field.required && <span className="text-destructive"> *</span>}
      </Label>
      {field.type === 'json' ? (
        <div className="space-y-2">
          <Textarea
            id={inputId}
            value={value || ''}
            placeholder={field.placeholder || ''}
            required={field.required}
            aria-required={field.required}
            autoComplete="off"
            spellCheck={false}
            rows={8}
            className="min-h-40 font-mono text-xs leading-5"
            onChange={(event) => onChange(event.target.value)}
          />
          <div>
            <Label
              htmlFor={fileInputId}
              className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium shadow-sm transition hover:bg-accent hover:text-accent-foreground"
            >
              <Upload className="h-4 w-4" />
              Upload auth.json
            </Label>
            <Input
              id={fileInputId}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={handleJSONFile}
            />
          </div>
        </div>
      ) : field.type === 'select' ? (
        <select
          id={inputId}
          value={value || ''}
          required={field.required}
          aria-required={field.required}
          onChange={(event) => onChange(event.target.value)}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <option value="">Select</option>
          {(field.options || []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <Input
          id={inputId}
          type={field.secret ? 'password' : field.type === 'url' ? 'url' : 'text'}
          value={value || ''}
          placeholder={field.placeholder || ''}
          required={field.required}
          aria-required={field.required}
          autoComplete={field.secret ? 'new-password' : 'off'}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {field.help && <p className="text-xs leading-5 text-muted-foreground">{field.help}</p>}
    </div>
  );
}
FormField.propTypes = {
  field: appConnectFieldPropType,
  value: PropTypes.node,
  onChange: PropTypes.func,
};

function LoadingRows() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="rounded-lg border border-border/70 p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-72 max-w-full" />
            </div>
            <Skeleton className="h-8 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function AppConnectSection() {
  const { t } = useTranslation('settings', { keyPrefix: 'integration' });
  // GitHub App management is admin-only; non-admins never see the org-wide app card.
  const isAdmin = isAdminUser(useAuthUser());
  const [providers, setProviders] = useState([]);
  const [connections, setConnections] = useState([]);
  const [selectedAppId, setSelectedAppId] = useState(getInitialAppId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [catalogWarning, setCatalogWarning] = useState('');
  const [actionId, setActionId] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [setupApp, setSetupApp] = useState(null);
  const [connectForm, setConnectForm] = useState({
    setup: {},
    credentials: {},
    mode: 'new',
    connectionId: '',
  });

  const loadConnections = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
      }
      setError('');
      setCatalogWarning('');

      try {
        const nextConnections = await fetchAppConnections();
        setConnections(nextConnections);

        try {
          const nextProviders = await fetchAppConnectionProviders();
          setProviders(nextProviders.map(appFromCatalog));
        } catch (providerError) {
          const message = getErrorMessage(providerError, 'Provider catalog is unavailable');
          setProviders(FALLBACK_APP_CONNECT_PROVIDERS);
          setCatalogWarning(
            t(
              'providerCatalogFallback',
              'Provider catalog is unavailable. Showing the built-in App Connect catalog.'
            )
          );
          if (!silent) {
            toast.warning(message);
          }
        }
      } catch (loadError) {
        const message = getErrorMessage(loadError, 'Failed to load app connections');
        setError(message);
        setProviders((current) => (current.length > 0 ? current : FALLBACK_APP_CONNECT_PROVIDERS));
        if (!silent) {
          toast.error(message);
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [t]
  );

  useEffect(() => {
    loadConnections();
  }, [loadConnections]);

  const appConnectApps = useMemo(() => {
    const base = providers.length > 0 ? providers : FALLBACK_APP_CONNECT_PROVIDERS;
    // Gerrit is a UI-managed server config (not part of the backend OAuth provider catalog), so
    // always ensure its tile is present even when the backend catalog is used.
    if (base.some((app) => app.id === 'gerrit')) return base;
    const gerrit = FALLBACK_APP_CONNECT_PROVIDERS.find((app) => app.id === 'gerrit');
    return gerrit ? [...base, gerrit] : base;
  }, [providers]);

  useEffect(() => {
    if (!appConnectApps.some((app) => app.id === selectedAppId)) {
      setSelectedAppId(appConnectApps[0]?.id || 'outlook');
    }
  }, [appConnectApps, selectedAppId]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('app_connect_auth') === 'success') {
      const appId = params.get('app');
      if (appConnectApps.some((app) => app.id === appId)) {
        setSelectedAppId(appId);
      }
      toast.success(t('connectSuccess', 'App account connected'));
      cleanAppConnectQuery();
      loadConnections({ silent: true });
    }
  }, [appConnectApps, loadConnections, t]);

  const selectedApp = useMemo(
    () => appConnectApps.find((app) => app.id === selectedAppId) ?? appConnectApps[0],
    [appConnectApps, selectedAppId]
  );

  const connectionCounts = useMemo(() => {
    return connections.reduce((counts, connection) => {
      counts[connection.provider] = (counts[connection.provider] ?? 0) + 1;
      return counts;
    }, {});
  }, [connections]);

  const selectedConnections = useMemo(() => {
    if (!selectedApp.isAvailable) {
      return [];
    }
    return connectionsForApp(selectedApp, connections);
  }, [connections, selectedApp]);

  const activeConnections = useMemo(
    () => connections.filter((connection) => connection.status === 'active').length,
    [connections]
  );

  const selectedRequiredFields = useMemo(() => requiredFieldsForApp(selectedApp), [selectedApp]);

  const handleConnect = async () => {
    if (!selectedApp.isAvailable) {
      toast.info(t('unavailableToast', 'This App Connect provider needs backend configuration'));
      return;
    }

    const reusableConnections = connectionsForApp(selectedApp, connections);
    const needsDialog =
      selectedApp.authType !== 'oauth_auth_code' ||
      selectedApp.setupFields.length > 0 ||
      (isReusableServiceApp(selectedApp) && reusableConnections.length > 0);
    if (needsDialog) {
      setConnectForm(createInitialForm(selectedApp, reusableConnections));
      setSetupApp(selectedApp);
      return;
    }

    const nextActionId = `start:${selectedApp.id}`;
    setActionId(nextActionId);

    try {
      const returnPath = `/settings/integration?app_connect_auth=success&app=${selectedApp.id}`;
      window.location.href = await startAppConnection(selectedApp.provider, { returnPath });
    } catch (connectError) {
      toast.error(getErrorMessage(connectError, `Failed to start ${selectedApp.name} connection`));
      setActionId('');
    }
  };

  const updateFormValue = (section, key, value) => {
    setConnectForm((current) => ({
      ...current,
      [section]: {
        ...current[section],
        [key]: value,
      },
    }));
  };

  const handleSubmitConnectForm = async (event) => {
    event.preventDefault();
    if (!setupApp) {
      return;
    }

    const nextActionId = `connect:${setupApp.id}`;
    setActionId(nextActionId);
    const setup = compactFormSection(connectForm.setup);
    const credentials = compactFormSection(connectForm.credentials);
    const reusableConnections = connectionsForApp(setupApp, connections);

    try {
      if (
        setupApp.authType === 'oauth_auth_code' &&
        connectForm.mode === 'reuse' &&
        reusableConnections.length > 0
      ) {
        if (!connectForm.connectionId) {
          toast.error(t('selectExistingAccount', 'Select an existing account'));
          return;
        }
        toast.success(t('reuseSuccess', 'Existing account is ready for this app'));
        setSetupApp(null);
        setConnectForm({ setup: {}, credentials: {}, mode: 'new', connectionId: '' });
        return;
      }

      const missingSetupFields = findMissingRequiredFields(setupApp.setupFields, setup);
      const missingCredentialFields = findMissingRequiredFields(
        setupApp.credentialFields,
        credentials
      );
      const missingField = [...missingSetupFields, ...missingCredentialFields][0];
      if (missingField) {
        toast.error(
          t('requiredFieldMissing', '{{field}} is required', { field: missingField.label })
        );
        return;
      }

      if (setupApp.authType === 'oauth_auth_code') {
        const returnPath = `/settings/integration?app_connect_auth=success&app=${setupApp.id}`;
        window.location.href = await startAppConnection(setupApp.provider, { returnPath, setup });
        return;
      }

      await connectAppConnection(setupApp.provider, { setup, credentials });
      toast.success(t('connectSuccess', 'App account connected'));
      setSetupApp(null);
      setConnectForm({ setup: {}, credentials: {}, mode: 'new', connectionId: '' });
      await loadConnections({ silent: true });
    } catch (connectError) {
      toast.error(getErrorMessage(connectError, `Failed to connect ${setupApp.name}`));
    } finally {
      setActionId('');
    }
  };

  const handleRefreshConnection = async (connection) => {
    const nextActionId = `refresh:${connection.id}`;
    setActionId(nextActionId);

    try {
      await refreshAppConnection(connection.id);
      toast.success(t('refreshSuccess', 'Connection refreshed'));
      await loadConnections({ silent: true });
    } catch (refreshError) {
      toast.error(getErrorMessage(refreshError, 'Failed to refresh connection'));
    } finally {
      setActionId('');
    }
  };

  const handleDeleteConnection = async () => {
    if (!pendingDelete) {
      return;
    }

    const nextActionId = `delete:${pendingDelete.id}`;
    setActionId(nextActionId);

    try {
      await deleteAppConnection(pendingDelete.id);
      toast.success(t('deleteSuccess', 'Connection disconnected'));
      setPendingDelete(null);
      await loadConnections({ silent: true });
    } catch (deleteError) {
      toast.error(getErrorMessage(deleteError, 'Failed to disconnect connection'));
    } finally {
      setActionId('');
    }
  };

  const setupAppConnections = setupApp ? connectionsForApp(setupApp, connections) : [];
  const showReuseOptions =
    setupApp?.authType === 'oauth_auth_code' &&
    isReusableServiceApp(setupApp) &&
    setupAppConnections.length > 0;
  const isNewConnectionMode = !showReuseOptions || connectForm.mode !== 'reuse';

  return (
    <TooltipProvider>
      <Card className="border-border/60 bg-card hover:bg-card" hoverable={false}>
        <CardHeader className="gap-4 pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-1">
              <CardTitle className="text-xl">{t('title', 'App Connect')}</CardTitle>
              <CardDescription>
                {t('description', 'Manage connected app accounts for automation workflows.')}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="rounded-md border border-border/70 px-3 py-2 text-sm">
                <span className="font-medium text-foreground">{activeConnections}</span>{' '}
                <span className="text-muted-foreground">
                  {t('activeAccounts', 'active accounts')}
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => loadConnections()}
                disabled={loading}
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw />}
                {t('refresh', 'Refresh')}
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {appConnectApps.map((app) => {
              const count = connectionCounts[connectionProviderForApp(app)] ?? 0;
              const isSelected = app.id === selectedApp.id;
              const state = providerState(app, count);

              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => setSelectedAppId(app.id)}
                  className={cn(
                    'flex min-h-[112px] flex-col items-start gap-3 rounded-lg border border-border/70 bg-background p-4 text-left transition hover:border-primary/50 hover:bg-accent/30',
                    isSelected && 'border-primary/70 bg-accent/40 ring-1 ring-primary/20'
                  )}
                >
                  <div className="flex w-full items-start justify-between gap-3">
                    <AppIcon app={app} />
                    {count > 0 ? (
                      <Badge variant="outline" className="bg-background">
                        {count} {count === 1 ? t('account', 'account') : t('accounts', 'accounts')}
                      </Badge>
                    ) : (
                      <ProviderStateBadge state={state} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-foreground">{app.name}</div>
                    <div className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                      {app.description}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Gerrit is an org-wide server config (not a per-user OAuth provider), so selecting its
              tile shows the admin-only GerritConfigCard (base URL + bot creds) AND the per-user
              Gerrit access card (enter your Gerrit email → load your repos). Admins see both;
              non-admins see only the per-user card. */}
          {selectedApp.provider === 'gerrit' ? (
            <div className="space-y-4">
              {isAdmin ? <GerritConfigCard /> : null}
              <GerritAccessCard />
            </div>
          ) : (
            <div className="rounded-lg border border-border/70 bg-background">
              <div className="flex flex-col gap-4 border-b border-border/70 p-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <AppIcon app={selectedApp} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-foreground">
                        {selectedApp.name}
                      </h2>
                      <Badge variant="outline" className="bg-background">
                        {selectedApp.providerLabel}
                      </Badge>
                      <ProviderStateBadge
                        state={providerState(selectedApp, selectedConnections.length)}
                      />
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{selectedApp.description}</p>
                    {selectedApp.scopes.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {selectedApp.scopes.map((scope) => (
                          <span
                            key={scope}
                            className="rounded border border-border/70 bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground"
                          >
                            {scope}
                          </span>
                        ))}
                      </div>
                    )}
                    {selectedRequiredFields.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span>{t('requiredFields', 'Required')}</span>
                        {selectedRequiredFields.map((field) => (
                          <span
                            key={field.key}
                            className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                          >
                            {field.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  className="w-full sm:w-fit"
                  onClick={handleConnect}
                  disabled={
                    !selectedApp.isAvailable ||
                    actionId === `start:${selectedApp.id}` ||
                    actionId === `connect:${selectedApp.id}`
                  }
                >
                  {actionId === `start:${selectedApp.id}` ||
                  actionId === `connect:${selectedApp.id}` ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : selectedApp.isAvailable ? (
                    selectedApp.authType === 'oauth_auth_code' ? (
                      <Plus className="h-4 w-4" />
                    ) : (
                      <KeyRound className="h-4 w-4" />
                    )
                  ) : (
                    <Unplug className="h-4 w-4" />
                  )}
                  {!selectedApp.isAvailable
                    ? t('unavailable', 'Unavailable')
                    : selectedConnections.length > 0
                      ? t('addAccount', 'Add account')
                      : t('connectAccount', 'Connect account')}
                  {selectedApp.isAvailable && selectedApp.authType === 'oauth_auth_code' && (
                    <ExternalLink className="h-4 w-4" />
                  )}
                </Button>
              </div>

              <div className="p-4">
                {error && (
                  <div className="mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
                {catalogWarning && (
                  <div className="mb-4 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{catalogWarning}</span>
                  </div>
                )}

                {loading ? (
                  <LoadingRows />
                ) : selectedConnections.length === 0 ? (
                  <div className="flex min-h-48 flex-col items-center justify-center rounded-lg border border-dashed border-border/80 p-8 text-center">
                    {selectedApp.isAvailable ? (
                      <CheckCircle2 className="h-8 w-8 text-muted-foreground" />
                    ) : (
                      <Unplug className="h-8 w-8 text-muted-foreground" />
                    )}
                    <p className="mt-3 text-sm font-medium text-foreground">
                      {selectedApp.isAvailable
                        ? t('emptyTitle', 'No accounts connected')
                        : t('unavailableTitle', 'Provider API unavailable')}
                    </p>
                    <p className="mt-1 max-w-md text-sm text-muted-foreground">
                      {selectedApp.isAvailable
                        ? t(
                            'emptyDescription',
                            'Connect another account whenever you need a separate identity.'
                          )
                        : t(
                            'unavailableDescription',
                            'This provider is not enabled in the backend yet.'
                          )}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedConnections.map((connection) => (
                      <div
                        key={connection.id}
                        className="flex flex-col gap-3 rounded-lg border border-border/70 p-4 lg:flex-row lg:items-center"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <div className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted/50 text-sm font-semibold uppercase text-muted-foreground">
                            {(connection.account_email || '?').slice(0, 1)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-medium text-foreground">
                                {connection.account_email || t('unknownAccount', 'Unknown account')}
                              </p>
                              <StatusBadge status={connection.status} />
                            </div>
                            <div className="mt-1 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2 xl:grid-cols-3">
                              <span>
                                {t('created', 'Created')} {formatShortDate(connection.created_at)}
                              </span>
                              <span>
                                {t('updated', 'Updated')} {formatShortDate(connection.updated_at)}
                              </span>
                              <span>
                                {t('expires', 'Expires')} {formatDateTime(connection.token_expiry)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end lg:self-auto">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                onClick={() => handleRefreshConnection(connection)}
                                disabled={actionId === `refresh:${connection.id}`}
                                aria-label={t('refreshConnection', 'Refresh connection')}
                              >
                                {actionId === `refresh:${connection.id}` ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <RefreshCcw className="h-4 w-4" />
                                )}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              {t('refreshConnection', 'Refresh connection')}
                            </TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                onClick={() => setPendingDelete(connection)}
                                disabled={actionId === `delete:${connection.id}`}
                                aria-label={t('disconnectConnection', 'Disconnect connection')}
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              {t('disconnectConnection', 'Disconnect connection')}
                            </TooltipContent>
                          </Tooltip>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* GitHub App (org-wide) management — separate section below the per-user OAuth
                  connections so a connected OAuth account is never shown under the GitHub App card.
                  Only rendered within the GitHub provider detail. */}
                {selectedApp.provider === 'github' && isAdmin && (
                  <div className="mt-6 border-t border-border/70 pt-4">
                    <GitHubAppCard />
                  </div>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(setupApp)}
        onOpenChange={(open) => {
          if (!open && actionId !== `connect:${setupApp?.id}`) {
            setSetupApp(null);
          }
        }}
      >
        <DialogContent className="max-w-2xl">
          <form onSubmit={handleSubmitConnectForm} className="space-y-5">
            <DialogHeader>
              <DialogTitle>{setupApp ? setupApp.name : 'App Connect'}</DialogTitle>
              <DialogDescription>
                {showReuseOptions
                  ? t(
                      'reuseSetupDescription',
                      'Use an existing account for this app or connect another account.'
                    )
                  : setupApp?.authType === 'oauth_auth_code'
                    ? t('oauthSetupDescription', 'Confirm account setup before opening OAuth.')
                    : t('directSetupDescription', 'Enter account setup and credentials.')}
              </DialogDescription>
            </DialogHeader>

            {showReuseOptions && (
              <div className="space-y-3">
                <RadioGroup
                  value={connectForm.mode}
                  onValueChange={(value) =>
                    setConnectForm((current) => ({
                      ...current,
                      mode: value,
                      connectionId:
                        value === 'reuse'
                          ? current.connectionId || setupAppConnections[0]?.id || ''
                          : current.connectionId,
                    }))
                  }
                  className="gap-3"
                >
                  <div className="rounded-lg border border-border/70 p-3">
                    <div className="flex items-start gap-3">
                      <RadioGroupItem value="reuse" id="app-connect-reuse-account" />
                      <div className="min-w-0 flex-1">
                        <Label htmlFor="app-connect-reuse-account" className="text-sm font-medium">
                          {t('reuseAccount', 'Use existing account')}
                        </Label>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">
                          {t(
                            'reuseAccountDescription',
                            'Use a Microsoft account already connected to App Connect.'
                          )}
                        </p>
                      </div>
                    </div>
                    {connectForm.mode === 'reuse' && (
                      <div className="mt-3 space-y-2 pl-7">
                        {setupAppConnections.map((connection) => (
                          <button
                            key={connection.id}
                            type="button"
                            onClick={() =>
                              setConnectForm((current) => ({
                                ...current,
                                connectionId: connection.id,
                              }))
                            }
                            className={cn(
                              'flex w-full items-center gap-2 rounded-md border border-border/60 px-3 py-2 text-left text-sm transition hover:border-primary/50',
                              connectForm.connectionId === connection.id &&
                                'border-primary/70 bg-accent/40'
                            )}
                          >
                            <CheckCircle2
                              className={cn(
                                'h-4 w-4 text-muted-foreground',
                                connectForm.connectionId === connection.id && 'text-primary'
                              )}
                            />
                            <span className="min-w-0 flex-1 truncate">
                              {connection.account_email || t('unknownAccount', 'Unknown account')}
                            </span>
                            <StatusBadge status={connection.status} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-start gap-3 rounded-lg border border-border/70 p-3">
                    <RadioGroupItem value="new" id="app-connect-new-account" />
                    <div className="min-w-0 flex-1">
                      <Label htmlFor="app-connect-new-account" className="text-sm font-medium">
                        {t('connectDifferentAccount', 'Connect another account')}
                      </Label>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        {t(
                          'connectDifferentAccountDescription',
                          'Start OAuth and sign in with a different account if this service needs a separate identity.'
                        )}
                      </p>
                    </div>
                  </div>
                </RadioGroup>
              </div>
            )}

            {isNewConnectionMode && setupApp?.setupFields?.length > 0 && (
              <div className="space-y-3">
                <div className="text-sm font-medium text-foreground">
                  {t('setupFields', 'Setup')}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {setupApp.setupFields.map((field) => (
                    <FormField
                      key={field.key}
                      field={field}
                      value={connectForm.setup[field.key]}
                      onChange={(value) => updateFormValue('setup', field.key, value)}
                    />
                  ))}
                </div>
              </div>
            )}

            {isNewConnectionMode && setupApp?.credentialFields?.length > 0 && (
              <div className="space-y-3">
                <div className="text-sm font-medium text-foreground">
                  {t('credentialFields', 'Credentials')}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {setupApp.credentialFields.map((field) => (
                    <FormField
                      key={field.key}
                      field={field}
                      value={connectForm.credentials[field.key]}
                      onChange={(value) => updateFormValue('credentials', field.key, value)}
                    />
                  ))}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSetupApp(null)}
                disabled={actionId === `connect:${setupApp?.id}`}
              >
                {t('cancel', 'Cancel')}
              </Button>
              <Button type="submit" disabled={actionId === `connect:${setupApp?.id}`}>
                {actionId === `connect:${setupApp?.id}` ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : showReuseOptions && connectForm.mode === 'reuse' ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : setupApp?.authType === 'oauth_auth_code' ? (
                  <ExternalLink className="h-4 w-4" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                {showReuseOptions && connectForm.mode === 'reuse'
                  ? t('useAccount', 'Use account')
                  : setupApp?.authType === 'oauth_auth_code'
                    ? t('continueOAuth', 'Continue')
                    : t('connectAccount', 'Connect account')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={handleDeleteConnection}
        title={t('deleteTitle', 'Disconnect account')}
        confirmText={t('deleteConfirm', 'Disconnect')}
        cancelText={t('deleteCancel', 'Cancel')}
        loading={Boolean(pendingDelete && actionId === `delete:${pendingDelete.id}`)}
      >
        <div className="space-y-2">
          <p>{t('deleteDescription', 'This account will be removed from App Connect.')}</p>
          <p className="rounded-md bg-muted px-3 py-2 font-medium text-foreground">
            {pendingDelete?.account_email}
          </p>
        </div>
      </ConfirmDialog>
    </TooltipProvider>
  );
}
