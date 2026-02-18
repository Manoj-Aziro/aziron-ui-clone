import { useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronLeft, Info, Minus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ActivityLogsTab } from './ActivityLogsTab';
import { UsersGroupsTab } from './UsersGroupsTab';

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

const ROLE_OPTIONS = ['Admin', 'Editor', 'Viewer'];
const MOCK_ACTIVITY_LOGS = [
  { id: 1, dateTime: '2024-01-03T23:03:00', action: 'API Key Created', performedBy: 'John Doe' },
  { id: 2, dateTime: '2024-01-05T14:22:00', action: 'User Uploaded Profile', performedBy: 'Jane Smith' },
  { id: 3, dateTime: '2024-01-07T09:15:00', action: 'API Key Updated', performedBy: 'Alice Johnson' },
  { id: 4, dateTime: '2024-01-10T16:45:00', action: 'User Assigned', performedBy: 'Bob Wilson' },
  { id: 5, dateTime: '2024-01-12T11:30:00', action: 'Settings Modified', performedBy: 'Charlie Brown' },
  { id: 6, dateTime: '2024-01-14T08:20:00', action: 'Permission Changed', performedBy: 'John Doe' },
  { id: 7, dateTime: '2024-01-16T13:45:00', action: 'User Removed', performedBy: 'Jane Smith' },
  { id: 8, dateTime: '2024-01-18T10:30:00', action: 'API Key Regenerated', performedBy: 'Alice Johnson' },
  { id: 9, dateTime: '2024-01-20T15:15:00', action: 'Access Level Modified', performedBy: 'Bob Wilson' },
  { id: 10, dateTime: '2024-01-22T09:00:00', action: 'User Profile Updated', performedBy: 'Charlie Brown' },
  { id: 11, dateTime: '2024-01-24T16:30:00', action: 'API Key Disabled', performedBy: 'John Doe' },
  { id: 12, dateTime: '2024-01-26T11:45:00', action: 'User Group Added', performedBy: 'Jane Smith' },
  { id: 13, dateTime: '2024-01-28T14:00:00', action: 'Settings Reset', performedBy: 'Alice Johnson' },
  { id: 14, dateTime: '2024-01-30T10:15:00', action: 'API Key Enabled', performedBy: 'Bob Wilson' },
  { id: 15, dateTime: '2024-02-01T13:30:00', action: 'User Role Changed', performedBy: 'Charlie Brown' },
  { id: 16, dateTime: '2024-02-03T09:45:00', action: 'Password Reset', performedBy: 'John Doe' },
  { id: 17, dateTime: '2024-02-05T15:00:00', action: 'API Key Rotated', performedBy: 'Jane Smith' },
  { id: 18, dateTime: '2024-02-07T11:20:00', action: 'User Suspended', performedBy: 'Alice Johnson' },
  { id: 19, dateTime: '2024-02-09T16:10:00', action: 'Access Granted', performedBy: 'Bob Wilson' },
  { id: 20, dateTime: '2024-02-11T10:50:00', action: 'Configuration Updated', performedBy: 'Charlie Brown' },
  { id: 21, dateTime: '2024-02-13T14:25:00', action: 'User Reactivated', performedBy: 'John Doe' },
  { id: 22, dateTime: '2024-02-15T09:35:00', action: 'API Key Deleted', performedBy: 'Jane Smith' },
  { id: 23, dateTime: '2024-02-17T15:40:00', action: 'Group Permission Modified', performedBy: 'Alice Johnson' },
  { id: 24, dateTime: '2024-02-19T11:05:00', action: 'User Invited', performedBy: 'Bob Wilson' },
  { id: 25, dateTime: '2024-02-21T16:55:00', action: 'Security Settings Changed', performedBy: 'Charlie Brown' },
  { id: 26, dateTime: '2024-02-23T10:40:00', action: 'API Key Renamed', performedBy: 'John Doe' },
  { id: 27, dateTime: '2024-02-25T13:15:00', action: 'User Access Revoked', performedBy: 'Jane Smith' },
  { id: 28, dateTime: '2024-02-27T09:25:00', action: 'Notification Settings Updated', performedBy: 'Alice Johnson' },
  { id: 29, dateTime: '2024-02-29T15:50:00', action: 'API Key Cloned', performedBy: 'Bob Wilson' },
  { id: 30, dateTime: '2024-03-02T11:10:00', action: 'User Permissions Reviewed', performedBy: 'Charlie Brown' },
];

export function ViewApiKeyDialog({ open, onOpenChange, apiKey }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [assignedUsers, setAssignedUsers] = useState([]);
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [newUserSearch, setNewUserSearch] = useState('');
  const [newUserRole, setNewUserRole] = useState('Viewer');
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });
  const [activitySearch, setActivitySearch] = useState('');
  const [activitySortConfig, setActivitySortConfig] = useState({ key: 'dateTime', direction: 'desc' });

  // Calculate relative time
  const getRelativeTime = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInMs = now - date;
    const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24));

    if (diffInDays === 0) return 'Today';
    if (diffInDays === 1) return '1 day ago';
    if (diffInDays < 7) return `${diffInDays} days ago`;
    if (diffInDays < 30) return `${Math.floor(diffInDays / 7)} weeks ago`;
    if (diffInDays < 365) return `${Math.floor(diffInDays / 30)} months ago`;
    return `${Math.floor(diffInDays / 365)} years ago`;
  };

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

  if (!apiKey) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-az-dialog h-[700px] max-h-[90vh]  className='p-2'">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 pr-2 pl-0 text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
              Back to API Keys
            </Button>
          </div>
          <DialogTitle className="text-2xl">{apiKey.name}</DialogTitle>
          <p className="text-sm text-muted-foreground">
            {apiKey.description || 'Connect your integration'}
          </p>

          {/* Status and Info Row */}
          <div className="flex items-center gap-4 pt-3 text-sm">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1.5">
                    <Info className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Status</span>
                    <span className="font-medium">{apiKey.status}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Current API key status</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1.5">
                    <Info className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Access</span>
                    <span className="font-medium">{apiKey.access}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Access level configuration</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Created</span>
              <span className="font-medium">{formatDate(apiKey.lastUsed)}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-medium">{getRelativeTime(apiKey.lastUsed)}</span>
            </div>
          </div>
        </DialogHeader>

        {/* Horizontal Separator */}
        <div className="border-t border-border my-6" />

        {/* Tabs Section */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full flex flex-col overflow-hidden">
          <TabsList className="w-fit bg-az-table-header border-b border-border rounded-md h-auto p-1">
            <TabsTrigger
              value="overview"
              className="hover:bg-accent hover:text-accent-foreground data-[state=active]:rounded-md data-[state=active]:shadow-none data-[state=active]:bg-card"
            >
              Overview
            </TabsTrigger>
            <TabsTrigger
              value="users-groups"
              className="hover:bg-accent hover:text-accent-foreground data-[state=active]:rounded-md data-[state=active]:shadow-none data-[state=active]:bg-card"
            >
              Users & Groups
            </TabsTrigger>
            <TabsTrigger
              value="activity-logs"
              className="hover:bg-accent hover:text-accent-foreground data-[state=active]:rounded-md data-[state=active]:shadow-none data-[state=active]:bg-card"
            >
              Activity Logs
            </TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="mt-6 flex-1">
            <div className="space-y-4">
              <div className="flex items-center gap-4 text-base">
                <span className="text-muted-foreground">API Key ID</span>
                <code className="font-mono">jnsdnaskdas***kj</code>
              </div>

              <div className="flex items-center gap-4 text-base">
                <span className="text-muted-foreground">Category</span>
                <span>{apiKey.category}</span>
              </div>

              <div className="flex items-center gap-4 text-base">
                <span className="text-muted-foreground">Access Level</span>
                <span>{apiKey.access}</span>
              </div>

              <div className="flex items-center gap-4 text-base">
                <span className="text-muted-foreground">Last Used</span>
                <span>{getRelativeTime(apiKey.lastUsed)}</span>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 pt-2">
                <Button variant="outline" className="gap-2">
                  <Minus className="h-4 w-4" />
                  Disable
                </Button>
                <Button variant="outline" className="gap-2 bg-destructive hover:text-destructive">
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
              </div>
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
              apiKeyName={apiKey.name}
            />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

ViewApiKeyDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  apiKey: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    name: PropTypes.string.isRequired,
    description: PropTypes.string,
    category: PropTypes.string.isRequired,
    access: PropTypes.string.isRequired,
    lastUsed: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
  }),
};
