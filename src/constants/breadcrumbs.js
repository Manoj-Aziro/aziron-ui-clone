export const ROUTE_BREADCRUMBS = [
  // Agents
  {
    path: '/create-agent',
    breadcrumbs: [{ title: 'Agents', href: '/agents' }, { title: 'Create Agent' }],
  },
  {
    path: '/agents/:agentId/update',
    breadcrumbs: [{ title: 'Agents', href: '/agents' }, { title: 'Update Agent' }],
  },

  // Flows
  {
    path: '/create-flow',
    breadcrumbs: [{ title: 'Flows', href: '/flows' }, { title: 'Create Flow' }],
  },
  {
    path: '/flows/:flowId',
    breadcrumbs: [{ title: 'Flows', href: '/flows' }, { title: 'Edit Flow' }],
  },

  // Skills
  {
    path: '/skills',
    breadcrumbs: [{ title: 'Skills' }],
  },
  {
    path: '/skills/new',
    breadcrumbs: [{ title: 'Skills', href: '/skills' }, { title: 'Create Skill' }],
  },
  {
    path: '/skills/:skillId/edit',
    breadcrumbs: [{ title: 'Skills', href: '/skills' }, { title: 'Edit Skill' }],
  },
  {
    path: '/marketplace',
    breadcrumbs: [{ title: 'Marketplace' }],
  },

  // Dashboard conversation
  // {
  //   path: '/dashboard/:conversationId',
  //   breadcrumbs: [{ title: 'Dashboard', href: '/dashboard' }, { title: 'Conversation' }],
  // },

  // Settings nested pages
  {
    path: '/settings/:section',
    breadcrumbs: [{ title: 'Settings', href: '/settings' }, { title: 'Section' }],
  },
  {
    path: '/settings/api-keys/create',
    breadcrumbs: [
      { title: 'Settings', href: '/settings' },
      { title: 'API Keys', href: '/settings/api-keys' },
      { title: 'Create Key' },
    ],
  },
  {
    path: '/settings/api-keys/view/:keyName',
    breadcrumbs: [
      { title: 'Settings', href: '/settings' },
      { title: 'API Keys', href: '/settings/api-keys' },
      { title: 'View', paramKey: 'keyName' },
    ],
  },
  {
    path: '/settings/api-keys/edit/:keyName',
    breadcrumbs: [
      { title: 'Settings', href: '/settings' },
      { title: 'API Keys', href: '/settings/api-keys' },
      { title: 'Edit', paramKey: 'keyName' },
    ],
  },

  // Invoice module
  {
    path: '/invoices/list',
    breadcrumbs: [{ title: 'Invoices', href: '/invoices/list' }, { title: 'List' }],
  },
  {
    path: '/invoices/create',
    breadcrumbs: [{ title: 'Invoices', href: '/invoices/list' }, { title: 'Create Invoice' }],
  },
  {
    path: '/invoices/:invoiceId',
    breadcrumbs: [{ title: 'Invoices', href: '/invoices/list' }, { title: 'Invoice Details' }],
  },
  {
    path: '/invoices/:invoiceId/edit',
    breadcrumbs: [{ title: 'Invoices', href: '/invoices/list' }, { title: 'Edit Invoice' }],
  },

  // Payments
  {
    path: '/payments/advance',
    breadcrumbs: [{ title: 'Payments', href: '/payments' }, { title: 'Advance Payments' }],
  },
  {
    path: '/credit-notes',
    breadcrumbs: [{ title: 'Credit Notes' }],
  },

  // Reports
  {
    path: '/invoice-reports/aging',
    breadcrumbs: [{ title: 'Reports', href: '/invoice-reports' }, { title: 'Aging Report' }],
  },
  {
    path: '/invoice-reports/receivables',
    breadcrumbs: [{ title: 'Reports', href: '/invoice-reports' }, { title: 'Receivables Report' }],
  },
  {
    path: '/invoice-reports/revenue',
    breadcrumbs: [{ title: 'Reports', href: '/invoice-reports' }, { title: 'Revenue Report' }],
  },
  {
    path: '/invoice-reports/customer-revenue',
    breadcrumbs: [
      { title: 'Reports', href: '/invoice-reports' },
      { title: 'Customer Revenue Report' },
    ],
  },
  {
    path: '/invoice-reports/project-revenue',
    breadcrumbs: [
      { title: 'Reports', href: '/invoice-reports' },
      { title: 'Project Revenue Report' },
    ],
  },
  {
    path: '/invoice-reports/overdue',
    breadcrumbs: [{ title: 'Reports', href: '/invoice-reports' }, { title: 'Overdue Report' }],
  },
  {
    path: '/invoice-reports/payment-trends',
    breadcrumbs: [{ title: 'Reports', href: '/invoice-reports' }, { title: 'Payment Trends' }],
  },
  {
    path: '/invoice-reports/pending-invoices',
    breadcrumbs: [
      { title: 'Reports', href: '/invoice-reports' },
      { title: 'Pending Invoice Report' },
    ],
  },
  {
    path: '/invoice-reports/customer-msa',
    breadcrumbs: [{ title: 'Reports', href: '/invoice-reports' }, { title: 'Customer MSA Report' }],
  },
  {
    path: '/invoice-reports/project-sow',
    breadcrumbs: [{ title: 'Reports', href: '/invoice-reports' }, { title: 'Project SOW Report' }],
  },
];
