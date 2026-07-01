import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Search, Plus, Trash2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import ApiKeysTable from './ApiKeysTable';
import { ViewApiKeyCard } from './ViewApiKeyDialog';
import CreateApiKeyCard from './CreateApiKeyCard';
import { ApiKeySuccessDialog } from './ApiKeySuccessDialog';
import { toast } from 'sonner';
import {
  createProviderKey,
  getProviderKeys,
  updateProviderKey,
  deleteProviderKey,
} from '@/services/apiService';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { useTranslation } from 'react-i18next';

const getApiKeyIdentifier = (key) => {
  if (!key) return null;
  if (key.key_name) return key.key_name;
  if (key.name) return key.name;
  if (key.id !== undefined && key.id !== null) return String(key.id);
  return null;
};

const decodeRouteKey = (value) => {
  if (!value) return null;

  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const findApiKeyByRoute = (apiKeys, routeKey) => {
  const decodedKey = decodeRouteKey(routeKey);
  if (!decodedKey) return { decodedKey: null, matchedKey: null };

  return {
    decodedKey,
    matchedKey: apiKeys.find((key) => getApiKeyIdentifier(key) === decodedKey) ?? null,
  };
};

const getApiKeyFormValues = (apiKey) => ({
  apiKeyName: apiKey?.key_name || apiKey?.name || '',
  description: apiKey?.description || apiKey?.display_name || '',
  provider: apiKey?.provider || '',
  providerApiKey: '',
  providerModels: Array.isArray(apiKey?.allowed_models) ? apiKey.allowed_models : [],
});

const getCreateFormInitialValues = () => ({
  apiKeyName: '',
  description: '',
  provider: '',
  providerApiKey: '',
  providerModels: [],
});

const applyProviderModelSelection = (requestBody, providerModels) => {
  if (providerModels && Array.isArray(providerModels) && providerModels.length > 0) {
    requestBody.allow_all_models = false;
    requestBody.allowed_models = providerModels;
  } else {
    requestBody.allow_all_models = true;
    requestBody.allowed_models = [];
  }
  return requestBody;
};

const buildUpdateProviderKeyBody = (createForm) => {
  const reqBody = {
    display_name: createForm.apiKeyName,
    api_key_name: createForm.apiKeyName,
    description: createForm.description,
    allow_all_models: true,
    allowed_models: [],
  };

  applyProviderModelSelection(reqBody, createForm.providerModels);

  if (createForm.providerApiKey && (createForm.providerApiKey || '').trim()) {
    reqBody.api_key = createForm.providerApiKey;
  }

  return reqBody;
};

const buildCreateProviderKeyBody = (createForm) => {
  const reqBody = {
    provider: createForm.provider,
    api_key_name: createForm.apiKeyName,
    display_name: createForm.apiKeyName,
    api_key: createForm.providerApiKey,
    allow_all_models: true,
    allowed_models: [],
    description: createForm.description,
  };

  return applyProviderModelSelection(reqBody, createForm.providerModels);
};

function KeySection({ routeAction: _routeAction = null }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter] = useState('all');
  const [showCreateCard, setShowCreateCard] = useState(false);
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'view'
  const [selectedApiKey, setSelectedApiKey] = useState(null);
  const [apiKeys, setApiKeys] = useState([]);
  const [loading, setLoading] = useState(false);
  const [createForm, setCreateForm] = useState({
    apiKeyName: '',
    description: '',
    provider: '',
    providerApiKey: '',
    providerModels: [],
  });
  const [editingKey, setEditingKey] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successDialogOpen, setSuccessDialogOpen] = useState(false);
  const [createdApiKey, setCreatedApiKey] = useState(null);
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [selectionResetKey, setSelectionResetKey] = useState(0);
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const { tabName, tabAction, tabSubAction } = useParams();
  const [activeKeyName, setActiveKeyName] = useState(null);
  const { t } = useTranslation('settings');

  const resolveKeyIdentifier = useCallback((key) => getApiKeyIdentifier(key), []);

  const fetchApiKeys = useCallback(async () => {
    try {
      setLoading(true);
      const response = await getProviderKeys();
      const data = response?.data?.data || [];
      setApiKeys(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch API keys:', err);
      toast.error('Failed to load API keys');
    } finally {
      setLoading(false);
    }
  }, []);

  const resetCreateForm = () => {
    setCreateForm(getCreateFormInitialValues());
  };

  useEffect(() => {
    fetchApiKeys();
  }, [fetchApiKeys, createdApiKey]);

  // React to route-driven actions (create/view) when page is loaded via route
  useEffect(() => {
    // CREATE mode
    if (tabAction === 'create') {
      resetCreateForm();
      setEditingKey(null);
      setShowCreateCard(true);
      setViewMode('table');
      setSelectedApiKey(null);
      setActiveKeyName(null);
      return;
    }

    // EDIT mode
    if (tabAction === 'edit') {
      setShowCreateCard(true);
      setViewMode('table');
      setSelectedApiKey(null);
      setActiveKeyName(null);

      // If page is loaded directly via /edit route, derive form data from apiKeys
      if (!editingKey && tabSubAction && apiKeys.length > 0) {
        const { matchedKey } = findApiKeyByRoute(apiKeys, tabSubAction);

        if (matchedKey) {
          setEditingKey(matchedKey);
          setCreateForm(getApiKeyFormValues(matchedKey));
        } else {
          resetCreateForm();
        }
      }

      return;
    }

    // VIEW mode
    if (tabAction === 'view') {
      setShowCreateCard(false);
      setViewMode('view');

      if (tabSubAction) {
        const { decodedKey, matchedKey } = findApiKeyByRoute(apiKeys, tabSubAction);
        setActiveKeyName(decodedKey);

        setSelectedApiKey(matchedKey ?? null);
      } else {
        setSelectedApiKey(null);
        setActiveKeyName(null);
      }

      return;
    }

    // DEFAULT
    setShowCreateCard(false);
    setViewMode('table');
    setSelectedApiKey(null);
    setActiveKeyName(null);
  }, [tabName, tabAction, tabSubAction, apiKeys, editingKey]);

  const navigate = useNavigate();

  const handleCreateKey = () => {
    resetCreateForm();
    setEditingKey(null);
    navigate('/settings/api-keys/create', { replace: true });
    setShowCreateCard(true);
  };

  const handleCreateCardChange = ({ field, value }) => {
    setCreateForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleCreateCancel = () => {
    resetCreateForm();
    navigate('/settings/api-keys', { replace: true });
    setShowCreateCard(false);
    setEditingKey(null);
  };

  const handleCreateSubmit = async () => {
    // Validation is handled in CreateApiKeyCard, so assume valid here
    try {
      setIsSubmitting(true);

      // If editingKey is set, run update flow
      if (editingKey) {
        const keyNameToUpdate = editingKey.key_name || editingKey.name || editingKey.api_key_name;
        const reqBody = buildUpdateProviderKeyBody(createForm);

        const response = await updateProviderKey(reqBody);
        const data = response?.data;
        if (!data) throw new Error('No data returned');

        // Update the key in local state
        setApiKeys((prev) =>
          prev.map((k) => {
            if (
              k.id === editingKey.id ||
              k.key_name === keyNameToUpdate ||
              k.name === keyNameToUpdate
            ) {
              return {
                ...k,
                key_name: reqBody.api_key_name,
                display_name: reqBody.display_name,
                description: reqBody.description,
                allowed_models: reqBody.allowed_models,
                allow_all_models: reqBody.allow_all_models,
                updated_at: data.updated_at || data.updated_on || new Date().toISOString(),
              };
            }
            return k;
          })
        );

        toast.success('API key updated');
        resetCreateForm();
        setEditingKey(null);
        setShowCreateCard(false);
      } else {
        // Create flow
        const reqBody = buildCreateProviderKeyBody(createForm);

        // Call API using project convention
        const response = await createProviderKey(reqBody);
        const data = response?.data;
        if (!data) throw new Error('No data returned');

        // After creating, trigger a server fetch to reload the table data
        // (avoid inserting local data to keep server as the source of truth)
        setCreatedApiKey({
          name: reqBody.api_key_name.trim(),
          key: data.api_key || reqBody.api_key,
        });
        setSuccessDialogOpen(true);
        resetCreateForm();
        setShowCreateCard(false);
      }
    } catch (err) {
      console.error('Failed to create/update API key:', err);
      toast.error('Failed to create/update API key');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleView = (apiKey) => {
    const identifier = resolveKeyIdentifier(apiKey);
    if (identifier) {
      navigate(`/settings/api-keys/view/${encodeURIComponent(identifier)}`, { replace: true });
      setActiveKeyName(identifier);
    }
    setSelectedApiKey(apiKey);
    setShowCreateCard(false);
    setViewMode('view');
  };

  const handleBackToTable = () => {
    navigate('/settings/api-keys', { replace: true });
    setViewMode('table');
    setSelectedApiKey(null);
    setActiveKeyName(null);
  };

  const handleAssignUser = () => {
    // Assign user is intentionally a no-op until the API action is available.
  };

  const handleEdit = (apiKey) => {
    // Open the create card pre-filled with table data for editing
    const prefill = getApiKeyFormValues(apiKey);
    navigate(`/settings/api-keys/edit/${apiKey.key_name}`, { replace: true });
    setCreateForm(prefill);
    setEditingKey(apiKey);
    setShowCreateCard(true);
  };

  const handleDisable = () => {
    // Disable is intentionally a no-op until the API action is available.
  };

  const handleDelete = () => {
    fetchApiKeys();
    setSelectedKeys([]);
    setSelectionResetKey((prev) => prev + 1);
  };

  const handleBulkDeleteConfirm = async () => {
    if (!selectedKeys.length) return;
    const keysToDelete = selectedKeys
      .map((key) => key.key_name || key.id || key.name || key.api_key_name)
      .filter(Boolean);
    if (keysToDelete.length === 0) {
      toast.error('Could not determine which API keys to delete');
      setBulkDeleteDialogOpen(false);
      return;
    }
    setIsBulkDeleting(true);
    try {
      await Promise.all(keysToDelete.map((key) => deleteProviderKey(key)));
      toast.success('Selected API keys deleted');
      setBulkDeleteDialogOpen(false);
      setSelectedKeys([]);
      setSelectionResetKey((prev) => prev + 1);
      fetchApiKeys();
    } catch (err) {
      console.error('Failed to delete selected API keys:', err);
      toast.error('Failed to delete selected API keys');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  // Filter API keys based on search and status
  const filteredApiKeys = apiKeys.filter((key) => {
    const matchesSearch =
      key.key_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      key.name?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || key.status === statusFilter;
    return matchesSearch && matchesStatus;
  });
  const showViewCard = showCreateCard === false && viewMode === 'view';
  const showTableCard = showCreateCard === false && viewMode !== 'view';

  return (
    <div className="space-y-6 pl-1">
      {showCreateCard && (
        <CreateApiKeyCard
          apiKeyName={createForm.apiKeyName}
          description={createForm.description}
          provider={createForm.provider}
          providerApiKey={createForm.providerApiKey}
          isSubmitting={isSubmitting}
          onChange={handleCreateCardChange}
          onCancel={handleCreateCancel}
          onCreate={handleCreateSubmit}
          mode={tabAction}
        />
      )}
      {showViewCard && (
        <ViewApiKeyCard
          apiKey={selectedApiKey}
          apiKeyName={activeKeyName}
          onBack={handleBackToTable}
        />
      )}
      {showTableCard && (
        <Card className="border-secondary bg-card hover:bg-card shadow-none hover:shadow-none min-h-[calc(100vh-100px)]">
          <CardHeader className="py-4 border-b border-secondary space-y-0 hidden md:flex">
            <CardTitle className="text-lg text-foreground font-medium">
              {t('apiKey.title', 'API Key')}
            </CardTitle>
            <CardDescription className="text-secondary-foreground">
              {t('apiKey.description', 'Manage your API keys and integration tokens.')}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 pt-4">
            <div className="flex items-center gap-3 justify-between flex-col-reverse sm:flex-row">
              <div className="flex items-center gap-3 flex-wrap w-full">
                <div className="relative sm:w-[300px]">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder={t('apiKey.table.inputSearchPlaceholder', 'Search API Key')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
              {selectedKeys.length > 0 ? (
                <Button
                  onClick={() => setBulkDeleteDialogOpen(true)}
                  className="gap-2 self-end"
                  variant="destructive"
                  disabled={isBulkDeleting}
                >
                  <Trash2 className="h-4 w-4" />
                  {t('apiKey.deleteButton', 'Delete Selected')} ({selectedKeys.length})
                </Button>
              ) : (
                <Button onClick={handleCreateKey} className="gap-2 self-end" variant="primary">
                  <Plus className="h-4 w-4" />
                  {t('apiKey.createButton', 'Create API Key')}
                </Button>
              )}
            </div>

            <ApiKeysTable
              apiKeys={filteredApiKeys}
              loading={loading}
              onView={handleView}
              onAssignUser={handleAssignUser}
              onEdit={handleEdit}
              onDisable={handleDisable}
              onDelete={handleDelete}
              onSelectionChange={setSelectedKeys}
              selectionResetKey={selectionResetKey}
            />
          </CardContent>
        </Card>
      )}

      {createdApiKey && (
        <ApiKeySuccessDialog
          open={successDialogOpen}
          onOpenChange={setSuccessDialogOpen}
          apiKeyData={createdApiKey}
        />
      )}

      <ConfirmDialog
        open={bulkDeleteDialogOpen}
        onClose={(open) => {
          if (isBulkDeleting) return;
          setBulkDeleteDialogOpen(open);
        }}
        onConfirm={handleBulkDeleteConfirm}
        title="Delete selected API keys?"
        description="This action will permanently remove the selected API keys."
        confirmText={isBulkDeleting ? 'Deleting...' : 'Delete Selected'}
        loading={isBulkDeleting}
      />
    </div>
  );
}

KeySection.propTypes = {
  routeAction: PropTypes.string,
};

export default KeySection;
