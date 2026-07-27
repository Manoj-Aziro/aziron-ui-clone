import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import InvoiceUserManagement from '../InvoiceUserManagement';

const mocks = vi.hoisted(() => ({
  invoiceApi: {
    getInvoiceAdminGroups: vi.fn(),
    getInvoiceAdminGroupMembers: vi.fn(),
    searchInvoiceAdminUsers: vi.fn(),
    assignInvoiceAdminUserToGroup: vi.fn(),
    removeInvoiceAdminUserFromGroup: vi.fn(),
    getProjects: vi.fn(),
    getCustomers: vi.fn(),
    getNotificationRecipients: vi.fn(),
    assignNotificationRecipient: vi.fn(),
    removeNotificationRecipient: vi.fn(),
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
  subtitle: 'Manage invoice access groups and notification recipients for Aziron users.',
  'tabs.access': 'Access groups',
  'tabs.roles': 'Notification recipients',
  'actions.refresh': 'Refresh',
  'actions.addUser': 'Add user',
  'actions.assignRole': 'Assign recipient',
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
  'table.actions': 'Actions',
  'members.remove.action': 'Remove',
  'members.remove.title': 'Remove user from group?',
  'members.remove.confirm': 'Remove user',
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
  'roles.title': 'Notification Recipients',
  'roles.subtitle':
    'Assign PM, Sales Person, and BU Head notification recipients for invoice expiry alerts.',
  'roles.catalogLoadFailed': 'Could not load notification recipient data',
  'roles.assignmentsLoadFailed': 'Could not load notification recipients',
  'roles.tabs.project': 'Project recipients',
  'roles.tabs.customer': 'Customer recipients',
  'roles.tabs.team_category': 'Business Unit recipients',
  'roles.cards.project.title': 'Project recipients',
  'roles.cards.recipient.title': 'Notification recipient assignment',
  'roles.cards.recipient.description':
    'Assign BU Head, Sales Person, and PM recipients for expiry alerts.',
  'roles.cards.project.description':
    'Assign PM recipients to the selected user for customer projects.',
  'roles.cards.project.action': 'Assign PM',
  'roles.cards.customer.title': 'Customer recipients',
  'roles.cards.customer.description':
    'Assign the selected user as Sales Person for one or more customers.',
  'roles.cards.customer.action': 'Assign Sales Person',
  'roles.cards.team_category.title': 'Business Unit recipients',
  'roles.cards.team_category.description':
    'Assign the selected user as BU Head for one or more Business Units.',
  'roles.cards.team_category.action': 'Assign BU Head',
  'roles.context.selectProject': 'Select project',
  'roles.context.selectCustomer': 'Select customer',
  'roles.context.allCustomers': 'All Customers',
  'roles.context.allProjects': 'All Projects',
  'roles.context.selectTeamCategory': 'Select Business Unit',
  'roles.context.loadingCustomers': 'Loading customers',
  'roles.context.loadingProjects': 'Loading projects',
  'roles.context.projectPlaceholder': 'Choose a project to manage PM recipients.',
  'roles.context.customerPlaceholder': 'Choose a customer to manage Sales Person recipients.',
  'roles.context.teamCategoryPlaceholder': 'Choose a Business Unit to manage BU Head recipients.',
  'roles.user.title': 'Selected user',
  'roles.user.subtitle':
    'Pick one Aziron user, then assign that user as a notification recipient across projects, customers, and Business Units.',
  'roles.user.emptyTitle': 'No user selected',
  'roles.user.emptyDescription':
    'Select a user first to view all of their recipient assignments and add more quickly.',
  'roles.user.dialogTitle': 'Select user for notification recipients',
  'roles.user.dialogDescription':
    'Search Aziron users by name or email and choose who you want to manage.',
  'roles.user.searchLabel': 'Search users',
  'roles.user.searchPlaceholder': 'Search by name or email',
  'roles.user.searchHelp': 'Enter at least two characters to search Aziron users.',
  'roles.user.emptySearchTitle': 'No users found',
  'roles.user.emptySearchDescription': 'Try another name or email address.',
  'roles.user.selectAction': 'Select user',
  'roles.user.changeAction': 'Change user',
  'roles.user.selectedAction': 'Selected',
  'roles.table.title': 'Recipients for selected user',
  'roles.table.role': 'Recipient type',
  'roles.table.scope': 'Scope',
  'roles.table.user': 'User',
  'roles.table.assignedBy': 'Assigned by',
  'roles.table.assignedAt': 'Assigned at',
  'roles.table.actions': 'Actions',
  'roles.table.emptyTitle': 'No notification recipients assigned',
  'roles.table.emptyDescription':
    'Assign an Aziron user to create the first notification recipient for this selection.',
  'roles.dialog.projectTitle': 'Assign PM recipient',
  'roles.dialog.customerTitle': 'Assign Sales Person',
  'roles.dialog.teamCategoryTitle': 'Assign BU Head',
  'roles.dialog.description':
    'Search Aziron users by name or email, then assign the selected notification recipient.',
  'roles.dialog.searchLabel': 'Search users',
  'roles.dialog.searchPlaceholder': 'Search by name or email',
  'roles.dialog.roleLabel': 'Recipient type',
  'roles.dialog.alreadyAssigned': 'Already assigned',
  'roles.dialog.searchHelp': 'Enter at least two characters to search Aziron users.',
  'roles.dialog.emptyTitle': 'No users found',
  'roles.dialog.emptyDescription': 'Try another name or email address.',
  'roles.remove.action': 'Remove',
  'errors.groups': 'Failed to load invoice groups.',
  'errors.members': 'Failed to load group members.',
  'errors.search': 'Failed to search users.',
  'errors.assign': 'Failed to add user to group.',
  'errors.remove': 'Failed to remove user from group.',
  'errors.roleCatalog': 'Failed to load notification recipient data.',
  'errors.roleAssignments': 'Failed to load notification recipients.',
  'errors.assignRole': 'Failed to assign notification recipient.',
  'errors.removeRole': 'Failed to remove recipient assignment.',
  'invoice-common:common.cancel': 'Cancel',
};

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, options = {}) => {
      if (key === 'members.count') return `${options.count} members`;
      if (key === 'members.remove.actionForUser') return `Remove ${options.user}`;
      if (key === 'members.remove.description')
        return `Remove ${options.user} from ${options.group}. They may lose invoice access if they have no other invoice groups.`;
      if (key === 'add.title') return `Add user to ${options.group}`;
      if (key === 'messages.assigned') return `${options.user} was added to ${options.group}.`;
      if (key === 'messages.removed') return `${options.user} was removed from ${options.group}.`;
      if (key === 'messages.roleAssigned')
        return `${options.user} was added as a ${options.role} notification recipient.`;
      if (key === 'messages.roleRemoved') return 'Recipient assignment removed.';
      if (key === 'roles.roleLabels.pm') return 'Project Manager';
      if (key === 'roles.roleLabels.pmo') return 'Project Management Office';
      if (key === 'roles.roleLabels.sales_person') return 'Sales Person';
      if (key === 'roles.roleLabels.bu_head') return 'BU Head';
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
  mocks.invoiceApi.removeInvoiceAdminUserFromGroup.mockResolvedValue({
    message: 'user removed from group successfully',
  });
  mocks.invoiceApi.getProjects.mockImplementation((params) =>
    Promise.resolve({
      params,
      data: [
        { id: 'p1', name: 'Apollo Project', customer_id: 'c1' },
        { id: 'p2', name: 'Zeus Project', customer_id: 'c1' },
      ],
    })
  );
  mocks.invoiceApi.getCustomers.mockImplementation((params) =>
    Promise.resolve({
      params,
      data: [
        { id: 'c1', name: 'Acme Corp', team_category: 'Digital' },
        { id: 'c2', name: 'Beta Corp', team_category: 'Digital' },
      ],
    })
  );
  mocks.invoiceApi.getNotificationRecipients.mockResolvedValue({
    recipients: [],
  });
  mocks.invoiceApi.assignNotificationRecipient.mockResolvedValue({
    recipient: { id: 'nr-2' },
  });
  mocks.invoiceApi.removeNotificationRecipient.mockResolvedValue({
    message: 'notification recipient removed successfully',
  });
};

const selectRoleUser = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Select user' }));
  await user.type(screen.getByLabelText('Search users'), 'admin');
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByText('admin.user');
  await user.click(within(dialog).getByRole('button', { name: 'Select user' }));
  await waitFor(() => {
    expect(mocks.invoiceApi.getNotificationRecipients).toHaveBeenLastCalledWith({
      user_id: 'u-admin',
    });
  });
};

const selectDigitalBou = async (user) => {
  await user.click(screen.getByRole('combobox', { name: 'Select Business Unit' }));
  await user.click(await screen.findByRole('button', { name: 'Digital' }));
  await waitFor(() => {
    expect(mocks.invoiceApi.getCustomers).toHaveBeenLastCalledWith({
      team_category: 'Digital',
    });
  });
};

const selectAcmeCustomer = async (user) => {
  await user.click(screen.getByRole('combobox', { name: 'Select customer' }));
  await user.click(await screen.findByRole('button', { name: 'Acme Corp' }));
  await waitFor(() => {
    expect(mocks.invoiceApi.getProjects).toHaveBeenLastCalledWith({
      customer_id: 'c1',
    });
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

  it('confirms and removes a user from the selected access group', async () => {
    const user = userEvent.setup();
    render(<InvoiceUserManagement />);

    await screen.findByText('admin.user');

    await user.click(screen.getByRole('button', { name: 'Remove admin.user' }));
    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).getByText('Remove user from group?')).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'Remove admin.user from ar_admin. They may lose invoice access if they have no other invoice groups.'
      )
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Remove user' }));

    await waitFor(() => {
      expect(mocks.invoiceApi.removeInvoiceAdminUserFromGroup).toHaveBeenCalledWith(
        'u-admin',
        'ar_admin'
      );
    });
    expect(mocks.toast.success).toHaveBeenCalledWith('admin.user was removed from ar_admin.');
    expect(mocks.invoiceApi.getInvoiceAdminGroups).toHaveBeenCalledTimes(2);
    expect(mocks.invoiceApi.getInvoiceAdminGroupMembers).toHaveBeenCalledTimes(2);
  });

  it('shows an error toast when removing a user from an access group fails', async () => {
    const user = userEvent.setup();
    mocks.invoiceApi.removeInvoiceAdminUserFromGroup.mockRejectedValueOnce(null);

    render(<InvoiceUserManagement />);

    await screen.findByText('admin.user');

    await user.click(screen.getByRole('button', { name: 'Remove admin.user' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Remove user' }));

    await waitFor(() => {
      expect(mocks.invoiceApi.removeInvoiceAdminUserFromGroup).toHaveBeenCalledWith(
        'u-admin',
        'ar_admin'
      );
    });
    expect(mocks.toast.error).toHaveBeenCalledWith('Failed to remove user from group.');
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

  it('supports user-centric notification recipient lookup and rendering', async () => {
    const user = userEvent.setup();
    render(<InvoiceUserManagement />);

    await screen.findByText('admin.user');

    await user.click(screen.getByRole('tab', { name: 'Notification recipients' }));

    mocks.invoiceApi.getNotificationRecipients.mockResolvedValueOnce({
      recipients: [
        {
          id: 'nr-1',
          user_id: 'u-admin',
          user_email: 'admin@example.com',
          recipient_type: 'pm',
          entity_type: 'project',
          entity_id: 'p1',
          entity_name: 'Custom Project Label',
          assigned_by: 'admin@example.com',
          assigned_at: '2026-06-17T09:00:00Z',
        },
        {
          id: 'nr-pmo',
          user_id: 'u-admin',
          user_email: 'admin@example.com',
          recipient_type: 'pmo',
          entity_type: 'project',
          entity_id: 'p2',
        },
      ],
    });

    await selectRoleUser(user);

    expect(await screen.findByText('Project Manager')).toBeInTheDocument();
    expect(screen.getByText('Custom Project Label')).toBeInTheDocument();
    expect(screen.getByText('project')).toBeInTheDocument();
    expect(screen.queryByText('Project Management Office')).not.toBeInTheDocument();
  });

  it('disables notification recipient selectors until a user is selected', async () => {
    const user = userEvent.setup();
    render(<InvoiceUserManagement />);

    await screen.findByText('admin.user');

    await user.click(screen.getByRole('tab', { name: 'Notification recipients' }));

    const businessUnitCombobox = screen.getByRole('combobox', { name: 'Select Business Unit' });
    expect(businessUnitCombobox).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Select customer' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Select project' })).toBeDisabled();
    expect(businessUnitCombobox.querySelector('svg')).toBeTruthy();
    expect(screen.getByText('Select Business Unit')).toHaveClass('text-muted-foreground');
    expect(screen.queryByText('Project Management Office')).not.toBeInTheDocument();
    expect(mocks.invoiceApi.getCustomers).not.toHaveBeenCalled();
    expect(mocks.invoiceApi.getProjects).not.toHaveBeenCalled();
  });

  it('cascades BOU to customers, customer to projects, and submits PM recipients', async () => {
    const user = userEvent.setup();
    render(<InvoiceUserManagement />);

    await screen.findByText('admin.user');

    await user.click(screen.getByRole('tab', { name: 'Notification recipients' }));
    await selectRoleUser(user);

    expect(screen.getByRole('combobox', { name: 'Select Business Unit' })).not.toBeDisabled();

    await selectDigitalBou(user);

    const customerCombobox = screen.getByRole('combobox', { name: 'Select customer' });
    expect(customerCombobox).not.toBeDisabled();
    await user.click(customerCombobox);
    expect(await screen.findByRole('button', { name: 'Acme Corp' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Beta Corp' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Acme Corp' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Acme Corp' }));
    await waitFor(() => {
      expect(mocks.invoiceApi.getProjects).toHaveBeenLastCalledWith({
        customer_id: 'c1',
      });
    });

    await user.click(await screen.findByRole('combobox', { name: /Apollo Project/ }));
    const apolloProjectCheckbox = await screen.findByRole('checkbox', { name: 'Apollo Project' });
    const zeusProjectCheckbox = screen.getByRole('checkbox', { name: 'Zeus Project' });
    expect(apolloProjectCheckbox).not.toBeChecked();
    expect(zeusProjectCheckbox).not.toBeChecked();

    await user.click(apolloProjectCheckbox);
    await user.click(zeusProjectCheckbox);
    expect(apolloProjectCheckbox).toBeChecked();
    expect(zeusProjectCheckbox).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Assign PM' }));

    await waitFor(() => {
      expect(mocks.invoiceApi.assignNotificationRecipient).toHaveBeenCalledTimes(2);
    });
    expect(mocks.invoiceApi.assignNotificationRecipient).toHaveBeenNthCalledWith(1, {
      user_id: 'u-admin',
      recipient_type: 'pm',
      entity_type: 'project',
      entity_id: 'p1',
    });
    expect(mocks.invoiceApi.assignNotificationRecipient).toHaveBeenNthCalledWith(2, {
      user_id: 'u-admin',
      recipient_type: 'pm',
      entity_type: 'project',
      entity_id: 'p2',
    });
    expect(mocks.invoiceApi.assignNotificationRecipient).not.toHaveBeenCalledWith(
      expect.objectContaining({ recipient_type: 'pmo' })
    );
  });

  it('submits BU Head when only BOU is selected', async () => {
    const user = userEvent.setup();
    render(<InvoiceUserManagement />);

    await screen.findByText('admin.user');
    await user.click(screen.getByRole('tab', { name: 'Notification recipients' }));
    await selectRoleUser(user);
    await selectDigitalBou(user);

    await user.click(screen.getByRole('button', { name: 'Assign BU Head' }));

    await waitFor(() => {
      expect(mocks.invoiceApi.assignNotificationRecipient).toHaveBeenCalledWith({
        user_id: 'u-admin',
        recipient_type: 'bu_head',
        entity_type: 'team_category',
        team_category: 'Digital',
      });
    });
  });

  it('submits Sales Person when customer is selected and no projects are selected', async () => {
    const user = userEvent.setup();
    render(<InvoiceUserManagement />);

    await screen.findByText('admin.user');
    await user.click(screen.getByRole('tab', { name: 'Notification recipients' }));
    await selectRoleUser(user);
    await selectDigitalBou(user);
    await selectAcmeCustomer(user);

    await user.click(await screen.findByRole('combobox', { name: /Apollo Project/ }));
    await user.click(await screen.findByRole('checkbox', { name: 'Apollo Project' }));
    await user.click(screen.getByRole('checkbox', { name: 'Zeus Project' }));

    await user.click(screen.getByRole('button', { name: 'Assign Sales Person' }));

    await waitFor(() => {
      expect(mocks.invoiceApi.assignNotificationRecipient).toHaveBeenCalledWith({
        user_id: 'u-admin',
        recipient_type: 'sales_person',
        entity_type: 'customer',
        entity_id: 'c1',
      });
    });
  });

  it('skips existing PM recipients when assigning selected projects', async () => {
    const user = userEvent.setup();
    mocks.invoiceApi.getNotificationRecipients.mockResolvedValueOnce({
      recipients: [
        {
          id: 'nr-existing',
          user_id: 'u-admin',
          recipient_type: 'pm',
          entity_type: 'project',
          entity_id: 'p1',
        },
      ],
    });

    render(<InvoiceUserManagement />);

    await screen.findByText('admin.user');
    await user.click(screen.getByRole('tab', { name: 'Notification recipients' }));
    await selectRoleUser(user);
    await selectDigitalBou(user);
    await selectAcmeCustomer(user);

    await user.click(await screen.findByRole('combobox', { name: /All Projects/ }));
    await user.click(await screen.findByRole('checkbox', { name: 'Apollo Project' }));
    await user.click(screen.getByRole('checkbox', { name: 'Zeus Project' }));

    await user.click(screen.getByRole('button', { name: 'Assign PM' }));

    await waitFor(() => {
      expect(mocks.invoiceApi.assignNotificationRecipient).toHaveBeenCalledTimes(1);
    });
    expect(mocks.invoiceApi.assignNotificationRecipient).toHaveBeenCalledWith({
      user_id: 'u-admin',
      recipient_type: 'pm',
      entity_type: 'project',
      entity_id: 'p2',
    });
  });

  it('removes notification recipient assignments from the table', async () => {
    const user = userEvent.setup();
    mocks.invoiceApi.getNotificationRecipients.mockResolvedValueOnce({
      recipients: [
        {
          id: 'nr-1',
          user_id: 'u-admin',
          recipient_type: 'sales_person',
          entity_type: 'customer',
          entity_id: 'c1',
        },
      ],
    });

    render(<InvoiceUserManagement />);

    await screen.findByText('admin.user');
    await user.click(screen.getByRole('tab', { name: 'Notification recipients' }));
    await selectRoleUser(user);
    expect(await screen.findByText('Sales Person')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() => {
      expect(mocks.invoiceApi.removeNotificationRecipient).toHaveBeenCalledWith('nr-1');
    });
  });
});
