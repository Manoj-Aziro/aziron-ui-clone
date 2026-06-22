import { useRef, useMemo } from 'react';
import PropTypes from 'prop-types';
import { Search, ArrowUpDown, X, UserPlus, MinusCircle } from 'lucide-react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const ROLE_OPTIONS = ['User', 'User Group'];

export function UsersGroupsTab({
  assignedUsers,
  setAssignedUsers,
  isAddingUser,
  setIsAddingUser,
  newUserSearch,
  setNewUserSearch,
  newUserRole,
  setNewUserRole,
  selectedUsers,
  setSelectedUsers,
  sortConfig,
  setSortConfig,
  availableUsers,
  formatDate,
}) {
  const usersTableRef = useRef(null);

  // Sort users
  const sortedUsers = useMemo(
    () =>
      [...assignedUsers].sort((a, b) => {
        const aValue = a[sortConfig.key];
        const bValue = b[sortConfig.key];
        const direction = sortConfig.direction === 'asc' ? 1 : -1;

        if (sortConfig.key === 'lastUpdated') {
          return (new Date(aValue) - new Date(bValue)) * direction;
        }

        return aValue.localeCompare(bValue) * direction;
      }),
    [assignedUsers, sortConfig]
  );

  // Virtual scrolling for users table
  const usersVirtualizer = useVirtualizer({
    count: sortedUsers.length,
    getScrollElement: () => usersTableRef.current,
    estimateSize: () => 53,
    overscan: 5,
  });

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

  return (
    <div className="flex flex-col h-full">
      {/* Add User Section */}
      {!isAddingUser && assignedUsers.length === 0 && (
        <div
          className="text-center py-12 border border-border rounded-lg"
          style={{ minHeight: 'calc(100vh - 345px)' }}
        >
          <p className="text-muted-foreground mb-4">No users are assigned.</p>
          <Button variant="primary" onClick={() => setIsAddingUser(true)} className="gap-2">
            <UserPlus className="h-4 w-4" />
            Add User/Group
          </Button>
        </div>
      )}

      {/* Add User Button (when users exist but not adding) */}
      {assignedUsers.length > 0 && (
        <div className="p-4 flex justify-between shrink-0">
          <p className="text-md">
            Assigned Users/Groups{' '}
            <span className="text-muted-foreground">{assignedUsers.length}</span>
          </p>
          <div>
            <Button variant="primary" onClick={() => setIsAddingUser(true)} className="gap-2">
              <UserPlus className="h-4 w-4" />
              Add User/Group
            </Button>
          </div>
        </div>
      )}

      {/* Table with Add User Row */}
      {(isAddingUser || assignedUsers.length > 0) && (
        <div className="flex-1 rounded-xl border border-az-table-border bg-transparent flex flex-col min-h-0">
          <div
            ref={usersTableRef}
            className="flex-1 overflow-y-auto"
            style={{
              scrollbarWidth: 'thin',
              scrollbarColor: '#334155 transparent',
              minHeight: 'calc(100vh - 370px)',
              position: 'relative',
              overflowY: 'auto',
              overflowX: 'auto',
            }}
          >
            <style>{`
              .users-table-scroll::-webkit-scrollbar {
                width: 8px;
              }
              .users-table-scroll::-webkit-scrollbar-track {
                background: transparent;
              }
              .users-table-scroll::-webkit-scrollbar-thumb {
                background: #334155;
                border-radius: 4px;
              }
              .users-table-scroll::-webkit-scrollbar-thumb:hover {
                background: #475569;
              }
              .users-table-scroll {
                overflow-y: overlay;
              }
            `}</style>
            <table className="w-full" style={{ display: 'grid', minWidth: '100%' }}>
              <thead
                className="border-b border-az-table-border"
                style={{
                  display: 'grid',
                  position: 'sticky',
                  top: 0,
                  zIndex: 10,
                  backgroundColor: 'hsl(var(--background))',
                  boxShadow: '0 2px 4px 0 rgba(0, 0, 0, 0.1)',
                }}
              >
                <tr className="bg-az-dialog" style={{ display: 'flex', width: '100%' }}>
                  <th
                    className="px-4 py-3"
                    style={{ display: 'flex', width: '48px', alignItems: 'center' }}
                  >
                    <Checkbox
                      checked={
                        selectedUsers.length === assignedUsers.length && assignedUsers.length > 0
                      }
                      onCheckedChange={(checked) => {
                        setSelectedUsers(checked ? assignedUsers.map((u) => u.id) : []);
                      }}
                    />
                  </th>
                  <th
                    className="px-4 py-3 text-left text-sm font-medium"
                    style={{ display: 'flex', flex: '1.5 1 0', alignItems: 'center' }}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="flex items-center gap-1 hover:text-foreground"
                    >
                      Name
                    </button>
                  </th>
                  <th
                    className="px-4 py-3 text-left text-sm font-medium"
                    style={{ display: 'flex', flex: '1 1 0', alignItems: 'center' }}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort('role')}
                      className="flex items-center gap-1 hover:text-foreground"
                    >
                      Type
                    </button>
                  </th>
                  <th
                    className="px-4 py-3 text-left text-sm font-medium"
                    style={{ display: 'flex', flex: '1 1 0', alignItems: 'center' }}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort('lastUpdated')}
                      className="flex items-center gap-1"
                    >
                      Granted At
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th
                    className="px-4 py-3"
                    style={{ display: 'flex', flex: '1 1 0', alignItems: 'center' }}
                  ></th>
                </tr>
              </thead>
              <tbody
                className=""
                style={{
                  display: 'block',
                  height: `${usersVirtualizer.getTotalSize() + (isAddingUser ? 53 : 0)}px`,
                  position: 'relative',
                  width: '100%',
                  overflowY: 'hidden',
                  scrollbarWidth: 'thin',
                  scrollbarColor: '#334155 transparent',
                }}
              >
                {/* Add User Row */}
                {isAddingUser && (
                  <tr
                    className="border-b border-az-table-border bg-background"
                    style={{
                      display: 'flex',
                      width: '100%',
                      position: 'absolute',
                      top: 0,
                      zIndex: 1,
                      height: '53px',
                      minHeight: '53px',
                      maxHeight: '53px',
                      overflow: 'hidden',
                    }}
                  >
                    <td
                      className="px-4 py-3"
                      style={{ display: 'flex', width: '48px', alignItems: 'center' }}
                    >
                      <Checkbox disabled />
                    </td>
                    <td
                      className="px-4 py-3"
                      style={{ display: 'flex', flex: '1.5 1 0', alignItems: 'center' }}
                    >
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
                          <div className="">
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
                    <td
                      className="px-4 py-3"
                      style={{ display: 'flex', flex: '1 1 0', alignItems: 'center' }}
                    >
                      <Select value={newUserRole} onValueChange={setNewUserRole}>
                        <SelectTrigger className="h-9 bg-background">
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
                    <td
                      className="px-4 py-3"
                      style={{ display: 'flex', flex: '1 1 0', alignItems: 'center' }}
                    ></td>
                    <td
                      className="px-4 py-3"
                      style={{
                        display: 'flex',
                        flex: '1 1 0',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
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
                {sortedUsers.length === 0 && !isAddingUser ? (
                  <tr style={{ display: 'flex', width: '100%' }}>
                    <td
                      colSpan={5}
                      className="px-4 py-12 text-center text-muted-foreground"
                      style={{ display: 'flex', flex: '1 1 0', justifyContent: 'center' }}
                    >
                      No users assigned
                    </td>
                  </tr>
                ) : (
                  usersVirtualizer.getVirtualItems().map((virtualRow) => {
                    const user = sortedUsers[virtualRow.index];
                    // Fix: Offset all rows by add-user row height if present
                    const offset = virtualRow.start + (isAddingUser ? 53 : 0);
                    // Ensure each row has the same height as the add-user row
                    return (
                      <tr
                        key={user.id}
                        data-index={virtualRow.index}
                        className="border-b border-az-table-border hover:bg-accent/50"
                        style={{
                          display: 'flex',
                          position: 'absolute',
                          transform: `translateY(${offset}px)`,
                          width: '100%',
                          height: '53px',
                          minHeight: '53px',
                          maxHeight: '53px',
                          overflow: 'hidden',
                        }}
                      >
                        <td
                          className="px-4 py-3"
                          style={{ display: 'flex', width: '48px', alignItems: 'center' }}
                        >
                          <Checkbox
                            checked={selectedUsers.includes(user.id)}
                            onCheckedChange={() => handleToggleUser(user.id)}
                          />
                        </td>
                        <td
                          className="px-4 py-3"
                          style={{ display: 'flex', flex: '1.5 1 0', alignItems: 'center' }}
                        >
                          <div className="flex flex-col">
                            <p className="text-sm font-medium">{user.name}</p>
                            <p className="text-xs text-muted-foreground">{user.email}</p>
                          </div>
                        </td>
                        <td
                          className="px-4 py-3 text-sm"
                          style={{ display: 'flex', flex: '1 1 0', alignItems: 'center' }}
                        >
                          {user.role}
                        </td>
                        <td
                          className="px-4 py-3 text-sm text-muted-foreground"
                          style={{ display: 'flex', flex: '1 1 0', alignItems: 'center' }}
                        >
                          {formatDate(user.lastUpdated)}
                        </td>
                        <td
                          className="px-4"
                          style={{ display: 'flex', flex: '1 1 0', alignItems: 'center' }}
                        >
                          <Button
                            size="lg"
                            variant="destructive"
                            onClick={() => handleRemoveUser(user.id)}
                          >
                            <MinusCircle className="h-4 w-4" />
                            Remove
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

UsersGroupsTab.propTypes = {
  assignedUsers: PropTypes.array.isRequired,
  setAssignedUsers: PropTypes.func.isRequired,
  isAddingUser: PropTypes.bool.isRequired,
  setIsAddingUser: PropTypes.func.isRequired,
  newUserSearch: PropTypes.string.isRequired,
  setNewUserSearch: PropTypes.func.isRequired,
  newUserRole: PropTypes.string.isRequired,
  setNewUserRole: PropTypes.func.isRequired,
  selectedUsers: PropTypes.array.isRequired,
  setSelectedUsers: PropTypes.func.isRequired,
  sortConfig: PropTypes.object.isRequired,
  setSortConfig: PropTypes.func.isRequired,
  availableUsers: PropTypes.array.isRequired,
  formatDate: PropTypes.func.isRequired,
};
