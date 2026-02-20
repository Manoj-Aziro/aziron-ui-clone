import { useState, useEffect } from 'react';
import { Search, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import ApiKeysTable from './ApiKeysTable';
import { CreateApiKeyDialog } from './CreateApiKeyDialog';
import { ViewApiKeyDialog } from './ViewApiKeyDialog';
import { getProviderKeys } from '@/services/apiService';
import { toast } from 'sonner';

// Mock data for demonstration
const mockApiKeys = [
  {
    id: 1,
    name: 'Production API Key',
    description: 'Main production environment API key',
    category: 'Authentication',
    access: 'Full Access',
    lastUsed: '2025-03-15',
    users: 25,
    status: 'Active',
  },
  {
    id: 2,
    name: 'Development Key',
    description: 'Development and testing environment',
    category: 'Testing',
    access: 'Read Only',
    lastUsed: '2025-03-14',
    users: 12,
    status: 'Active',
  },
  {
    id: 3,
    name: 'Adobe Integration Key',
    description: 'Connect your Adobe services',
    category: 'Image',
    access: 'Restricted',
    lastUsed: '2025-03-13',
    users: 8,
    status: 'Active',
  },
  {
    id: 4,
    name: 'Analytics API',
    category: 'Analytics',
    access: 'Full Access',
    lastUsed: '2025-03-13',
    users: 15,
    status: 'Active',
  },
  {
    id: 5,
    name: 'Payment Gateway',
    category: 'Payment',
    access: 'Full Access',
    lastUsed: '2025-03-12',
    users: 30,
    status: 'Active',
  },
  {
    id: 6,
    name: 'Legacy API',
    category: 'Legacy',
    access: 'Read Only',
    lastUsed: '2025-02-28',
    users: 5,
    status: 'Inactive',
  },
  {
    id: 7,
    name: 'Mobile App Key',
    category: 'Mobile',
    access: 'Limited',
    lastUsed: '2025-03-15',
    users: 50,
    status: 'Active',
  },
  {
    id: 8,
    name: 'Partner Integration',
    category: 'Integration',
    access: 'Full Access',
    lastUsed: '2025-03-11',
    users: 10,
    status: 'Active',
  },
  {
    id: 9,
    name: 'Webhook Endpoint',
    category: 'Webhooks',
    access: 'Limited',
    lastUsed: '2025-03-09',
    users: 7,
    status: 'Active',
  },
  {
    id: 10,
    name: 'Test API Key',
    category: 'Testing',
    access: 'Read Only',
    lastUsed: '2025-03-08',
    users: 3,
    status: 'Inactive',
  },
  {
    id: 11,
    name: 'Admin Console',
    category: 'Admin',
    access: 'Full Access',
    lastUsed: '2025-03-15',
    users: 20,
    status: 'Active',
  },
  {
    id: 12,
    name: 'Reporting Service',
    category: 'Analytics',
    access: 'Read Only',
    lastUsed: '2025-03-14',
    users: 18,
    status: 'Active',
  },
  {
    id: 13,
    name: 'Beta Features',
    category: 'Testing',
    access: 'Limited',
    lastUsed: '2025-03-07',
    users: 6,
    status: 'Inactive',
  },
  {
    id: 14,
    name: 'Customer Portal',
    category: 'Portal',
    access: 'Full Access',
    lastUsed: '2025-03-13',
    users: 45,
    status: 'Active',
  },
  {
    id: 15,
    name: 'Internal Tools',
    category: 'Internal',
    access: 'Full Access',
    lastUsed: '2025-03-12',
    users: 22,
    status: 'Active',
  },
];

const createdByOptions = ['all', 'Me', 'Team', 'Admin'];
const statusOptions = ['all', 'Active', 'Inactive'];

function KeySection() {
  const [searchQuery, setSearchQuery] = useState('');
  const [createdByFilter, setCreatedByFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [selectedApiKey, setSelectedApiKey] = useState(null);
  const [apiKeys, setApiKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Fetch API keys on component mount
  useEffect(() => {
    const fetchApiKeys = async () => {
      try {
        setLoading(true);
        const response = await getProviderKeys();
        const data = response?.data || [];
        setApiKeys(Array.isArray(data) ? data : []);
        setError(null);
      } catch (err) {
        console.error('Failed to fetch API keys:', err);
        setError(err.message || 'Failed to load API keys');
        toast.error('Failed to load API keys');
      } finally {
        setLoading(false);
      }
    };

    fetchApiKeys();
  }, []);

  const handleCreateKey = () => {
    setIsCreateDialogOpen(true);
  };

  const handleApiKeyCreated = (newApiKey) => {
    setApiKeys((prev) => [newApiKey, ...prev]);
  };

  const handleView = (apiKey) => {
    setSelectedApiKey(apiKey);
    setIsViewDialogOpen(true);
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
    const matchesSearch = key.key_name?.toLowerCase().includes(searchQuery.toLowerCase()) || 
                         key.name?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || key.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6 pl-1">
      <div>
        <h3 className="text-lg font-medium">API Keys</h3>
        <p className="text-sm text-muted-foreground">
          Manage your API keys and integration tokens
        </p>
      </div>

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

        <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[150px] h-9" showChevron>
              <span className="text-sm text-muted-foreground">Status</span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              {statusOptions
                .filter((option) => option !== 'all')
                .map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>


      </div>
              <Button onClick={handleCreateKey} className="gap-2" variant='outline'>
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

      <CreateApiKeyDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        onApiKeyCreated={handleApiKeyCreated}
      />

      <ViewApiKeyDialog
        open={isViewDialogOpen}
        onOpenChange={setIsViewDialogOpen}
        apiKey={selectedApiKey}
      />
    </div>
  );
}

export default KeySection;
