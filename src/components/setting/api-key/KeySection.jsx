import { useState } from 'react';
import { Search, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import ApiKeysTable from './ApiKeysTable';
import { ViewApiKeyCard } from './ViewApiKeyDialog';
import CreateApiKeyCard from './CreateApiKeyCard';
import { ApiKeySuccessDialog } from './ApiKeySuccessDialog';
// import { getProviderKeys } from '@/services/apiService';
import { toast } from 'sonner';
import { createProviderKey } from '@/services/apiService';

function KeySection() {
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successDialogOpen, setSuccessDialogOpen] = useState(false);
  const [createdApiKey, setCreatedApiKey] = useState(null);

  // NOTE: API integration for provider keys is temporarily disabled
  // while the API keys table UI is being updated.
  // Once ready, re-enable the fetch logic below and the
  // corresponding `getProviderKeys` import.
  //
  // useEffect(() => {
  //   const fetchApiKeys = async () => {
  //     try {
  //       setLoading(true);
  //       const response = await getProviderKeys();
  //       const data = response?.data || [];
  //       setApiKeys(Array.isArray(data) ? data : []);
  //       setError(null);
  //     } catch (err) {
  //       console.error('Failed to fetch API keys:', err);
  //       setError(err.message || 'Failed to load API keys');
  //       toast.error('Failed to load API keys');
  //     } finally {
  //       setLoading(false);
  //     }
  //   };
  //
  //   fetchApiKeys();
  // }, []);

  const handleCreateKey = () => {
    setShowCreateCard(true);
  };

  const handleApiKeyCreated = (newApiKey) => {
    setApiKeys((prev) => [newApiKey, ...prev]);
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
    setShowCreateCard(false);
  };

  const handleCreateSubmit = async () => {
    // Validation is handled in CreateApiKeyCard, so assume valid here
    try {
      setIsSubmitting(true);
      // Compose request body as per API spec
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
      if (createForm.providerModels && Array.isArray(createForm.providerModels) && createForm.providerModels.length > 0) {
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

      // Add new key to table (adapt fields as needed)
      handleApiKeyCreated({
        id: data.id || Date.now(),
        key_name: data.api_key_name || reqBody.api_key_name,
        masked_key: data.masked_key || '••••••••••••••••',
        created_on: data.created_on || new Date().toISOString(),
        updated_on: data.updated_on || new Date().toISOString(),
        status: data.status || 'Active',
      });
      toast.success('API key created');
      setCreatedApiKey({
        name: reqBody.api_key_name.trim(),
        key: data.api_key || reqBody.api_key,
      });
      setSuccessDialogOpen(true);
      resetCreateForm();
      setShowCreateCard(false);
    } catch (err) {
      console.error('Failed to create API key:', err);
      toast.error('Failed to create API key');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleView = (apiKey) => {
    setSelectedApiKey(apiKey);
    setViewMode('view');
  };

  const handleBackToTable = () => {
    setViewMode('table');
    setSelectedApiKey(null);
  };

  const handleAssignUser = (apiKey) => {
    console.log('Assign user to API key:', apiKey);
    // TODO: Implement assign user functionality
  };

  const handleEdit = (apiKey) => {
    console.log('Edit API key:', apiKey);
    // TODO: Implement edit functionality
  };

  const handleDisable = (apiKey) => {
    console.log('Disable API key:', apiKey);
    // TODO: Implement disable functionality
  };

  const handleDelete = (apiKey) => {
    console.log('Delete API key:', apiKey);
    // TODO: Implement delete functionality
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
        />
      ) : viewMode === 'view' && selectedApiKey ? (
        <ViewApiKeyCard apiKey={selectedApiKey} onBack={handleBackToTable} />
      ) : (
        <Card className="w-full border-border/60 bg-card/90 dark:bg-az-dialog">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg font-medium">API Keys</CardTitle>
            <CardDescription className="text-sm text-muted-foreground">
              Manage your API keys and integration tokens
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-0">
            <div className="flex items-center gap-3 justify-between">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="relative w-[200px]">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search API"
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
