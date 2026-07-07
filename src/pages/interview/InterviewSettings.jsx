import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Plug,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import interviewApiClient from '@/lib/interviewApiClient';
import { API_ENDPOINTS } from '@/constants';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ActionButton,
  DetailShell,
  InfoGrid,
  JsonBlock,
  LoadingDetail,
  formatLabel,
  normalizeList,
} from './detailHelpers';
import { apiErrorMessage } from './interviewErrors';

const ATS_PATH_FIELDS = [
  ['requisitions_path', 'Requisitions Path'],
  ['candidates_path', 'Candidates Path'],
  ['applications_path', 'Applications Path'],
  ['application_detail_path', 'Application Detail Path'],
  ['requisition_detail_path', 'Requisition Detail Path'],
  ['scorecard_push_path', 'Scorecard Push Path'],
  ['stage_update_path', 'Stage Update Path'],
];

const ATS_MAPPING_FIELDS = [
  ['application_id_keys', 'Application ID Keys'],
  ['candidate_object_keys', 'Candidate Object Keys'],
  ['candidate_id_keys', 'Candidate ID Keys'],
  ['candidate_nested_id_keys', 'Candidate Nested ID Keys'],
  ['candidate_name_keys', 'Candidate Name Keys'],
  ['candidate_email_keys', 'Candidate Email Keys'],
  ['resume_text_keys', 'Resume Text Keys'],
  ['resume_nested_text_keys', 'Resume Nested Text Keys'],
  ['job_object_keys', 'Job Object Keys'],
  ['requisition_id_keys', 'Requisition ID Keys'],
  ['requisition_nested_id_keys', 'Requisition Nested ID Keys'],
  ['job_title_keys', 'Job Title Keys'],
  ['job_description_keys', 'Job Description Keys'],
  ['status_keys', 'Status Keys'],
];

const DEFAULT_ATS_PATHS = {
  requisitions_path: '/api/v1/requisitions',
  candidates_path: '/api/v1/candidates',
  applications_path: '/api/v1/applications',
  application_detail_path: '',
  requisition_detail_path: '',
  scorecard_push_path: '/api/v1/applications/{external_id}/scorecards',
  stage_update_path: '/api/v1/applications/{external_id}/stage',
};

const DEFAULT_PROVIDER_PATHS = {
  mynexthire: {
    requisitions_path: '',
    candidates_path: '',
    applications_path: '/core-apis/v1/tracker/offer-accepted-plus/list',
    application_detail_path: '/core-apis/v1/supply/application/object',
    requisition_detail_path: '/core-apis/v1/demand/requisition/object',
    scorecard_push_path: '',
    stage_update_path: '',
  },
};

const settingsRowPropType = PropTypes.shape({
  label: PropTypes.node,
  description: PropTypes.node,
  value: PropTypes.node,
});

const connectorOptionPropType = PropTypes.shape({
  value: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
});

const connectorFormPropType = PropTypes.shape({
  name: PropTypes.string,
  status: PropTypes.string,
  base_url: PropTypes.string,
  auth_type: PropTypes.string,
  auth_token_env: PropTypes.string,
  client_id_env: PropTypes.string,
  client_secret_env: PropTypes.string,
  token_url_env: PropTypes.string,
  token_auth_method: PropTypes.string,
  scope: PropTypes.string,
  webhook_secret_env: PropTypes.string,
});

const connectorPropType = PropTypes.shape({
  provider: PropTypes.string,
  name: PropTypes.string,
  status: PropTypes.string,
  auth_type: PropTypes.string,
  ready_for_sync: PropTypes.bool,
  base_url_configured: PropTypes.bool,
  oauth_client_configured: PropTypes.bool,
  client_header_configured: PropTypes.bool,
  auth_token_configured: PropTypes.bool,
  webhook_secret_configured: PropTypes.bool,
  token_url_configured: PropTypes.bool,
  client_id_env: PropTypes.string,
  client_secret_env: PropTypes.string,
  auth_token_env: PropTypes.string,
  settings: PropTypes.shape({
    config_source: PropTypes.string,
    app_connect_account: PropTypes.string,
  }),
});

const connectorResultPropType = PropTypes.shape({
  type: PropTypes.string,
  at: PropTypes.string,
  error: PropTypes.node,
  data: PropTypes.shape({
    dry_run: PropTypes.bool,
    status: PropTypes.string,
    requisitions_imported: PropTypes.number,
    candidates_imported: PropTypes.number,
    applications_imported: PropTypes.number,
    records_read: PropTypes.number,
    skipped: PropTypes.number,
    validated: PropTypes.string,
    checks: PropTypes.arrayOf(
      PropTypes.shape({
        capability: PropTypes.string,
        status: PropTypes.string,
        error: PropTypes.node,
        records: PropTypes.number,
      })
    ),
  }),
});

function connectorToForm(connector = {}) {
  const settings = connector.settings || {};
  const defaultPaths = DEFAULT_PROVIDER_PATHS[connector.provider] || DEFAULT_ATS_PATHS;

  return {
    name: connector.name || formatLabel(connector.provider),
    status: connector.status || 'disabled',
    base_url: connector.base_url || settings.base_url || '',
    auth_type: connector.auth_type || settings.auth_type || 'bearer_token',
    auth_token_env: connector.auth_token_env || '',
    client_id_env: connector.client_id_env || settings.client_id_env || '',
    client_secret_env: connector.client_secret_env || settings.client_secret_env || '',
    token_url_env: connector.token_url_env || settings.token_url_env || '',
    token_auth_method: settings.token_auth_method || 'client_secret_basic',
    scope: settings.scope || '',
    webhook_secret_env: connector.webhook_secret_env || '',
    requisitions_path: settings.requisitions_path ?? defaultPaths.requisitions_path,
    candidates_path: settings.candidates_path ?? defaultPaths.candidates_path,
    applications_path: settings.applications_path ?? defaultPaths.applications_path,
    application_detail_path:
      settings.application_detail_path ?? defaultPaths.application_detail_path,
    requisition_detail_path:
      settings.requisition_detail_path ?? defaultPaths.requisition_detail_path,
    scorecard_push_path: settings.scorecard_push_path ?? defaultPaths.scorecard_push_path,
    stage_update_path: settings.stage_update_path ?? defaultPaths.stage_update_path,
    ...Object.fromEntries(ATS_MAPPING_FIELDS.map(([field]) => [field, settings[field] || ''])),
  };
}

function connectorFormPayload(form) {
  const settings = {
    auth_type: form.auth_type,
    requisitions_path: form.requisitions_path,
    candidates_path: form.candidates_path,
    applications_path: form.applications_path,
    application_detail_path: form.application_detail_path,
    requisition_detail_path: form.requisition_detail_path,
    scorecard_push_path: form.scorecard_push_path,
    stage_update_path: form.stage_update_path,
  };
  ATS_MAPPING_FIELDS.forEach(([field]) => {
    if (form[field]) {
      settings[field] = form[field];
    }
  });

  if (form.auth_type === 'oauth_client_credentials' || form.auth_type === 'client_headers') {
    settings.client_id_env = form.client_id_env;
    settings.client_secret_env = form.client_secret_env;
  }

  if (form.auth_type === 'oauth_client_credentials') {
    settings.token_url_env = form.token_url_env;
    settings.scope = form.scope;
    settings.token_auth_method = form.token_auth_method;
  }

  return {
    name: form.name,
    status: form.status,
    base_url: form.base_url,
    auth_token_env: form.auth_type === 'bearer_token' ? form.auth_token_env : '',
    webhook_secret_env: form.webhook_secret_env,
    settings,
  };
}

function statusBadge(value) {
  return (
    <Badge
      variant={value ? 'success' : 'outline'}
      className={value ? 'border-green-300 bg-green-50 text-green-800' : ''}
    >
      {value ? 'Configured' : 'Not configured'}
    </Badge>
  );
}

function readinessBadge(connector) {
  const ready = Boolean(connector?.ready_for_sync);
  const disabled = connector?.status !== 'active';

  if (ready) {
    return (
      <Badge variant="success" className="border-green-300 bg-green-50 text-green-800">
        Ready
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className={
        disabled
          ? 'border-slate-200 bg-slate-50 text-slate-700'
          : 'border-amber-200 bg-amber-50 text-amber-800'
      }
    >
      {disabled ? 'Disabled' : 'Needs config'}
    </Badge>
  );
}

function connectorMissingItems(connector) {
  const missing = [];

  if (connector?.status !== 'active') missing.push('active status');
  if (!connector?.base_url_configured) missing.push('tenant base URL');

  if (connector?.auth_type === 'oauth_client_credentials') {
    if (!connector?.oauth_client_configured) missing.push('OAuth client env values');
    if (!connector?.token_url_configured) missing.push('token URL');
  } else if (connector?.auth_type === 'client_headers') {
    if (!connector?.client_header_configured) missing.push('client header env values');
  } else if (!connector?.auth_token_configured) {
    missing.push('bearer token env value');
  }

  return missing;
}

function connectorResultSummary(result) {
  if (!result) return null;

  if (result.error) {
    return (
      <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
        {result.error}
      </div>
    );
  }

  const data = result.data || {};

  if (result.type === 'sync' || result.type === 'preview') {
    const preview = Boolean(data.dry_run) || result.type === 'preview';
    return (
      <div className="grid gap-2 rounded-md border bg-muted/30 p-3 text-sm sm:grid-cols-5">
        <div>
          <div className="text-xs uppercase text-muted-foreground">Status</div>
          <div className="font-medium">{formatLabel(data.status)}</div>
        </div>
        <div>
          <div className="text-xs uppercase text-muted-foreground">
            {preview ? 'Requisitions Ready' : 'Requisitions'}
          </div>
          <div className="font-medium">{data.requisitions_imported ?? 0}</div>
        </div>
        <div>
          <div className="text-xs uppercase text-muted-foreground">
            {preview ? 'Candidates Ready' : 'Candidates'}
          </div>
          <div className="font-medium">{data.candidates_imported ?? 0}</div>
        </div>
        <div>
          <div className="text-xs uppercase text-muted-foreground">
            {preview ? 'Applications Ready' : 'Applications'}
          </div>
          <div className="font-medium">{data.applications_imported ?? 0}</div>
        </div>
        <div>
          <div className="text-xs uppercase text-muted-foreground">
            {preview ? 'Records Read' : 'Skipped'}
          </div>
          <div className="font-medium">
            {preview ? (data.records_read ?? 0) : (data.skipped ?? 0)}
          </div>
        </div>
      </div>
    );
  }

  const checks = Array.isArray(data.checks) ? data.checks : [];

  return (
    <div className="space-y-2 rounded-md border bg-muted/30 p-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium">Validation {formatLabel(data.status)}</span>
        <span className="text-xs text-muted-foreground">{data.validated || result.at}</span>
      </div>
      {checks.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {checks.map((check) => (
            <div key={check.capability} className="rounded-md border bg-background p-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{formatLabel(check.capability)}</span>
                <Badge
                  variant={check.status === 'ok' ? 'success' : 'outline'}
                  className={
                    check.status === 'ok'
                      ? 'border-green-300 bg-green-50 text-green-800'
                      : 'border-red-200 bg-red-50 text-red-800'
                  }
                >
                  {formatLabel(check.status)}
                </Badge>
              </div>
              {check.error && <div className="mt-1 text-red-700">{check.error}</div>}
              {check.records !== undefined && (
                <div className="mt-1 text-muted-foreground">{check.records} records</div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SettingsCard({ title, description, rows }) {
  return (
    <Card hoverable={false} className="rounded-lg">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-4 rounded-md border p-3"
          >
            <div>
              <div className="text-sm font-medium">{row.label}</div>
              {row.description && (
                <div className="mt-1 text-xs text-muted-foreground">{row.description}</div>
              )}
            </div>
            <div className="text-right text-sm font-medium">{row.value}</div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
SettingsCard.propTypes = {
  title: PropTypes.node,
  description: PropTypes.node,
  rows: PropTypes.arrayOf(settingsRowPropType),
};

function ConnectorFormField({ id, label, value, onChange, placeholder = '' }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs uppercase text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        value={value || ''}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
ConnectorFormField.propTypes = {
  id: PropTypes.string,
  label: PropTypes.node,
  value: PropTypes.node,
  onChange: PropTypes.func,
  placeholder: PropTypes.string,
};

function ConnectorSelectField({ label, value, onChange, options }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs uppercase text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger showChevron>
          <SelectValue>{options.find((option) => option.value === value)?.label}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
ConnectorSelectField.propTypes = {
  label: PropTypes.node,
  value: PropTypes.string,
  onChange: PropTypes.func,
  options: PropTypes.arrayOf(connectorOptionPropType),
};

function ATSConnectorEditForm({ connector, form, onChange, onSave, onCancel, saving }) {
  const provider = connector?.provider;
  const oauthMode = form.auth_type === 'oauth_client_credentials';
  const clientHeaderMode = form.auth_type === 'client_headers';
  const clientCredentialMode = oauthMode || clientHeaderMode;

  return (
    <div className="space-y-4 rounded-md border bg-muted/20 p-4">
      <div className="grid gap-3 md:grid-cols-2">
        <ConnectorFormField
          id={`${provider}-name`}
          label="Name"
          value={form.name}
          onChange={(value) => onChange('name', value)}
        />
        <ConnectorSelectField
          label="Status"
          value={form.status}
          onChange={(value) => onChange('status', value)}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'disabled', label: 'Disabled' },
          ]}
        />
        <ConnectorFormField
          id={`${provider}-base-url`}
          label="Base URL"
          value={form.base_url}
          placeholder="https://tenant-api.example.com"
          onChange={(value) => onChange('base_url', value)}
        />
        <ConnectorSelectField
          label="Auth Type"
          value={form.auth_type}
          onChange={(value) => onChange('auth_type', value)}
          options={[
            { value: 'client_headers', label: 'MyNextHire Gateway Headers' },
            { value: 'oauth_client_credentials', label: 'OAuth Client Credentials' },
            { value: 'bearer_token', label: 'Bearer Token' },
          ]}
        />
      </div>

      {clientCredentialMode ? (
        <div className="grid gap-3 md:grid-cols-2">
          <ConnectorFormField
            id={`${provider}-client-id-env`}
            label="Client ID Env Var"
            value={form.client_id_env}
            placeholder="TA_MYNEXTHIRE_CLIENT_ID"
            onChange={(value) => onChange('client_id_env', value)}
          />
          <ConnectorFormField
            id={`${provider}-client-secret-env`}
            label="Client Secret Env Var"
            value={form.client_secret_env}
            placeholder="TA_MYNEXTHIRE_CLIENT_SECRET"
            onChange={(value) => onChange('client_secret_env', value)}
          />
          {oauthMode && (
            <>
              <ConnectorFormField
                id={`${provider}-token-url-env`}
                label="Token URL Env Var"
                value={form.token_url_env}
                placeholder="TA_MYNEXTHIRE_TOKEN_URL"
                onChange={(value) => onChange('token_url_env', value)}
              />
              <ConnectorSelectField
                label="Token Auth"
                value={form.token_auth_method}
                onChange={(value) => onChange('token_auth_method', value)}
                options={[
                  { value: 'client_secret_basic', label: 'Client Secret Basic' },
                  { value: 'client_secret_post', label: 'Client Secret Post' },
                ]}
              />
              <ConnectorFormField
                id={`${provider}-scope`}
                label="Scope"
                value={form.scope}
                onChange={(value) => onChange('scope', value)}
              />
            </>
          )}
          <ConnectorFormField
            id={`${provider}-webhook-secret-env`}
            label="Webhook Secret Env Var"
            value={form.webhook_secret_env}
            placeholder="TA_MYNEXTHIRE_WEBHOOK_SECRET"
            onChange={(value) => onChange('webhook_secret_env', value)}
          />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <ConnectorFormField
            id={`${provider}-auth-token-env`}
            label="Bearer Token Env Var"
            value={form.auth_token_env}
            placeholder="TA_MYNEXTHIRE_API_TOKEN"
            onChange={(value) => onChange('auth_token_env', value)}
          />
          <ConnectorFormField
            id={`${provider}-webhook-secret-env`}
            label="Webhook Secret Env Var"
            value={form.webhook_secret_env}
            placeholder="TA_MYNEXTHIRE_WEBHOOK_SECRET"
            onChange={(value) => onChange('webhook_secret_env', value)}
          />
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {ATS_PATH_FIELDS.map(([field, label]) => (
          <ConnectorFormField
            key={field}
            id={`${provider}-${field}`}
            label={label}
            value={form[field]}
            onChange={(value) => onChange(field, value)}
          />
        ))}
      </div>

      {provider === 'mynexthire' && (
        <div className="space-y-3">
          <h4 className="text-sm font-medium text-foreground">Field Mapping</h4>
          <div className="grid gap-3 md:grid-cols-2">
            {ATS_MAPPING_FIELDS.map(([field, label]) => (
              <ConnectorFormField
                key={field}
                id={`${provider}-${field}`}
                label={label}
                value={form[field]}
                onChange={(value) => onChange(field, value)}
              />
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <ActionButton variant="outline" icon={X} onClick={onCancel} disabled={saving}>
          Cancel
        </ActionButton>
        <ActionButton icon={Save} loading={saving} onClick={onSave}>
          Save
        </ActionButton>
      </div>
    </div>
  );
}
ATSConnectorEditForm.propTypes = {
  connector: connectorPropType,
  form: connectorFormPropType,
  onChange: PropTypes.func,
  onSave: PropTypes.func,
  onCancel: PropTypes.func,
  saving: PropTypes.bool,
};

function ATSConnectorPanel({
  connector,
  form,
  editing,
  result,
  actioning,
  onEdit,
  onCancelEdit,
  onFormChange,
  onSave,
  onValidate,
  onPreview,
  onSync,
}) {
  const missing = connectorMissingItems(connector);
  const provider = connector?.provider;
  const isSaving = actioning === `${provider}-save`;
  const isValidating = actioning === `${provider}-validate`;
  const isPreviewing = actioning === `${provider}-preview`;
  const isSyncing = actioning === `${provider}-sync`;
  const ready = Boolean(connector?.ready_for_sync);
  const configSource = connector?.settings?.config_source || 'ta_connector';
  const appConnectAccount = connector?.settings?.app_connect_account;

  return (
    <Card hoverable={false} className="rounded-lg">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Plug className="h-5 w-5" />
              {connector?.name || formatLabel(provider)}
            </CardTitle>
            <CardDescription>ATS connector status and controlled data import</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            {readinessBadge(connector)}
            <Badge variant="outline">{formatLabel(connector?.auth_type)}</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <div className="rounded-md border p-3">
            <div className="text-xs uppercase text-muted-foreground">Config Source</div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge variant="outline">{formatLabel(configSource)}</Badge>
              {configSource === 'app_connect' && (
                <Button asChild variant="link" size="sm" className="h-auto p-0">
                  <Link to="/settings/integration?app=mynexthire">Open App Connect</Link>
                </Button>
              )}
            </div>
          </div>
          <div className="rounded-md border p-3">
            <div className="text-xs uppercase text-muted-foreground">Base URL</div>
            <div className="mt-1">{statusBadge(connector?.base_url_configured)}</div>
          </div>
          <div className="rounded-md border p-3">
            <div className="text-xs uppercase text-muted-foreground">Credentials</div>
            <div className="mt-1">
              {statusBadge(
                connector?.auth_type === 'oauth_client_credentials'
                  ? connector?.oauth_client_configured
                  : connector?.auth_type === 'client_headers'
                    ? connector?.client_header_configured
                    : connector?.auth_token_configured
              )}
            </div>
          </div>
          <div className="rounded-md border p-3">
            <div className="text-xs uppercase text-muted-foreground">Webhook Secret</div>
            <div className="mt-1">{statusBadge(connector?.webhook_secret_configured)}</div>
          </div>
          <div className="rounded-md border p-3">
            <div className="text-xs uppercase text-muted-foreground">Client ID Env</div>
            <div className="mt-1 break-words text-sm font-medium">
              {connector?.client_id_env ||
                (configSource === 'app_connect' ? 'Stored in App Connect' : '—')}
            </div>
          </div>
          <div className="rounded-md border p-3">
            <div className="text-xs uppercase text-muted-foreground">Secret Env</div>
            <div className="mt-1 break-words text-sm font-medium">
              {connector?.client_secret_env ||
                connector?.auth_token_env ||
                (configSource === 'app_connect' ? 'Stored in App Connect' : '—')}
            </div>
          </div>
          {configSource === 'app_connect' && (
            <div className="rounded-md border p-3">
              <div className="text-xs uppercase text-muted-foreground">App Connect Account</div>
              <div className="mt-1 break-words text-sm font-medium">
                {appConnectAccount || 'Configured'}
              </div>
            </div>
          )}
          <div className="rounded-md border p-3">
            <div className="text-xs uppercase text-muted-foreground">Token URL</div>
            <div className="mt-1">
              {connector?.auth_type === 'oauth_client_credentials' ? (
                statusBadge(connector?.token_url_configured)
              ) : (
                <Badge variant="outline">Not required</Badge>
              )}
            </div>
          </div>
        </div>

        {missing.length > 0 && (
          <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>Blocked by {missing.join(', ')}.</div>
          </div>
        )}

        {editing && (
          <ATSConnectorEditForm
            connector={connector}
            form={form}
            onChange={(field, value) => onFormChange(provider, field, value)}
            onSave={() => onSave(provider)}
            onCancel={onCancelEdit}
            saving={isSaving}
          />
        )}

        <div className="flex flex-wrap gap-2">
          {!editing && (
            <ActionButton
              variant="outline"
              loading={false}
              disabled={Boolean(actioning)}
              icon={Wrench}
              onClick={() => onEdit(connector)}
            >
              Configure
            </ActionButton>
          )}
          <ActionButton
            variant="outline"
            loading={isValidating}
            disabled={!ready || isSyncing || isPreviewing || editing}
            icon={CheckCircle2}
            onClick={() => onValidate(provider)}
          >
            Validate
          </ActionButton>
          <ActionButton
            variant="outline"
            loading={isPreviewing}
            disabled={!ready || isValidating || isSyncing || editing}
            icon={ShieldCheck}
            onClick={() => onPreview(provider)}
          >
            Preview Sync
          </ActionButton>
          <ActionButton
            loading={isSyncing}
            disabled={!ready || isValidating || isPreviewing || editing}
            icon={Download}
            onClick={() => onSync(provider)}
          >
            Sync Data
          </ActionButton>
        </div>

        {connectorResultSummary(result)}
      </CardContent>
    </Card>
  );
}
ATSConnectorPanel.propTypes = {
  connector: connectorPropType,
  form: connectorFormPropType,
  editing: PropTypes.bool,
  result: connectorResultPropType,
  actioning: PropTypes.string,
  onEdit: PropTypes.func,
  onCancelEdit: PropTypes.func,
  onFormChange: PropTypes.func,
  onSave: PropTypes.func,
  onValidate: PropTypes.func,
  onPreview: PropTypes.func,
  onSync: PropTypes.func,
};

function InterviewSettings() {
  const [settings, setSettings] = useState(null);
  const [connectors, setConnectors] = useState([]);
  const [editingConnector, setEditingConnector] = useState('');
  const [connectorForms, setConnectorForms] = useState({});
  const [connectorResults, setConnectorResults] = useState({});
  const [purgeResult, setPurgeResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsResult, connectorsResult] = await Promise.allSettled([
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.SETTINGS),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.ATS_CONNECTORS),
      ]);

      if (settingsResult.status === 'fulfilled') {
        setSettings(settingsResult.value.data);
      } else {
        toast.error(
          apiErrorMessage(settingsResult.reason, 'Failed to load Talent Assurance settings')
        );
      }

      if (connectorsResult.status === 'fulfilled') {
        setConnectors(normalizeList(connectorsResult.value));
      } else {
        setConnectors([]);
        toast.error(
          apiErrorMessage(connectorsResult.reason, 'Failed to load ATS connector status')
        );
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load Talent Assurance settings'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runRetention = async (dryRun) => {
    setActioning(dryRun ? 'dry-run' : 'purge');
    try {
      const res = await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.RETENTION_PURGE, {
        dry_run: dryRun,
      });
      setPurgeResult(res.data);
      toast.success(dryRun ? 'Retention dry-run complete' : 'Retention purge complete');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Retention command failed'));
    } finally {
      setActioning('');
    }
  };

  const beginConnectorEdit = (connector) => {
    if (!connector?.provider) return;
    setConnectorForms((current) => ({
      ...current,
      [connector.provider]: connectorToForm(connector),
    }));
    setEditingConnector(connector.provider);
  };

  const cancelConnectorEdit = () => {
    setEditingConnector('');
  };

  const updateConnectorForm = (provider, field, value) => {
    setConnectorForms((current) => ({
      ...current,
      [provider]: {
        ...current[provider],
        [field]: value,
      },
    }));
  };

  const saveConnectorConfig = async (provider) => {
    const form = connectorForms[provider];

    if (!form) return;

    setActioning(`${provider}-save`);
    try {
      const res = await interviewApiClient.put(
        API_ENDPOINTS.INTERVIEW.ATS_CONNECTOR(provider),
        connectorFormPayload(form)
      );

      setConnectors((current) =>
        current.map((connector) => (connector.provider === provider ? res.data : connector))
      );
      setConnectorResults((current) => ({
        ...current,
        [provider]: null,
      }));
      setEditingConnector('');
      toast.success('ATS connector saved');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save ATS connector'));
    } finally {
      setActioning('');
    }
  };

  const runConnectorAction = async (provider, type) => {
    const key = `${provider}-${type}`;
    setActioning(key);
    try {
      const endpoint =
        type === 'validate'
          ? API_ENDPOINTS.INTERVIEW.ATS_VALIDATE(provider)
          : API_ENDPOINTS.INTERVIEW.ATS_SYNC(provider);
      const res = await interviewApiClient.post(
        endpoint,
        type === 'preview' ? { dry_run: true } : undefined
      );

      setConnectorResults((current) => ({
        ...current,
        [provider]: {
          type,
          at: new Date().toISOString(),
          data: res.data,
        },
      }));
      toast.success(
        type === 'validate'
          ? 'ATS validation complete'
          : type === 'preview'
            ? 'ATS sync preview complete'
            : 'ATS sync complete'
      );
      await load();
    } catch (error) {
      const message = apiErrorMessage(
        error,
        type === 'validate'
          ? 'ATS validation failed'
          : type === 'preview'
            ? 'ATS sync preview failed'
            : 'ATS sync failed'
      );

      setConnectorResults((current) => ({
        ...current,
        [provider]: {
          type,
          at: new Date().toISOString(),
          error: message,
        },
      }));
      toast.error(message);
    } finally {
      setActioning('');
    }
  };

  if (loading) return <LoadingDetail rows={6} />;

  const teams = settings?.teams || {};
  const model = settings?.model || {};
  const documents = settings?.documents || {};
  const retention = settings?.retention || {};

  return (
    <DetailShell
      backTo="/interview/dashboard"
      backLabel="Talent Assurance"
      title="Talent Assurance Settings"
      subtitle="Operational configuration for Phase 1 manual interview workflows"
      icon={Settings}
      actions={
        <ActionButton variant="outline" loading={loading} icon={RefreshCw} onClick={load}>
          Refresh
        </ActionButton>
      }
    >
      <InfoGrid
        items={[
          { label: 'Teams transcript mode', value: formatLabel(teams.transcript_mode) },
          { label: 'Model provider', value: model.provider },
          { label: 'Model', value: model.model },
          { label: 'Max upload', value: `${documents.max_upload_mb || 0} MB` },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <SettingsCard
          title="Microsoft Teams"
          description="Meeting scheduling and transcript fetch configuration"
          rows={[
            { label: 'Graph token', value: statusBadge(teams.graph_configured) },
            { label: 'Organizer user', value: statusBadge(teams.organizer_configured) },
            { label: 'Graph base URL', value: teams.graph_base_url || '—' },
            { label: 'Raw recordings stored', value: teams.recordings_stored ? 'Yes' : 'No' },
          ]}
        />

        <SettingsCard
          title="Model Provider"
          description="Structured extraction, interview plan, and scorecard workflow backend"
          rows={[
            { label: 'Endpoint', value: statusBadge(model.endpoint_configured) },
            { label: 'Provider', value: model.provider || '—' },
            { label: 'Model', value: model.model || '—' },
            { label: 'Mandatory mode', value: model.mandatory ? 'Enabled' : 'Fallback allowed' },
            { label: 'Timeout', value: `${model.timeout_seconds || 0}s` },
          ]}
        />

        <SettingsCard
          title="Document Ingestion"
          description="CV/JD extraction and upload safeguards"
          rows={[
            { label: 'Docling extractor', value: statusBadge(documents.docling_configured) },
            { label: 'Malware scanner', value: statusBadge(documents.malware_scan_configured) },
            { label: 'Scan required', value: documents.malware_scan_required ? 'Yes' : 'No' },
            { label: 'Max upload', value: `${documents.max_upload_mb || 0} MB` },
          ]}
        />

        <Card hoverable={false} className="rounded-lg">
          <CardHeader>
            <CardTitle>Retention</CardTitle>
            <CardDescription>Audited purge controls for sensitive TA data</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              {Object.entries(retention).map(([key, value]) => (
                <div key={key} className="rounded-md border p-3">
                  <div className="text-xs uppercase text-muted-foreground">{formatLabel(key)}</div>
                  <div className="mt-1 font-medium">{value} days</div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <ActionButton
                variant="outline"
                loading={actioning === 'dry-run'}
                icon={ShieldCheck}
                onClick={() => runRetention(true)}
              >
                Dry Run
              </ActionButton>
              <ActionButton
                variant="destructive"
                loading={actioning === 'purge'}
                icon={Trash2}
                onClick={() => runRetention(false)}
              >
                Purge Expired
              </ActionButton>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold text-foreground">ATS Connectors</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            MyNextHire and Workday imports are environment-backed and audited.
          </p>
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          {connectors.map((connector) => (
            <ATSConnectorPanel
              key={connector.provider}
              connector={connector}
              form={connectorForms[connector.provider] || connectorToForm(connector)}
              editing={editingConnector === connector.provider}
              result={connectorResults[connector.provider]}
              actioning={actioning}
              onEdit={beginConnectorEdit}
              onCancelEdit={cancelConnectorEdit}
              onFormChange={updateConnectorForm}
              onSave={saveConnectorConfig}
              onValidate={(provider) => runConnectorAction(provider, 'validate')}
              onPreview={(provider) => runConnectorAction(provider, 'preview')}
              onSync={(provider) => runConnectorAction(provider, 'sync')}
            />
          ))}
          {connectors.length === 0 && (
            <div className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
              No ATS connector status is available.
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <JsonBlock title="Scorecard Rubric" value={settings?.score_rubric} />
        <JsonBlock title="Last Retention Result" value={purgeResult || {}} />
      </div>
    </DetailShell>
  );
}

export default InterviewSettings;
