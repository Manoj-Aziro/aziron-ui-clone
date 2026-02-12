import { useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronLeft, Info, UserPlus, Search, X, ArrowUpDown, Download, Ban, Trash2, Minus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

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

// Mock activity logs
const MOCK_ACTIVITY_LOGS = [
  {
    id: 1,
    dateTime: '2024-01-03T23:03:00',
    action: 'API Key Created',
    performedBy: 'John Doe',
  },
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
  {
    id: 4,
    dateTime: '2024-01-10T16:45:00',
    action: 'User Assigned',
    performedBy: 'Bob Wilson',
  },
  {
    id: 5,
    dateTime: '2024-01-12T11:30:00',
    action: 'Settings Modified',
    performedBy: 'Charlie Brown',
  },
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

  if (!apiKey) return null;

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

  // Add user with role
  const handleAddUser = (user) => {
    const newUser = {
      ...user,
      role: newUserRole,
      lastUpdated: new Date().toISOString(),
    };
    setAssignedUsers((prev) => [...prev, newUser]);
    setIsAddingUser(false);
    setNewUserSearch('');
    setNewUserRole('Viewer');
  };

  // Remove user
  const handleRemoveUser = (userId) => {
    setAssignedUsers((prev) => prev.filter((user) => user.id !== userId));
    setSelectedUsers((prev) => prev.filter((id) => id !== userId));
  };

  // Toggle checkbox
  const handleToggleUser = (userId) => {
    setSelectedUsers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  // Sort handler
  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  // Sort users
  const sortedUsers = [...assignedUsers].sort((a, b) => {
    const aValue = a[sortConfig.key];
    const bValue = b[sortConfig.key];
    const direction = sortConfig.direction === 'asc' ? 1 : -1;

    if (sortConfig.key === 'lastUpdated') {
      return (new Date(aValue) - new Date(bValue)) * direction;
    }

    return aValue.localeCompare(bValue) * direction;
  });

  // Activity logs handlers
  const handleActivitySort = (key) => {
    setActivitySortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  const filteredActivityLogs = MOCK_ACTIVITY_LOGS.filter(
    (log) => log.performedBy.toLowerCase().includes(activitySearch.toLowerCase())
  );

  const sortedActivityLogs = [...filteredActivityLogs].sort((a, b) => {
    const aValue = a[activitySortConfig.key];
    const bValue = b[activitySortConfig.key];
    const direction = activitySortConfig.direction === 'asc' ? 1 : -1;

    if (activitySortConfig.key === 'dateTime') {
      return (new Date(aValue) - new Date(bValue)) * direction;
    }

    return aValue.localeCompare(bValue) * direction;
  });

  const handleExportCSV = () => {
    const headers = ['Date & Time', 'Action', 'Performed By'];
    const rows = sortedActivityLogs.map((log) => [
      formatDateTime(log.dateTime),
      log.action,
      log.performedBy,
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(',')),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `activity-logs-${apiKey.name}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-az-dialog min-h-[500px]">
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
        <div className="border-t border-border my-4" />

        {/* Tabs Section */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="w-full justify-start bg-transparent border-b border-border rounded-none h-auto p-0">
            <TabsTrigger
              value="overview"
              className="rounded-none border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              Overview
            </TabsTrigger>
            <TabsTrigger
              value="users-groups"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              Users & Groups
            </TabsTrigger>
            <TabsTrigger
              value="activity-logs"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              Activity Logs
            </TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="mt-6">
            <div className="space-y-4">
              <div className="flex items-center gap-4 text-sm">
                <span className="text-muted-foreground">API Key ID</span>
                <code className="font-mono">jnsdnaskdas***kj</code>
              </div>

              <div className="flex items-center gap-4 text-sm">
                <span className="text-muted-foreground">Category</span>
                <span>{apiKey.category}</span>
              </div>

              <div className="flex items-center gap-4 text-sm">
                <span className="text-muted-foreground">Access Level</span>
                <span>{apiKey.access}</span>
              </div>

              <div className="flex items-center gap-4 text-sm">
                <span className="text-muted-foreground">Last Used</span>
                <span>{getRelativeTime(apiKey.lastUsed)}</span>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 pt-2">
                <Button variant="outline" className="gap-2 text-orange-600 hover:text-orange-700">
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
          <TabsContent value="users-groups" className="space-y-4 mt-6">
            <div className="">
              {/* Add User Section */}
              {!isAddingUser && assignedUsers.length === 0 && (
                <div className="text-center py-12 border border-border rounded-lg">
                  <p className="text-muted-foreground mb-4">No users are assigned.</p>
                  <Button variant="outline" onClick={() => setIsAddingUser(true)} className="gap-2">
                    <UserPlus className="h-4 w-4" />
                    Add User/Group
                  </Button>
                </div>
              )}
              {/* Add User Button (when users exist but not adding) */}
              {assignedUsers.length > 0 && !isAddingUser && (
                <div className='p-4 flex justify-between'>
                <p className='text-md'>Assigned Users/Groups <span className='text-muted-foreground'>5</span></p>
                <div className="">
                  <Button variant="outline" onClick={() => setIsAddingUser(true)} className="gap-2">
                    <UserPlus className="h-4 w-4" />
                    Add User/Group
                  </Button>
                </div>
                </div>
              )}
              {/* Table with Add User Row */}
              {(isAddingUser || assignedUsers.length > 0) && (
                <div className="max-h-[400px] overflow-y-auto">
                  <table className="w-full">
                    <thead className="sticky top-0 text-muted-foreground z-10">
                      <tr className="border-b border-border">
                        <th className="w-12 px-4 py-3">
                          <Checkbox
                            checked={
                              selectedUsers.length === assignedUsers.length && assignedUsers.length > 0
                            }
                            onCheckedChange={(checked) => {
                              setSelectedUsers(checked ? assignedUsers.map((u) => u.id) : []);
                            }}
                          />
                        </th>
                        <th className="px-4 py-3 text-left text-sm font-medium">
                          <button
                            onClick={() => handleSort('name')}
                            className="flex items-center gap-1 hover:text-foreground"
                          >
                            Name
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-left text-sm font-medium">
                          <button
                            onClick={() => handleSort('role')}
                            className="flex items-center gap-1 hover:text-foreground"
                          >
                            Role
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="px-4 py-3 text-left text-sm font-medium">
                          <button
                            onClick={() => handleSort('lastUpdated')}
                            className="flex items-center gap-1 hover:text-foreground"
                          >
                            Last Updated
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        </th>
                        <th className="w-12 px-4 py-3"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Add User Row */}
                      {isAddingUser && (
                        <tr className="border-b border-border bg-accent/50">
                          <td className="px-4 py-3"></td>
                          <td className="px-4 py-3">
                            <Popover open={!!newUserSearch && availableUsers.length > 0}>
                              <PopoverTrigger asChild>
                                <div className="relative">
                                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                  <Input
                                    placeholder="Search to add user"
                                    value={newUserSearch}
                                    onChange={(e) => setNewUserSearch(e.target.value)}
                                    className="pl-9 h-9 bg-background"
                                  />
                                </div>
                              </PopoverTrigger>
                              <PopoverContent
                                className="w-[var(--radix-popover-trigger-width)] p-0"
                                align="start"
                                sideOffset={4}
                                style={{ zIndex: 400 }}
                              >
                                <div className="max-h-[200px] overflow-y-auto">
                                  {availableUsers.map((user) => (
                                    <button
                                      key={user.id}
                                      type="button"
                                      onClick={() => handleAddUser(user)}
                                      className="w-full flex items-center gap-3 p-3 hover:bg-accent text-left transition-colors"
                                    >
                                      <img
                                        src={user.avatar}
                                        alt={user.name}
                                        className="h-8 w-8 rounded-full"
                                      />
                                      <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium truncate">{user.name}</p>
                                        <p className="text-xs text-muted-foreground truncate">
                                          {user.email}
                                        </p>
                                      </div>
                                    </button>
                                  ))}
                                </div>
                              </PopoverContent>
                            </Popover>
                          </td>
                          <td className="px-4 py-3">
                            <Select value={newUserRole} onValueChange={setNewUserRole}>
                              <SelectTrigger className="h-9 w-[120px] bg-background">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {ROLE_OPTIONS.map((role) => (
                                  <SelectItem key={role} value={role}>
                                    {role}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="px-4 py-3"></td>
                          <td className="px-4 py-3">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setIsAddingUser(false);
                                setNewUserSearch('');
                                setNewUserRole('Viewer');
                              }}
                              className="h-8 w-8 p-0"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                      )}

                      {/* Assigned Users */}
                      {sortedUsers.map((user) => (
                        <tr key={user.id} className="border-b border-border hover:bg-accent/50">
                          <td className="px-4 py-3">
                            <Checkbox
                              checked={selectedUsers.includes(user.id)}
                              onCheckedChange={() => handleToggleUser(user.id)}
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col">
                              <p className="text-sm font-medium">{user.name}</p>
                              <p className="text-xs text-muted-foreground">{user.email}</p>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm">{user.role}</td>
                          <td className="px-4 py-3 text-sm text-muted-foreground">
                            {formatDate(user.lastUpdated)}
                          </td>
                          <td className="px-4 py-3">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleRemoveUser(user.id)}
                              className="h-8 w-8 p-0 hover:text-destructive"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}


            </div>

            {/* No users message below table */}
            {assignedUsers.length === 0 && isAddingUser && (
              <p className="text-center text-sm text-muted-foreground py-4">No users assigned</p>
            )}
          </TabsContent>

          {/* Activity Logs Tab */}
          <TabsContent value="activity-logs" className="space-y-4 mt-6">
            {/* Search and Export */}
            <div className="flex items-center justify-between gap-4">
              <div className="relative w-[300px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by user..."
                  value={activitySearch}
                  onChange={(e) => setActivitySearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Button variant="outline" onClick={handleExportCSV} className="gap-2">
                <Download className="h-4 w-4" />
                Export
              </Button>
            </div>

            {/* Activity Logs Table */}
            <div className="border border-border rounded-lg">
              <div className="max-h-[400px] overflow-y-auto">
                <table className="w-full">
                  <thead className="sticky top-0 z-10">
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="px-4 py-3 text-left text-sm font-medium">
                        <button
                          onClick={() => handleActivitySort('dateTime')}
                          className="flex items-center gap-1 hover:text-foreground"
                        >
                          Date & Time
                          <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-medium">
                        <button
                          onClick={() => handleActivitySort('action')}
                          className="flex items-center gap-1 hover:text-foreground"
                        >
                          Action
                          <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-4 py-3 text-left text-sm font-medium">Performed By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedActivityLogs.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-4 py-12 text-center text-muted-foreground">
                          No activity logs found
                        </td>
                      </tr>
                    ) : (
                      sortedActivityLogs.map((log) => (
                        <tr key={log.id} className="border-b border-border hover:bg-accent/50">
                          <td className="px-4 py-3 text-sm">{formatDateTime(log.dateTime)}</td>
                          <td className="px-4 py-3 text-sm">{log.action}</td>
                          <td className="px-4 py-3 text-sm">
                            {log.performedBy}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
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
