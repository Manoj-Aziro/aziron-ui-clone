import { useEffect, useState } from 'react';
import { Search, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import ApiKeysTable from './ApiKeysTable';
import { ViewApiKeyCard } from './ViewApiKeyDialog';
import CreateApiKeyCard from './CreateApiKeyCard';
import { ApiKeySuccessDialog } from './ApiKeySuccessDialog';
import { toast } from 'sonner';
import { createProviderKey, getProviderKeys, updateProviderKey } from '@/services/apiService';

function KeySection({ routeAction = null }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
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
  });
  const [editingKey, setEditingKey] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successDialogOpen, setSuccessDialogOpen] = useState(false);
  const [createdApiKey, setCreatedApiKey] = useState(null);

  useEffect(() => {
    const fetchApiKeys = async () => {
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
    };

    fetchApiKeys();
  }, [createdApiKey]);

  // React to route-driven actions (create/view) when page is loaded via route
  useEffect(() => {
    if (routeAction === 'create') {
      resetCreateForm();
      setEditingKey(null);
      setShowCreateCard(true);
      return;
    }

    // if routeAction is present and not 'create', treat it as a key identifier to view
    if (routeAction && routeAction !== 'create' && apiKeys.length > 0) {
      const decoded = decodeURIComponent(routeAction);
      const found = apiKeys.find(
        (k) => k.key_name === decoded || String(k.id) === decoded || k.name === decoded
      );
      if (found) {
        setSelectedApiKey(found);
        setViewMode('view');
      }
    }
  }, [routeAction, apiKeys]);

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

  const resetCreateForm = () => {
    setCreateForm({
      apiKeyName: '',
      description: '',
      provider: '',
      providerApiKey: '',
    });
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
        const reqBody = {
          display_name: createForm.apiKeyName,
          api_key_name: createForm.apiKeyName,
          description: createForm.description,
          allow_all_models: true,
          allowed_models: [],
        };
        if (
          createForm.providerModels &&
          Array.isArray(createForm.providerModels) &&
          createForm.providerModels.length > 0
        ) {
          reqBody.allow_all_models = false;
          reqBody.allowed_models = createForm.providerModels;
        }
        // include provider API key only if supplied (user pasted a new key)
        if (createForm.providerApiKey && (createForm.providerApiKey || '').trim()) {
          reqBody.api_key = createForm.providerApiKey;
        }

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
        const reqBody = {
          provider: createForm.provider,
          api_key_name: createForm.apiKeyName,
          display_name: createForm.apiKeyName,
          api_key: createForm.providerApiKey,
          allow_all_models: true, // adjust if you want to support model selection
          allowed_models: [], // TODO: wire up selected models if needed
          description: createForm.description,
        };
        // If you have model selection, set allow_all_models and allowed_models accordingly
        if (
          createForm.providerModels &&
          Array.isArray(createForm.providerModels) &&
          createForm.providerModels.length > 0
        ) {
          reqBody.allow_all_models = false;
          reqBody.allowed_models = createForm.providerModels;
        } else {
          reqBody.allow_all_models = true;
          reqBody.allowed_models = [];
        }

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
    const keyId = encodeURIComponent(apiKey.key_name || apiKey.id || apiKey.name || '');
    navigate(`/settings/api-keys/${keyId}`, { replace: true });
    setSelectedApiKey(apiKey);
    setViewMode('view');
  };

  const handleBackToTable = () => {
    navigate('/settings/api-keys', { replace: true });
    setViewMode('table');
    setSelectedApiKey(null);
  };

  const handleAssignUser = (apiKey) => {
    // TODO: Implement assign user functionality
  };

  const handleEdit = (apiKey) => {
    // Open the create card pre-filled with table data for editing
    const prefill = {
      apiKeyName: apiKey.key_name || apiKey.name || '',
      description: apiKey.description || apiKey.display_name || '',
      provider: apiKey.provider || '',
      providerApiKey: '', // do not populate secret from table
    };
    setCreateForm(prefill);
    setEditingKey(apiKey);
    setShowCreateCard(true);
  };

  const handleDisable = (apiKey) => {
    // TODO: Implement disable functionality
  };

  const handleDelete = (apiKey) => {
    // After a successful delete (handled by ConfirmDeleteApiKeyDialog),
    // refresh the table from the server so deleted rows are removed.
    (async () => {
      try {
        setLoading(true);
        const response = await getProviderKeys();
        const data = response?.data?.data || [];
        setApiKeys(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error('Failed to refresh API keys after delete:', err);
        toast.error('Failed to refresh API keys');
      } finally {
        setLoading(false);
      }
    })();
  };

  // Filter API keys based on search and status
  const filteredApiKeys = apiKeys.filter((key) => {
    const matchesSearch =
      key.key_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      key.name?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || key.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6 pl-1">
      {showCreateCard ? (
        <CreateApiKeyCard
          apiKeyName={createForm.apiKeyName}
          description={createForm.description}
          provider={createForm.provider}
          providerApiKey={createForm.providerApiKey}
          isSubmitting={isSubmitting}
          onChange={handleCreateCardChange}
          onCancel={handleCreateCancel}
          onCreate={handleCreateSubmit}
          mode={editingKey ? 'edit' : 'create'}
        />
      ) : viewMode === 'view' && selectedApiKey ? (
        <ViewApiKeyCard apiKey={selectedApiKey} onBack={handleBackToTable} />
      ) : (
        <Card className="w-full border-border/60 bg-card hover:bg-card">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg font-medium">API Keys</CardTitle>
            <CardDescription className="text-sm text-muted-foreground">
              Manage your API keys and integration tokens
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-0">
            <div className="flex items-center gap-3 justify-between">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="relative w-[300px]">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search API Key"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
              <Button onClick={handleCreateKey} className="gap-2" variant="primary">
                <Plus className="h-4 w-4" />
                Create API Key
              </Button>
            </div>

            <ApiKeysTable
              apiKeys={filteredApiKeys}
              loading={loading}
              onView={handleView}
              onAssignUser={handleAssignUser}
              onEdit={handleEdit}
              onDisable={handleDisable}
              onDelete={handleDelete}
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
    </div>
  );
}

export default KeySection;
