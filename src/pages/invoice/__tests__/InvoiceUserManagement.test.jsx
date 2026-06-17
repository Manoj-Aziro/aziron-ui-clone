import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import InvoiceUserManagement from '../InvoiceUserManagement';

const mocks = vi.hoisted(() => ({
  invoiceApi: {
    getInvoiceAdminGroups: vi.fn(),
    getInvoiceAdminGroupMembers: vi.fn(),
    searchInvoiceAdminUsers: vi.fn(),
    assignInvoiceAdminUserToGroup: vi.fn(),
  },
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/services/invoiceApiService', () => mocks.invoiceApi);

vi.mock('sonner', () => ({
  toast: mocks.toast,
}));

const translations = {
  title: 'User Management',
  subtitle: 'Manage Aziron users assigned to invoice access groups.',
  'actions.refresh': 'Refresh',
  'actions.addUser': 'Add user',
  'groups.title': 'Invoice groups',
  'groups.subtitle': 'Select a group to view members.',
  'groups.loadFailed': 'Could not load groups',
  'groups.emptyTitle': 'No invoice groups found',
  'groups.emptyDescription': 'Invoice groups will appear here once they are configured.',
  'groups.arAdmin': 'AR Admin',
  'members.noGroupSelected': 'No group selected',
  'members.descriptionFallback': 'Users assigned to the selected invoice group.',
  'members.loadFailed': 'Could not load members',
  'members.emptyTitle': 'No members in this group',
  'members.emptyDescription': 'Use Add user to assign an existing Aziron user to this group.',
  'table.user': 'User',
  'table.status': 'Status',
  'table.groups': 'Invoice groups',
  'table.createdAt': 'Created',
  'add.description':
    'Search existing Aziron users by name or email, then assign one to the selected invoice group.',
  'add.searchLabel': 'Search users',
  'add.searchPlaceholder': 'Search by name or email',
  'add.searchFailed': 'Search failed',
  'add.startSearchTitle': 'Search existing users',
  'add.startSearchDescription': 'Enter at least two characters to find Aziron users.',
  'add.noResultsTitle': 'No users found',
  'add.noResultsDescription': 'Try another name or email address.',
  'add.add': 'Add',
  'add.adding': 'Adding',
  'add.alreadyMember': 'Already added',
  'errors.groups': 'Failed to load invoice groups.',
  'errors.members': 'Failed to load group members.',
  'errors.search': 'Failed to search users.',
  'errors.assign': 'Failed to add user to group.',
  'invoice-common:common.cancel': 'Cancel',
};

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => {
      if (key === 'members.count') return `${options.count} members`;
      if (key === 'add.title') return `Add user to ${options.group}`;
      if (key === 'messages.assigned') return `${options.user} was added to ${options.group}.`;
      return translations[key] ?? key;
    },
  }),
}));

const GROUPS = [
  {
    name: 'ar_user',
    description: 'AR User - CRUD with field-level PUT restrictions',
    member_count: 1,
  },
  {
    name: 'ar_admin',
    description: 'AR Admin - Full access to invoice service',
    member_count: 1,
  },
];

const MEMBERS_BY_GROUP = {
  ar_admin: [
    {
      id: 'u-admin',
      username: 'admin.user',
      email: 'admin@example.com',
      status: 'active',
      invoice_groups: ['ar_admin'],
      created_at: '2026-01-01T00:00:00Z',
    },
  ],
  ar_user: [
    {
      id: 'u-finance',
      username: 'finance.user',
      email: 'finance@example.com',
      status: 'active',
      invoice_groups: ['ar_user'],
      created_at: '2026-01-02T00:00:00Z',
    },
  ],
};

const setupHappyPathApi = () => {
  mocks.invoiceApi.getInvoiceAdminGroups.mockResolvedValue({ groups: GROUPS });
  mocks.invoiceApi.getInvoiceAdminGroupMembers.mockImplementation((groupName, params) =>
    Promise.resolve({
      members: MEMBERS_BY_GROUP[groupName] ?? [],
      total: MEMBERS_BY_GROUP[groupName]?.length ?? 0,
      offset: params?.offset ?? 0,
      limit: params?.limit ?? 20,
    })
  );
  mocks.invoiceApi.searchInvoiceAdminUsers.mockResolvedValue({
    users: [
      {
        id: 'u-admin',
        username: 'admin.user',
        email: 'admin@example.com',
        status: 'active',
        invoice_groups: ['ar_admin'],
      },
      {
        id: 'u-new',
        username: 'john.candidate',
        email: 'john@example.com',
        status: 'active',
        invoice_groups: [],
      },
    ],
    total: 2,
  });
  mocks.invoiceApi.assignInvoiceAdminUserToGroup.mockResolvedValue({
    message: 'user assigned to group successfully',
  });
};

describe('InvoiceUserManagement', () => {
  beforeEach(() => {
    Object.values(mocks.invoiceApi).forEach((fn) => fn.mockReset());
    mocks.toast.success.mockReset();
    mocks.toast.error.mockReset();
    setupHappyPathApi();
  });

  it('loads groups, prefers ar_admin, and renders the selected group members', async () => {
    render(<InvoiceUserManagement />);

    expect(await screen.findByRole('heading', { name: 'User Management' })).toBeInTheDocument();
    expect(await screen.findByText('admin.user')).toBeInTheDocument();

    await waitFor(() => {
      expect(mocks.invoiceApi.getInvoiceAdminGroupMembers).toHaveBeenCalledWith('ar_admin', {
        limit: 20,
        offset: 0,
      });
    });

    expect(screen.getByText('AR Admin - Full access to invoice service')).toBeInTheDocument();
    expect(screen.getByText('admin@example.com')).toBeInTheDocument();
  });

  it('switches groups and reloads members from the selected group', async () => {
    const user = userEvent.setup();
    render(<InvoiceUserManagement />);

    await screen.findByText('admin.user');

    await user.click(screen.getByRole('button', { name: /ar_user/i }));

    expect(await screen.findByText('finance.user')).toBeInTheDocument();
    await waitFor(() => {
      expect(mocks.invoiceApi.getInvoiceAdminGroupMembers).toHaveBeenCalledWith('ar_user', {
        limit: 20,
        offset: 0,
      });
    });
  });

  it('searches users, prevents duplicates, assigns a new user, and refreshes data', async () => {
    const user = userEvent.setup();
    render(<InvoiceUserManagement />);

    await screen.findByText('admin.user');

    await user.click(screen.getByRole('button', { name: /add user/i }));
    await user.type(screen.getByLabelText('Search users'), 'john');

    await waitFor(() => {
      expect(mocks.invoiceApi.searchInvoiceAdminUsers).toHaveBeenCalledWith({
        q: 'john',
        limit: 20,
        offset: 0,
      });
    });

    expect(screen.getByRole('button', { name: /already added/i })).toBeDisabled();
    expect(screen.getByText('john.candidate')).toBeInTheDocument();
    expect(screen.getByText('john@example.com')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^add$/i }));

    await waitFor(() => {
      expect(mocks.invoiceApi.assignInvoiceAdminUserToGroup).toHaveBeenCalledWith(
        'u-new',
        'ar_admin'
      );
    });
    expect(mocks.toast.success).toHaveBeenCalledWith('john.candidate was added to ar_admin.');
    expect(mocks.invoiceApi.getInvoiceAdminGroups).toHaveBeenCalledTimes(2);
    expect(mocks.invoiceApi.getInvoiceAdminGroupMembers).toHaveBeenCalledTimes(2);
  });

  it('shows a group loading error state', async () => {
    mocks.invoiceApi.getInvoiceAdminGroups.mockRejectedValueOnce(new Error('network down'));

    render(<InvoiceUserManagement />);

    expect(await screen.findByText('Could not load groups')).toBeInTheDocument();
    expect(screen.getByText('network down')).toBeInTheDocument();
  });

  it('shows an empty member state for groups without members', async () => {
    mocks.invoiceApi.getInvoiceAdminGroups.mockResolvedValueOnce({
      groups: [{ name: 'ar_admin', description: 'Admin group', member_count: 0 }],
    });
    mocks.invoiceApi.getInvoiceAdminGroupMembers.mockResolvedValueOnce({
      members: [],
      total: 0,
      offset: 0,
      limit: 20,
    });

    render(<InvoiceUserManagement />);

    expect(await screen.findByText('No members in this group')).toBeInTheDocument();
    expect(
      screen.getByText('Use Add user to assign an existing Aziron user to this group.')
    ).toBeInTheDocument();
  });
});
