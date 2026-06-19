import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UsersGroupsTab } from '../UsersGroupsTab';

// Mock the virtualizer so every sorted user row is rendered deterministically.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }) => ({
    getTotalSize: () => count * 53,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ index, start: index * 53 })),
  }),
}));

// Lightweight UI primitive mocks so we can interact without portal/radix complexity.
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
      aria-label={props['aria-label'] || 'checkbox'}
      checked={!!checked}
      onChange={(e) => onCheckedChange?.(e.target.checked)}
    />
  ),
}));

// Popover: render the content only when `open` is true so we can assert on the
// availableUsers list branch (open === !!newUserSearch && availableUsers.length>0).
vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children, open }) => <div data-popover-open={String(!!open)}>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

// Select: expose role options as buttons that call onValueChange.
vi.mock('@/components/ui/select', () => ({
  Select: ({ children, value, onValueChange }) => (
    <div data-select-value={value}>
      {typeof children === 'function' ? children() : children}
      <div data-testid="role-options">
        <button type="button" onClick={() => onValueChange?.('User')}>
          set-User
        </button>
        <button type="button" onClick={() => onValueChange?.('User Group')}>
          set-UserGroup
        </button>
      </div>
    </div>
  ),
  SelectTrigger: ({ children }) => <button type="button">{children}</button>,
  SelectValue: () => <span>value</span>,
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectItem: ({ children, value }) => <div data-role-item={value}>{children}</div>,
}));

const baseUsers = [
  {
    id: 'u1',
    name: 'Charlie',
    email: 'charlie@x.com',
    role: 'User',
    lastUpdated: '2026-01-03T00:00:00Z',
    avatar: 'c.png',
  },
  {
    id: 'u2',
    name: 'Alice',
    email: 'alice@x.com',
    role: 'User Group',
    lastUpdated: '2026-01-01T00:00:00Z',
    avatar: 'a.png',
  },
  {
    id: 'u3',
    name: 'Bob',
    email: 'bob@x.com',
    role: 'User',
    lastUpdated: '2026-01-02T00:00:00Z',
    avatar: 'b.png',
  },
];

function renderTab(overrides = {}) {
  const props = {
    assignedUsers: baseUsers,
    setAssignedUsers: vi.fn(),
    isAddingUser: false,
    setIsAddingUser: vi.fn(),
    newUserSearch: '',
    setNewUserSearch: vi.fn(),
    newUserRole: 'User',
    setNewUserRole: vi.fn(),
    selectedUsers: [],
    setSelectedUsers: vi.fn(),
    sortConfig: { key: 'name', direction: 'asc' },
    setSortConfig: vi.fn(),
    availableUsers: [],
    formatDate: (d) => `fmt:${d}`,
    ...overrides,
  };
  const utils = render(<UsersGroupsTab {...props} />);
  return { props, ...utils };
}

describe('UsersGroupsTab coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders assigned users sorted by name ascending and shows count', () => {
    renderTab();

    expect(screen.getByText('Assigned Users/Groups')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();

    const dataRows = screen.getAllByRole('row').filter((r) => within(r).queryByText(/@x\.com/));
    // First sorted name should be Alice (asc).
    expect(within(dataRows[0]).getByText('Alice')).toBeInTheDocument();
    expect(within(dataRows[1]).getByText('Bob')).toBeInTheDocument();
    expect(within(dataRows[2]).getByText('Charlie')).toBeInTheDocument();

    // formatDate is applied to lastUpdated.
    expect(screen.getByText('fmt:2026-01-01T00:00:00Z')).toBeInTheDocument();
  });

  it('sorts descending when sortConfig direction is desc', () => {
    renderTab({ sortConfig: { key: 'name', direction: 'desc' } });

    const dataRows = screen.getAllByRole('row').filter((r) => within(r).queryByText(/@x\.com/));
    expect(within(dataRows[0]).getByText('Charlie')).toBeInTheDocument();
    expect(within(dataRows[2]).getByText('Alice')).toBeInTheDocument();
  });

  it('sorts by lastUpdated using date comparison', () => {
    renderTab({ sortConfig: { key: 'lastUpdated', direction: 'asc' } });

    const dataRows = screen.getAllByRole('row').filter((r) => within(r).queryByText(/@x\.com/));
    // Oldest date first: Alice (01) -> Bob (02) -> Charlie (03)
    expect(within(dataRows[0]).getByText('Alice')).toBeInTheDocument();
    expect(within(dataRows[1]).getByText('Bob')).toBeInTheDocument();
    expect(within(dataRows[2]).getByText('Charlie')).toBeInTheDocument();
  });

  it('toggles sort config when a header button is clicked (asc -> desc on same key)', () => {
    const setSortConfig = vi.fn();
    renderTab({ sortConfig: { key: 'name', direction: 'asc' }, setSortConfig });

    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    const updater = setSortConfig.mock.calls[0][0];
    expect(updater({ key: 'name', direction: 'asc' })).toEqual({
      key: 'name',
      direction: 'desc',
    });
  });

  it('sets sort to asc when switching to a different key', () => {
    const setSortConfig = vi.fn();
    renderTab({ setSortConfig });

    fireEvent.click(screen.getByRole('button', { name: 'Type' }));
    const updater = setSortConfig.mock.calls[0][0];
    expect(updater({ key: 'name', direction: 'desc' })).toEqual({
      key: 'role',
      direction: 'asc',
    });

    setSortConfig.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /Granted At/i }));
    const updater2 = setSortConfig.mock.calls[0][0];
    expect(updater2({ key: 'name', direction: 'asc' })).toEqual({
      key: 'lastUpdated',
      direction: 'asc',
    });
  });

  it('toggles a single user selection (add then remove)', () => {
    const setSelectedUsers = vi.fn();
    renderTab({ setSelectedUsers, sortConfig: { key: 'name', direction: 'asc' } });

    const dataRows = screen.getAllByRole('row').filter((r) => within(r).queryByText(/@x\.com/));
    const aliceCheckbox = within(dataRows[0]).getByRole('checkbox');
    fireEvent.click(aliceCheckbox);

    const updater = setSelectedUsers.mock.calls[0][0];
    // Alice id is u2 (sorted first). Not present -> add.
    expect(updater([])).toEqual(['u2']);
    // Present -> remove.
    expect(updater(['u2'])).toEqual([]);
  });

  it('select-all header checkbox selects all ids when checked and clears when unchecked', () => {
    const setSelectedUsers = vi.fn();
    renderTab({ setSelectedUsers });

    const headerCheckbox = screen.getAllByRole('checkbox')[0];
    fireEvent.click(headerCheckbox); // currently unchecked -> becomes checked
    expect(setSelectedUsers).toHaveBeenCalledWith(['u1', 'u2', 'u3']);
  });

  it('select-all header checkbox is checked when all selected, and clears on uncheck', () => {
    const setSelectedUsers = vi.fn();
    renderTab({ selectedUsers: ['u1', 'u2', 'u3'], setSelectedUsers });

    const headerCheckbox = screen.getAllByRole('checkbox')[0];
    expect(headerCheckbox).toBeChecked();
    fireEvent.click(headerCheckbox); // checked -> unchecked
    expect(setSelectedUsers).toHaveBeenCalledWith([]);
  });

  it('removes a user and clears it from selected users', () => {
    const setAssignedUsers = vi.fn();
    const setSelectedUsers = vi.fn();
    renderTab({
      setAssignedUsers,
      setSelectedUsers,
      sortConfig: { key: 'name', direction: 'asc' },
    });

    const removeButtons = screen.getAllByRole('button', { name: /Remove/i });
    // First sorted row is Alice (u2).
    fireEvent.click(removeButtons[0]);

    const assignedUpdater = setAssignedUsers.mock.calls[0][0];
    expect(assignedUpdater(baseUsers).map((u) => u.id)).toEqual(['u1', 'u3']);

    const selectedUpdater = setSelectedUsers.mock.calls[0][0];
    expect(selectedUpdater(['u2', 'u1'])).toEqual(['u1']);
  });

  it('shows empty state with Add User/Group when no users and not adding', () => {
    const setIsAddingUser = vi.fn();
    renderTab({ assignedUsers: [], setIsAddingUser });

    expect(screen.getByText('No users are assigned.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Add User\/Group/i }));
    expect(setIsAddingUser).toHaveBeenCalledWith(true);
  });

  it('shows "No users assigned" row when assignedUsers empty but adding flag false path with table hidden', () => {
    // When assignedUsers is empty and not adding, the table is NOT rendered (only empty state).
    renderTab({ assignedUsers: [] });
    expect(screen.queryByText('No users assigned')).not.toBeInTheDocument();
  });

  it('renders the add-user row when isAddingUser is true and updates search', () => {
    const setNewUserSearch = vi.fn();
    renderTab({ assignedUsers: [], isAddingUser: true, setNewUserSearch });

    const searchInput = screen.getByPlaceholderText('Search to add user');
    fireEvent.change(searchInput, { target: { value: 'al' } });
    expect(setNewUserSearch).toHaveBeenCalledWith('al');

    // Popover closed because availableUsers is empty.
    const popover = document.querySelector('[data-popover-open]');
    expect(popover).toHaveAttribute('data-popover-open', 'false');
  });

  it('opens popover and adds a user from available list', () => {
    const setAssignedUsers = vi.fn();
    const setIsAddingUser = vi.fn();
    const setNewUserSearch = vi.fn();
    const setNewUserRole = vi.fn();
    const available = [{ id: 'a1', name: 'Dave', email: 'dave@x.com', avatar: 'd.png' }];

    renderTab({
      assignedUsers: [],
      isAddingUser: true,
      newUserSearch: 'da',
      newUserRole: 'User Group',
      availableUsers: available,
      setAssignedUsers,
      setIsAddingUser,
      setNewUserSearch,
      setNewUserRole,
    });

    // Popover should be open (search present + available users).
    expect(screen.getByText('Dave')).toBeInTheDocument();
    expect(screen.getByText('dave@x.com')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Dave/i }));

    const updater = setAssignedUsers.mock.calls[0][0];
    const result = updater([]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: 'a1', name: 'Dave', role: 'User Group' });
    expect(typeof result[0].lastUpdated).toBe('string');

    expect(setIsAddingUser).toHaveBeenCalledWith(false);
    expect(setNewUserSearch).toHaveBeenCalledWith('');
    expect(setNewUserRole).toHaveBeenCalledWith('Viewer');
  });

  it('changes the new user role through the Select control', () => {
    const setNewUserRole = vi.fn();
    renderTab({ assignedUsers: [], isAddingUser: true, setNewUserRole });

    fireEvent.click(screen.getByRole('button', { name: 'set-UserGroup' }));
    expect(setNewUserRole).toHaveBeenCalledWith('User Group');

    fireEvent.click(screen.getByRole('button', { name: 'set-User' }));
    expect(setNewUserRole).toHaveBeenCalledWith('User');
  });

  it('cancels add-user mode via the X button and resets fields', () => {
    const setIsAddingUser = vi.fn();
    const setNewUserSearch = vi.fn();
    const setNewUserRole = vi.fn();
    renderTab({
      assignedUsers: [],
      isAddingUser: true,
      setIsAddingUser,
      setNewUserSearch,
      setNewUserRole,
    });

    // The cancel button is the only button inside the add row besides role/search controls.
    // It contains the X icon and has empty accessible name; find it by being the last button.
    const buttons = screen.getAllByRole('button');
    const cancelBtn = buttons[buttons.length - 1];
    fireEvent.click(cancelBtn);

    expect(setIsAddingUser).toHaveBeenCalledWith(false);
    expect(setNewUserSearch).toHaveBeenCalledWith('');
    expect(setNewUserRole).toHaveBeenCalledWith('Viewer');
  });

  it('clicks Add User/Group button when users already exist', () => {
    const setIsAddingUser = vi.fn();
    renderTab({ setIsAddingUser });

    // Only one Add User/Group button exists (the header one) when users present and not adding.
    fireEvent.click(screen.getByRole('button', { name: /Add User\/Group/i }));
    expect(setIsAddingUser).toHaveBeenCalledWith(true);
  });

  it('renders add-user row together with existing assigned users (offset branch)', () => {
    renderTab({ isAddingUser: true });

    // Add row search input present.
    expect(screen.getByPlaceholderText('Search to add user')).toBeInTheDocument();
    // Plus assigned user rows.
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Charlie')).toBeInTheDocument();
  });
});
