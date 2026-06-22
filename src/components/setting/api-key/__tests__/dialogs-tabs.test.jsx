import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ActivityLogsTab } from '../ActivityLogsTab';
import { ApiKeySuccessDialog } from '../ApiKeySuccessDialog';
import ConfirmDeleteApiKeyDialog from '../ConfirmDeleteApiKeyDialog';
import { UsersGroupsTab } from '../UsersGroupsTab';
import { ViewApiKeyCard } from '../ViewApiKeyDialog';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  deleteProviderKey: vi.fn(),
  getProviderKey: vi.fn(),
}));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }) => ({
    getTotalSize: () => count * 53,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ index, start: index * 53 })),
  }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args) => mocks.toastSuccess(...args),
    error: (...args) => mocks.toastError(...args),
  },
}));

vi.mock('@/services/apiService', () => ({
  deleteProviderKey: (...args) => mocks.deleteProviderKey(...args),
  getProviderKey: (...args) => mocks.getProviderKey(...args),
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }) => (open ? <div>{children}</div> : null),
  DialogContent: ({ children, ...props }) => <div {...props}>{children}</div>,
  DialogHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  DialogTitle: ({ children, ...props }) => <div {...props}>{children}</div>,
  DialogFooter: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardTitle: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardDescription: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardContent: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children }) => <div>{children}</div>,
  TabsContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/popover', () => ({
  Popover: ({ children }) => <div>{children}</div>,
  PopoverTrigger: ({ children }) => <>{children}</>,
  PopoverContent: ({ children }) => <div>{children}</div>,
}));

vi.mock('@/components/ui/checkbox', () => ({
  Checkbox: ({ checked, onCheckedChange, ...props }) => (
    <input
      type="checkbox"
      aria-label={props['aria-label'] || 'checkbox'}
      checked={!!checked}
      onChange={(e) => onCheckedChange?.(e.target.checked)}
    />
  ),
}));

vi.mock('@/components/ui/select', () => ({
  Select: ({ children }) => <div>{children}</div>,
  SelectTrigger: ({ children }) => <button type="button">{children}</button>,
  SelectValue: () => <span>value</span>,
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectItem: ({ children, ...props }) => (
    <button type="button" {...props}>
      {children}
    </button>
  ),
}));

describe('api-key dialogs and tabs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.deleteProviderKey.mockResolvedValue({});
    mocks.getProviderKey.mockResolvedValue({
      data: { data: { key_name: 'k1', description: 'desc' } },
    });
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn(),
      },
    });
  });

  it('renders and filters activity logs', () => {
    const logs = [
      { id: 1, dateTime: '2026-01-01T00:00:00Z', action: 'Created', performedBy: 'Ada' },
      { id: 2, dateTime: '2026-01-02T00:00:00Z', action: 'Updated', performedBy: 'Bob' },
    ];

    const setSearch = vi.fn();
    render(
      <ActivityLogsTab
        activityLogs={logs}
        activitySearch=""
        setActivitySearch={setSearch}
        activitySortConfig={{ key: 'dateTime', direction: 'desc' }}
        handleActivitySort={vi.fn()}
        formatDateTime={(d) => d}
        apiKeyName="k1"
      />
    );

    expect(screen.getByText('Created')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Search by user...'), { target: { value: 'a' } });
    expect(setSearch).toHaveBeenCalledWith('a');
  });

  it('copies api key and navigates from success dialog', () => {
    const onOpenChange = vi.fn();
    render(
      <ApiKeySuccessDialog
        open
        onOpenChange={onOpenChange}
        apiKeyData={{ name: 'Key 1', key: 'sk-123' }}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '' }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('sk-123');

    fireEvent.click(screen.getByRole('button', { name: /Go to API Keys/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(mocks.navigate).toHaveBeenCalledWith('/settings/api-keys');
  });

  it('confirms delete after typing DELETE and calls callbacks', async () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    render(
      <ConfirmDeleteApiKeyDialog
        open
        onClose={onClose}
        onConfirm={onConfirm}
        apiKeyName="api-key-1"
      />
    );

    fireEvent.change(screen.getByPlaceholderText('DELETE'), { target: { value: 'DELETE' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Delete/i }));

    await waitFor(() => {
      expect(mocks.deleteProviderKey).toHaveBeenCalledWith('api-key-1');
      expect(onConfirm).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('renders users tab and toggles add user mode', () => {
    const setIsAddingUser = vi.fn();
    render(
      <UsersGroupsTab
        assignedUsers={[]}
        setAssignedUsers={vi.fn()}
        isAddingUser={false}
        setIsAddingUser={setIsAddingUser}
        newUserSearch=""
        setNewUserSearch={vi.fn()}
        newUserRole="Viewer"
        setNewUserRole={vi.fn()}
        selectedUsers={[]}
        setSelectedUsers={vi.fn()}
        sortConfig={{ key: 'name', direction: 'asc' }}
        setSortConfig={vi.fn()}
        availableUsers={[]}
        formatDate={(d) => d}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Add User\/Group/i }));
    expect(setIsAddingUser).toHaveBeenCalledWith(true);
  });

  it('renders view api key card and supports back action', async () => {
    const onBack = vi.fn();
    render(
      <ViewApiKeyCard
        apiKey={{ key_name: 'k1', description: 'd1' }}
        apiKeyName="k1"
        onBack={onBack}
      />
    );

    expect(screen.getByText('Integration Key')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to API Keys/i }));
    expect(onBack).toHaveBeenCalled();
  });
});
