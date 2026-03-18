import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { ActivityLogsTab } from './ActivityLogsTab';
import { UsersGroupsTab } from './UsersGroupsTab';
import { getProviderKey } from '@/services/apiService';

// Mock user data - same as CreateApiKeyDialog
const MOCK_USERS = [
  {
    id: 1,
    name: 'John Doe',
    email: 'john.doe@example.com',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=John',
  },
  {
    id: 2,
    name: 'Jane Smith',
    email: 'jane.smith@example.com',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Jane',
  },
  {
    id: 3,
    name: 'Alice Johnson',
    email: 'alice.johnson@example.com',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Alice',
  },
  {
    id: 4,
    name: 'Bob Wilson',
    email: 'bob.wilson@example.com',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Bob',
  },
  {
    id: 5,
    name: 'Charlie Brown',
    email: 'charlie.brown@example.com',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Charlie',
  },
];

const MOCK_ACTIVITY_LOGS = [
  { id: 1, dateTime: '2024-01-03T23:03:00', action: 'API Key Created', performedBy: 'John Doe' },
  {
    id: 2,
    dateTime: '2024-01-05T14:22:00',
    action: 'User Uploaded Profile',
    performedBy: 'Jane Smith',
  },
  {
    id: 3,
    dateTime: '2024-01-07T09:15:00',
    action: 'API Key Updated',
    performedBy: 'Alice Johnson',
  },
  { id: 4, dateTime: '2024-01-10T16:45:00', action: 'User Assigned', performedBy: 'Bob Wilson' },
  {
    id: 5,
    dateTime: '2024-01-12T11:30:00',
    action: 'Settings Modified',
    performedBy: 'Charlie Brown',
  },
  { id: 6, dateTime: '2024-01-14T08:20:00', action: 'Permission Changed', performedBy: 'John Doe' },
  { id: 7, dateTime: '2024-01-16T13:45:00', action: 'User Removed', performedBy: 'Jane Smith' },
  {
    id: 8,
    dateTime: '2024-01-18T10:30:00',
    action: 'API Key Regenerated',
    performedBy: 'Alice Johnson',
  },
  {
    id: 9,
    dateTime: '2024-01-20T15:15:00',
    action: 'Access Level Modified',
    performedBy: 'Bob Wilson',
  },
  {
    id: 10,
    dateTime: '2024-01-22T09:00:00',
    action: 'User Profile Updated',
    performedBy: 'Charlie Brown',
  },
  { id: 11, dateTime: '2024-01-24T16:30:00', action: 'API Key Disabled', performedBy: 'John Doe' },
  {
    id: 12,
    dateTime: '2024-01-26T11:45:00',
    action: 'User Group Added',
    performedBy: 'Jane Smith',
  },
  {
    id: 13,
    dateTime: '2024-01-28T14:00:00',
    action: 'Settings Reset',
    performedBy: 'Alice Johnson',
  },
  { id: 14, dateTime: '2024-01-30T10:15:00', action: 'API Key Enabled', performedBy: 'Bob Wilson' },
  {
    id: 15,
    dateTime: '2024-02-01T13:30:00',
    action: 'User Role Changed',
    performedBy: 'Charlie Brown',
  },
  { id: 16, dateTime: '2024-02-03T09:45:00', action: 'Password Reset', performedBy: 'John Doe' },
  { id: 17, dateTime: '2024-02-05T15:00:00', action: 'API Key Rotated', performedBy: 'Jane Smith' },
  {
    id: 18,
    dateTime: '2024-02-07T11:20:00',
    action: 'User Suspended',
    performedBy: 'Alice Johnson',
  },
  { id: 19, dateTime: '2024-02-09T16:10:00', action: 'Access Granted', performedBy: 'Bob Wilson' },
  {
    id: 20,
    dateTime: '2024-02-11T10:50:00',
    action: 'Configuration Updated',
    performedBy: 'Charlie Brown',
  },
  { id: 21, dateTime: '2024-02-13T14:25:00', action: 'User Reactivated', performedBy: 'John Doe' },
  { id: 22, dateTime: '2024-02-15T09:35:00', action: 'API Key Deleted', performedBy: 'Jane Smith' },
  {
    id: 23,
    dateTime: '2024-02-17T15:40:00',
    action: 'Group Permission Modified',
    performedBy: 'Alice Johnson',
  },
  { id: 24, dateTime: '2024-02-19T11:05:00', action: 'User Invited', performedBy: 'Bob Wilson' },
  {
    id: 25,
    dateTime: '2024-02-21T16:55:00',
    action: 'Security Settings Changed',
    performedBy: 'Charlie Brown',
  },
  { id: 26, dateTime: '2024-02-23T10:40:00', action: 'API Key Renamed', performedBy: 'John Doe' },
  {
    id: 27,
    dateTime: '2024-02-25T13:15:00',
    action: 'User Access Revoked',
    performedBy: 'Jane Smith',
  },
  {
    id: 28,
    dateTime: '2024-02-27T09:25:00',
    action: 'Notification Settings Updated',
    performedBy: 'Alice Johnson',
  },
  { id: 29, dateTime: '2024-02-29T15:50:00', action: 'API Key Cloned', performedBy: 'Bob Wilson' },
  {
    id: 30,
    dateTime: '2024-03-02T11:10:00',
    action: 'User Permissions Reviewed',
    performedBy: 'Charlie Brown',
  },
];

export function ViewApiKeyCard({ apiKey: initialApiKey, apiKeyName, onBack }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [assignedUsers, setAssignedUsers] = useState([]);
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [newUserSearch, setNewUserSearch] = useState('');
  const [newUserRole, setNewUserRole] = useState('Viewer');
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });
  const [activitySearch, setActivitySearch] = useState('');
  const [activitySortConfig, setActivitySortConfig] = useState({
    key: 'dateTime',
    direction: 'desc',
  });
  const [apiKeyDetails, setApiKeyDetails] = useState(initialApiKey ?? null);
  const [isLoadingKey, setIsLoadingKey] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const keyName = initialApiKey?.key_name ?? initialApiKey?.name ?? apiKeyName;

  useEffect(() => {
    if (initialApiKey) return;
    const fetchApiKey = async () => {
      setIsLoadingKey(true);
      setFetchError(null);
      try {
        const response = await getProviderKey(keyName);
        setApiKeyDetails(response.data?.data ?? response.data);
      } catch (error) {
        setFetchError(error);
      } finally {
        setIsLoadingKey(false);
      }
    };
    fetchApiKey();
  }, [keyName, initialApiKey]);

  const currentApiKey = apiKeyDetails ?? {};

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const formatDateTime = (dateString) => {
    const date = new Date(dateString);
    const day = String(date.getDate()).padStart(2, '0');
    const month = date.toLocaleDateString('en-US', { month: 'short' });
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${day} ${month} ${year} ${hours}:${minutes}`;
  };

  // Filter available users (not already assigned)
  const availableUsers = MOCK_USERS.filter(
    (user) => !assignedUsers.some((assigned) => assigned.id === user.id)
  ).filter(
    (user) =>
      user.name.toLowerCase().includes(newUserSearch.toLowerCase()) ||
      user.email.toLowerCase().includes(newUserSearch.toLowerCase())
  );

  // Activity logs handlers
  const handleActivitySort = (key) => {
    setActivitySortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  return (
    <Card className="w-full mx-auto border-border/60 bg-card hover:bg-card p-2 flex flex-col">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-2 mb-2">
          {onBack && (
            <Button variant="ghost" size="sm" onClick={onBack} className="h-8">
              <ArrowLeft size={24} />
              Back to API Keys
            </Button>
          )}
        </div>
        <CardTitle className="text-xl">Integration Key</CardTitle>

        <CardDescription className="text-sm">
          Connect your Adobe account to enable seamless content integration.
          {currentApiKey.description || 'Integration Key'}
        </CardDescription>

        {isLoadingKey && !fetchError && (
          <p className="text-xs text-muted-foreground">Loading latest key details…</p>
        )}
        {/* Status and Info Row */}
      </CardHeader>
      <div className="" />
      <CardContent className="flex-1 flex flex-col max-h-[calc(100vh-42vh)] overflow-y-auto">
        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="w-full flex flex-col flex-1"
        >
          {/* <TabsList className="w-fit bg-az-table-header border-b border-border rounded-md h-auto p-1">
            <TabsTrigger
              value="overview"
              className="hover:text-accent-foreground data-[state=active]:rounded-sm data-[state=active]:shadow-none data-[state=active]:bg-transparent data-[state=active]:outline data-[state=active]:outline-white"
            >
              Overview
            </TabsTrigger>
            <TabsTrigger
              value="users-groups"
              className="hover:text-accent-foreground data-[state=active]:rounded-sm data-[state=active]:shadow-none data-[state=active]:bg-transparent data-[state=active]:outline data-[state=active]:outline-white"
            >
              Users & Groups
            </TabsTrigger>
            <TabsTrigger
              value="activity-logs"
              className="hover:text-accent-foreground data-[state=active]:rounded-sm data-[state=active]:shadow-none data-[state=active]:bg-transparent data-[state=active]:outline data-[state=active]:outline-white"
            >
              Activity Logs
            </TabsTrigger>
          </TabsList> */}

          {/* Overview Tab */}
          <TabsContent value="overview" className="flex-1">
            <div className="flex flex-col gap-4">
              {/* Key Identity Section */}
              <section>
                <h4 className="font-semibold text-muted-foreground mb-2 tracking-wide">
                  Key Identity
                </h4>
                <div className="flex flex-col gap-2">
                  <div>
                    <span className="text-xs text-muted-foreground">Key Name</span>
                    <div className="text-base">
                      {currentApiKey?.key_name || currentApiKey?.name || '—'}
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Description</span>
                    <div className="text-base">
                      {currentApiKey?.description || 'Integration Key'}
                    </div>
                  </div>
                </div>
              </section>

              {/* Authentication Section */}
              <section className="border-t border-border pt-3">
                <h4 className="font-semibold text-muted-foreground mb-2 tracking-wide">
                  Authentication
                </h4>
                <div className="flex flex-col gap-2">
                  <div>
                    <span className="text-xs text-muted-foreground">API Key</span>
                    <div className="font-mono text-base">
                      {currentApiKey?.masked_api_key || '••••••••••••••'}
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Last Validated</span>
                    <div className="text-base">
                      {currentApiKey?.updated_at
                        ? formatDateTime(currentApiKey?.updated_at)
                        : 'Never'}
                    </div>
                  </div>
                </div>
              </section>

              {/* Model Access Type Section */}
              <section className="border-t border-border pt-3 ">
                <h4 className="font-semibold text-muted-foreground mb-2 tracking-wide">
                  Model Access Type
                </h4>
                <div className="flex flex-col gap-2">
                  <div>
                    <span className="text-xs text-muted-foreground">Access Level</span>
                    <div className="text-base">
                      {currentApiKey && (currentApiKey.allow_all_models || currentApiKey.allow_all)
                        ? 'All models'
                        : `Restricted to ${Array.isArray(currentApiKey?.allowed_models) ? currentApiKey.allowed_models.length : 'selected'} models`}
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </TabsContent>

          {/* Users & Groups Tab */}
          <TabsContent value="users-groups" className="space-y-4 mt-6 flex-1 min-h-0">
            <UsersGroupsTab
              assignedUsers={assignedUsers}
              setAssignedUsers={setAssignedUsers}
              isAddingUser={isAddingUser}
              setIsAddingUser={setIsAddingUser}
              newUserSearch={newUserSearch}
              setNewUserSearch={setNewUserSearch}
              newUserRole={newUserRole}
              setNewUserRole={setNewUserRole}
              selectedUsers={selectedUsers}
              setSelectedUsers={setSelectedUsers}
              sortConfig={sortConfig}
              setSortConfig={setSortConfig}
              availableUsers={availableUsers}
              formatDate={formatDate}
              apiKeyName={currentApiKey?.key_name || currentApiKey?.name}
            />
          </TabsContent>

          {/* Activity Logs Tab */}
          <TabsContent value="activity-logs" className="space-y-4 mt-6 flex-1">
            <ActivityLogsTab
              activityLogs={MOCK_ACTIVITY_LOGS}
              activitySearch={activitySearch}
              setActivitySearch={setActivitySearch}
              activitySortConfig={activitySortConfig}
              handleActivitySort={handleActivitySort}
              formatDateTime={formatDateTime}
              apiKeyName={currentApiKey?.key_name || currentApiKey?.name}
            />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

ViewApiKeyCard.propTypes = {
  apiKey: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    name: PropTypes.string,
    key_name: PropTypes.string,
    description: PropTypes.string,
    category: PropTypes.string,
    access: PropTypes.string,
    lastUsed: PropTypes.string,
    status: PropTypes.string,
    masked_api_key: PropTypes.string,
    updated_at: PropTypes.string,
    allow_all_models: PropTypes.bool,
    allow_all: PropTypes.bool,
    allowed_models: PropTypes.arrayOf(PropTypes.string),
  }),
  onBack: PropTypes.func,
};
