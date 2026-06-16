import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UsersGroupsTab } from '../UsersGroupsTab';

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }) => ({
    getTotalSize: () => count * 53,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ index, start: index * 53 })),
  }),
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

vi.mock('@/components/ui/checkbox', () => ({
  Checkbox: ({ checked, onCheckedChange, disabled, ...props }) => (
    <input
      type="checkbox"
      disabled={disabled}
      checked={!!checked}
      aria-label={props['aria-label'] || 'checkbox'}
      onChange={(e) => onCheckedChange?.(e.target.checked)}
    />
  ),
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/select', () => ({
  Select: ({ children, onValueChange }) => (
    <div>
      <button type="button" onClick={() => onValueChange?.('User Group')}>
        pick-role
      </button>
      {children}
    </div>
  ),
  SelectTrigger: ({ children }) => <div>{children}</div>,
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectItem: ({ children }) => <div>{children}</div>,
  SelectValue: () => <span>value</span>,
}));

const baseProps = {
  assignedUsers: [],
  setAssignedUsers: vi.fn(),
  isAddingUser: false,
  setIsAddingUser: vi.fn(),
  newUserSearch: '',
  setNewUserSearch: vi.fn(),
  newUserRole: 'Viewer',
  setNewUserRole: vi.fn(),
  selectedUsers: [],
  setSelectedUsers: vi.fn(),
  sortConfig: { key: 'name', direction: 'asc' },
  setSortConfig: vi.fn(),
  availableUsers: [],
  formatDate: (d) => `formatted:${d}`,
};

const USERS = [
  {
    id: 1,
    name: 'Bob',
    email: 'bob@x.com',
    role: 'User',
    lastUpdated: '2026-01-02T00:00:00Z',
    avatar: 'b.png',
  },
  {
    id: 2,
    name: 'Alice',
    email: 'alice@x.com',
    role: 'User Group',
    lastUpdated: '2026-01-01T00:00:00Z',
    avatar: 'a.png',
  },
];

describe('UsersGroupsTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders empty state and enters add-user mode', () => {
    const setIsAddingUser = vi.fn();
    render(<UsersGroupsTab {...baseProps} setIsAddingUser={setIsAddingUser} />);
    expect(screen.getByText('No users are assigned.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Add User\/Group/i }));
    expect(setIsAddingUser).toHaveBeenCalledWith(true);
  });

  it('renders assigned users with sorting applied', () => {
    render(<UsersGroupsTab {...baseProps} assignedUsers={USERS} />);
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    // formatDate applied to lastUpdated
    expect(screen.getByText('formatted:2026-01-02T00:00:00Z')).toBeInTheDocument();
    expect(screen.getByText(/Assigned Users\/Groups/)).toBeInTheDocument();
  });

  it('sorts by name and lastUpdated when headers clicked', () => {
    const setSortConfig = vi.fn();
    render(
      <UsersGroupsTab {...baseProps} assignedUsers={USERS} setSortConfig={setSortConfig} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(setSortConfig).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Granted At/ }));
    expect(setSortConfig).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Type' }));
    expect(setSortConfig).toHaveBeenCalledTimes(3);
  });

  it('toggles a single user checkbox', () => {
    const setSelectedUsers = vi.fn();
    render(
      <UsersGroupsTab
        {...baseProps}
        assignedUsers={USERS}
        setSelectedUsers={setSelectedUsers}
      />
    );
    const checkboxes = screen.getAllByLabelText('checkbox');
    // first checkbox is the header select-all; row checkboxes follow
    fireEvent.click(checkboxes[1]);
    expect(setSelectedUsers).toHaveBeenCalled();
  });

  it('selects all via header checkbox', () => {
    const setSelectedUsers = vi.fn();
    render(
      <UsersGroupsTab
        {...baseProps}
        assignedUsers={USERS}
        setSelectedUsers={setSelectedUsers}
      />
    );
    fireEvent.click(screen.getAllByLabelText('checkbox')[0]);
    expect(setSelectedUsers).toHaveBeenCalledWith([1, 2]);
  });

  it('removes a user', () => {
    const setAssignedUsers = vi.fn();
    const setSelectedUsers = vi.fn();
    render(
      <UsersGroupsTab
        {...baseProps}
        assignedUsers={USERS}
        setAssignedUsers={setAssignedUsers}
        setSelectedUsers={setSelectedUsers}
      />
    );
    fireEvent.click(screen.getAllByRole('button', { name: /Remove/i })[0]);
    expect(setAssignedUsers).toHaveBeenCalled();
    expect(setSelectedUsers).toHaveBeenCalled();
  });

  it('renders add-user row with available users and adds one', () => {
    const setAssignedUsers = vi.fn();
    const setIsAddingUser = vi.fn();
    render(
      <UsersGroupsTab
        {...baseProps}
        isAddingUser
        newUserSearch="b"
        availableUsers={[USERS[0]]}
        setAssignedUsers={setAssignedUsers}
        setIsAddingUser={setIsAddingUser}
      />
    );
    expect(screen.getByPlaceholderText('Search to add user')).toBeInTheDocument();
    // clicking an available user adds it
    fireEvent.click(screen.getByText('Bob'));
    expect(setAssignedUsers).toHaveBeenCalled();
    expect(setIsAddingUser).toHaveBeenCalledWith(false);
  });

  it('cancels add-user mode via the X button', () => {
    const setIsAddingUser = vi.fn();
    render(
      <UsersGroupsTab {...baseProps} isAddingUser setIsAddingUser={setIsAddingUser} />
    );
    // The cancel X button is the last button in the add row
    const buttons = screen.getAllByRole('button');
    fireEvent.click(buttons[buttons.length - 1]);
    expect(setIsAddingUser).toHaveBeenCalledWith(false);
  });

  it('updates the new user role through the select', () => {
    const setNewUserRole = vi.fn();
    render(
      <UsersGroupsTab {...baseProps} isAddingUser setNewUserRole={setNewUserRole} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'pick-role' }));
    expect(setNewUserRole).toHaveBeenCalledWith('User Group');
  });

  it('updates new user search input', () => {
    const setNewUserSearch = vi.fn();
    render(
      <UsersGroupsTab {...baseProps} isAddingUser setNewUserSearch={setNewUserSearch} />
    );
    fireEvent.change(screen.getByPlaceholderText('Search to add user'), {
      target: { value: 'al' },
    });
    expect(setNewUserSearch).toHaveBeenCalledWith('al');
  });

  it('sorts by lastUpdated date direction (covers date-diff branch)', () => {
    // Provide sortConfig.key === 'lastUpdated' so the date-comparison branch runs.
    render(
      <UsersGroupsTab
        {...baseProps}
        assignedUsers={USERS}
        sortConfig={{ key: 'lastUpdated', direction: 'desc' }}
      />
    );
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  it('executes the handleToggleUser updater for both add and remove paths', () => {
    let updater;
    const setSelectedUsers = vi.fn((fn) => {
      updater = fn;
    });
    render(
      <UsersGroupsTab
        {...baseProps}
        assignedUsers={USERS}
        setSelectedUsers={setSelectedUsers}
      />
    );
    // Toggle the first row checkbox. With name-asc sort the first row is Alice (id 2).
    fireEvent.click(screen.getAllByLabelText('checkbox')[1]);
    expect(typeof updater).toBe('function');
    // Not yet selected -> adds the id
    expect(updater([])).toEqual([2]);
    // Already selected -> removes the id
    expect(updater([2])).toEqual([]);
  });

  it('executes the select-all header updater (checked true/false)', () => {
    const setSelectedUsers = vi.fn();
    render(
      <UsersGroupsTab
        {...baseProps}
        assignedUsers={USERS}
        setSelectedUsers={setSelectedUsers}
      />
    );
    const header = screen.getAllByLabelText('checkbox')[0];
    // checked=true selects all ids
    fireEvent.click(header);
    expect(setSelectedUsers).toHaveBeenLastCalledWith([1, 2]);
  });

  it('executes the handleAddUser updater and handleRemoveUser updaters', () => {
    let addUpdater;
    let removeAssignedUpdater;
    let removeSelectedUpdater;
    const setAssignedUsers = vi.fn((fn) => {
      // first call is from add (handleAddUser), later from remove
      if (!addUpdater) addUpdater = fn;
      else removeAssignedUpdater = fn;
    });
    const setSelectedUsers = vi.fn((fn) => {
      removeSelectedUpdater = fn;
    });

    const { rerender } = render(
      <UsersGroupsTab
        {...baseProps}
        isAddingUser
        newUserSearch="b"
        availableUsers={[USERS[0]]}
        setAssignedUsers={setAssignedUsers}
      />
    );
    fireEvent.click(screen.getByText('Bob'));
    expect(typeof addUpdater).toBe('function');
    const added = addUpdater([]);
    expect(added[0]).toMatchObject({ name: 'Bob', role: 'Viewer' });

    // Now render with assigned users to exercise the remove updaters.
    rerender(
      <UsersGroupsTab
        {...baseProps}
        assignedUsers={USERS}
        setAssignedUsers={setAssignedUsers}
        setSelectedUsers={setSelectedUsers}
      />
    );
    // With name-asc sort the first Remove button belongs to Alice (id 2).
    fireEvent.click(screen.getAllByRole('button', { name: /Remove/i })[0]);
    expect(typeof removeAssignedUpdater).toBe('function');
    expect(removeAssignedUpdater(USERS).map((u) => u.id)).toEqual([1]);
    expect(typeof removeSelectedUpdater).toBe('function');
    expect(removeSelectedUpdater([1, 2])).toEqual([1]);
  });

  it('executes the handleSort updater toggling direction', () => {
    let sortUpdater;
    const setSortConfig = vi.fn((fn) => {
      sortUpdater = fn;
    });
    render(
      <UsersGroupsTab {...baseProps} assignedUsers={USERS} setSortConfig={setSortConfig} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(typeof sortUpdater).toBe('function');
    // same key + asc -> desc
    expect(sortUpdater({ key: 'name', direction: 'asc' })).toEqual({
      key: 'name',
      direction: 'desc',
    });
    // same key + desc -> asc
    expect(sortUpdater({ key: 'name', direction: 'desc' })).toEqual({
      key: 'name',
      direction: 'asc',
    });
    // different key -> asc
    expect(sortUpdater({ key: 'role', direction: 'asc' })).toEqual({
      key: 'name',
      direction: 'asc',
    });
  });
});
