// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';

// Unique prefix per run — keeps test data isolated across parallel workers
const TS = Date.now();
const CUSTOMER_NAME = `E2E Customer ${TS}`;
const PROJECT_NAME = `E2E Project ${TS}`;
const INVOICE_NUMBER = `INV-E2E-${TS}`;

// ─── Invoice — Detail page ─────────────────────────────────────────────────

test.describe('Invoice — Detail page (adaptive)', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {string | null} */
  let invoiceId = null;
  /** @type {string | null} */
  let invoiceNumber = null;

  test.beforeAll(async ({ browser }) => {
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext();
    try {
      const res = await context.request.get(`${BACKEND_BASE_URL}/api/v1/ar/invoices?limit=1`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok()) {
        const body = await res.json();
        const invoices = body.data ?? body.items ?? (Array.isArray(body) ? body : []);
        if (invoices.length > 0) {
          invoiceId = String(invoices[0].id);
          invoiceNumber = invoices[0].invoice_number ?? null;
        }
      }
    } catch { /* adaptive — tests will skip */ }
    await context.close();
  });

  test('heading shows the invoice number', async ({ page }) => {
    if (!invoiceId) test.skip(true, 'No invoices in this environment');
    await page.goto(`/invoices/${invoiceId}`);
    await expect(
      page.getByText(new RegExp(String(invoiceNumber).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).first()
    ).toBeVisible({ timeout: 20000 });
  });

  test('status badge is visible', async ({ page }) => {
    if (!invoiceId) test.skip(true, 'No invoices in this environment');
    await page.goto(`/invoices/${invoiceId}`);
    // InvoiceStatusBadge renders status in uppercase (OPEN, DRAFT, PAID, FINALIZED, etc.)
    await expect(
      page
        .getByText(/\b(DRAFT|OPEN|ACTIVE|PAID|FINALIZED|VOID|SUBMITTED|APPROVED|LOCKED|CANCELLED)\b/)
        .first()
    ).toBeVisible({ timeout: 20000 });
  });

  test('Basic Information section shows Customer and Project labels', async ({ page }) => {
    if (!invoiceId) test.skip(true, 'No invoices in this environment');
    await page.goto(`/invoices/${invoiceId}`);
    await expect(page.getByText('Basic Information')).toBeVisible({ timeout: 20000 });
    await expect(page.getByText('Customer').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Project').first()).toBeVisible({ timeout: 10000 });
  });
});

// ─── Invoice — Edit page ───────────────────────────────────────────────────

test.describe('Invoice — Edit page (adaptive)', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {string | null} */
  let editInvoiceId = null;
  /** @type {string | null} */
  let editInvoiceNumber = null;

  test.beforeAll(async ({ browser }) => {
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext();
    try {
      const res = await context.request.get(
        `${BACKEND_BASE_URL}/api/v1/ar/invoices?limit=1`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok()) {
        const body = await res.json();
        const invoices = body.data ?? body.items ?? (Array.isArray(body) ? body : []);
        if (invoices.length > 0) {
          editInvoiceId = String(invoices[0].id);
          editInvoiceNumber = invoices[0].invoice_number ?? null;
        }
      }
    } catch { /* adaptive */ }
    await context.close();
  });

  test('invoice route shows the invoice number', async ({ page }) => {
    if (!editInvoiceId) test.skip(true, 'No invoices in this environment');
    await page.goto(`/invoices/${editInvoiceId}/edit`);
    // The /edit route shows the edit form for DRAFT invoices and the detail page for
    // other statuses — the invoice number is visible as text in both cases
    await expect(
      page.getByText(new RegExp(String(editInvoiceNumber).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
        .first()
    ).toBeVisible({ timeout: 20000 });
  });

  test('invoice route shows action buttons', async ({ page }) => {
    if (!editInvoiceId) test.skip(true, 'No invoices in this environment');
    await page.goto(`/invoices/${editInvoiceId}/edit`);
    // DRAFT invoices: "Save Changes"; OPEN/other: "Unlock Invoice", "Record Payment", etc.
    await expect(
      page.getByRole('button', {
        name: /save changes|unlock invoice|record payment|create credit note/i,
      }).first()
    ).toBeVisible({ timeout: 20000 });
  });
});

// ─── Invoice — Create wizard full flow ────────────────────────────────────

test.describe('Invoice — Create wizard full flow (adaptive)', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {{ id: string, name: string } | null} */
  let testCustomer = null;
  /** @type {{ id: string, name: string } | null} */
  let testProject = null;
  /** @type {string | null} */
  let createdInvoiceId = null;

  test.beforeAll(async ({ browser }) => {
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext();
    try {
      // Find any customer
      const custRes = await context.request.get(
        `${BACKEND_BASE_URL}/api/v1/ar/customers?limit=20`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!custRes.ok()) { await context.close(); return; }
      const custBody = await custRes.json();
      const customers = custBody.data ?? custBody.items ?? (Array.isArray(custBody) ? custBody : []);

      // Prefer a customer that has an associated project
      for (const customer of customers) {
        const projRes = await context.request.get(
          `${BACKEND_BASE_URL}/api/v1/ar/projects?customer_id=${customer.id}&limit=1`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!projRes.ok()) continue;
        const projBody = await projRes.json();
        const projects = projBody.data ?? projBody.items ?? (Array.isArray(projBody) ? projBody : []);
        if (projects.length > 0) {
          testCustomer = { id: String(customer.id), name: customer.name };
          testProject = { id: String(projects[0].id), name: projects[0].name };
          break;
        }
      }
    } catch { /* adaptive — test will skip */ }
    await context.close();
  });

  test.afterAll(async ({ browser }) => {
    if (!createdInvoiceId) return;
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext();
    await context.request
      .delete(`${BACKEND_BASE_URL}/api/v1/ar/invoices/${createdInvoiceId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .catch(() => {});
    await context.close();
  });

  test('complete 4-step wizard submits and redirects to invoice detail', async ({ page }) => {
    if (!testCustomer || !testProject) {
      test.skip(true, 'No customer with an associated project found in this environment');
      return;
    }

    await page.goto('/invoices/create');
    await expect(page.getByTestId('create-invoice-heading')).toBeVisible({ timeout: 20000 });

    // ── Step 1: Basic Information ────────────────────────────────────────────

    // Invoice Number
    await page.getByLabel(/invoice number/i).first().fill(INVOICE_NUMBER);

    // Customer — EntitySearchSelect: click trigger, search, pick option
    await page.getByLabel(/^Customer \*/i).click();
    const customerSearch = page.getByPlaceholder('Search customer...');
    await expect(customerSearch).toBeVisible({ timeout: 5000 });
    await customerSearch.fill(testCustomer.name.substring(0, 4));
    await page.getByRole('button', { name: testCustomer.name }).first().click();

    // Project — wait for combobox to enable (depends on customer selection), then search
    const projectCombobox = page.getByLabel(/^Project \*/i);
    await expect(projectCombobox).not.toBeDisabled({ timeout: 10000 });
    await projectCombobox.click();
    const projectSearch = page.getByPlaceholder('Search project...');
    await expect(projectSearch).toBeVisible({ timeout: 5000 });
    await projectSearch.fill(testProject.name.substring(0, 4));
    await page.getByRole('button', { name: testProject.name }).first().click();

    // Invoice month and date both default to current month / today — no fill needed

    await page.getByRole('button', { name: /^Next$/i }).click();
    // Step 2 renders a plain <h2> without data-testid — use heading role
    await expect(page.getByRole('heading', { name: /financial details/i })).toBeVisible({
      timeout: 10000,
    });

    // ── Step 2: Financial Details ────────────────────────────────────────────

    // Currency — EntitySearchSelect; auto-populates with customer's default, or pick from dropdown
    const currencyCombobox = page.getByLabel(/^Currency/i).first();
    await expect(currencyCombobox).not.toBeDisabled({ timeout: 5000 });
    await currencyCombobox.click();
    await expect(page.getByRole('button', { name: /^[A-Z]{3}/ }).first()).toBeVisible({ timeout: 5000 });
    // Prefer USD: it never requires a conversion rate. Non-USD currencies without a current-month
    // rate disable the Step 2 Next button, causing the test to time out.
    const usdOption = page.getByRole('button', { name: /^USD/ }).first();
    const currencyToSelect = (await usdOption.count()) > 0
      ? usdOption
      : page.getByRole('button', { name: /^[A-Z]{3}/ }).first();
    await currencyToSelect.click();

    // Gross Revenue
    await page.getByLabel(/gross revenue/i).first().fill('1000');

    await page.getByRole('button', { name: /^Next$/i }).click();
    await expect(page.getByRole('heading', { name: /review/i })).toBeVisible({ timeout: 10000 });

    // ── Step 3: Review ───────────────────────────────────────────────────────

    await page.getByRole('button', { name: /proceed to final confirmation/i }).click();
    await expect(page.getByRole('heading', { name: /confirmation/i })).toBeVisible({
      timeout: 10000,
    });

    // ── Step 4: Confirmation ─────────────────────────────────────────────────

    // Check the confirmation checkbox (id from InvoiceCreate.jsx)
    await page.locator('#invoice-final-confirmation').click();
    await expect(page.locator('#invoice-final-confirmation')).toBeChecked();

    // Intercept the POST before clicking submit
    const createResponse = page.waitForResponse(
      (res) =>
        res.url().includes('/api/v1/ar/invoices') && res.request().method() === 'POST',
      { timeout: 15000 }
    );

    await page.getByRole('button', { name: /^Create Invoice$/i }).click();

    const res = await createResponse;
    expect(res.status()).toBeLessThan(400);

    // Redirects to the new invoice's detail page
    await expect(page).toHaveURL(/\/invoices\/[^/]+$/, { timeout: 15000 });

    // Capture ID for afterAll cleanup
    const match = page.url().match(/\/invoices\/([^/]+)$/);
    if (match) createdInvoiceId = match[1];
  });
});

// ─── Customers ────────────────────────────────────────────────────────────

test.describe('Customers — Add Customer dialog', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {string | null} */
  let createdCustomerId = null;

  test.afterAll(async ({ browser }) => {
    if (!createdCustomerId) return;
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext();
    await context.request
      .delete(`${BACKEND_BASE_URL}/api/v1/ar/customers/${createdCustomerId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .catch(() => {});
    await context.close();
  });

  test('submitting the form creates a new customer (verified via API)', async ({
    invoicePage,
    page,
    request,
  }) => {
    await invoicePage.gotoCustomers();
    await invoicePage.expectCustomersLoaded();

    // Open Add Customer dialog
    await page.getByTestId('customer-add-button').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await expect(dialog.getByText('Create Customer')).toBeVisible({ timeout: 5000 });

    // Name
    const nameField = page.getByTestId('customer-form-name');
    await nameField.fill(CUSTOMER_NAME);

    // Billing Book already defaults to "Aziro India" — no interaction needed
    // Team Category already defaults to "Digital" — no interaction needed
    // Status already defaults to "Active" — no interaction needed

    // Currencies — custom popover combobox (this field is empty and requires selection)
    await page.getByTestId('customer-currencies-trigger').click();
    // Each option label has a per-currency testid; click the first one rendered in the popover.
    await page.getByTestId('customer-currencies-popover').locator('[data-testid^="customer-currency-option-"]').first().click();
    // Close popover by clicking the Name input — pressing Escape inside a Radix popover
    // that is nested inside a Radix Dialog can propagate up and dismiss the entire dialog.
    await nameField.click();

    // MSA Start Date / End Date (native date inputs)
    await page.getByTestId('customer-form-msa-start').fill('2025-01-01');
    await page.getByTestId('customer-form-msa-end').fill('2027-12-31');

    // Intercept the POST before submitting
    const createReq = page.waitForResponse(
      (res) =>
        res.url().includes('/api/v1/ar/customers') && res.request().method() === 'POST',
      { timeout: 15000 }
    );

    await page.getByTestId('customer-form-submit').click();

    const createRes = await createReq;
    expect(createRes.status()).toBeLessThan(400);

    // Dialog closes on success
    await expect(dialog).not.toBeVisible({ timeout: 10000 });

    // Verify via direct API call
    const token = readAuthToken();
    const listRes = await request.get(`${BACKEND_BASE_URL}/api/v1/ar/customers?limit=100`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(listRes.status()).toBeLessThan(400);
    const listBody = await listRes.json();
    const customers = listBody.data ?? listBody.items ?? (Array.isArray(listBody) ? listBody : []);
    const created = customers.find((/** @type {any} */ c) => c.name === CUSTOMER_NAME);
    expect(created).toBeTruthy();
    if (created) createdCustomerId = String(created.id);
  });
});

test.describe('Customers — Detail page (adaptive)', () => {
  /** @type {string | null} */
  let firstCustomerId = null;
  /** @type {string | null} */
  let firstCustomerName = null;

  test.beforeAll(async ({ browser }) => {
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext();
    try {
      const res = await context.request.get(
        `${BACKEND_BASE_URL}/api/v1/ar/customers?limit=1`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok()) {
        const body = await res.json();
        const customers = body.data ?? body.items ?? (Array.isArray(body) ? body : []);
        if (customers.length > 0) {
          firstCustomerId = String(customers[0].id);
          firstCustomerName = customers[0].name;
        }
      }
    } catch { /* adaptive */ }
    await context.close();
  });

  test('detail page heading shows the customer name', async ({ page }) => {
    if (!firstCustomerId) test.skip(true, 'No customers in this environment');
    await page.goto(`/invoice-customers/${firstCustomerId}`);
    await expect(page.getByRole('heading', { name: String(firstCustomerName) })).toBeVisible({
      timeout: 20000,
    });
  });

  test('detail page shows read-only customer details text', async ({ page }) => {
    if (!firstCustomerId) test.skip(true, 'No customers in this environment');
    await page.goto(`/invoice-customers/${firstCustomerId}`);
    await expect(page.getByText('Read-only customer details.')).toBeVisible({ timeout: 20000 });
  });
});

// ─── Projects ─────────────────────────────────────────────────────────────

test.describe('Projects — Add Project dialog (adaptive)', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {string | null} */
  let firstCustomerName = null;
  /** @type {string | null} */
  let createdProjectId = null;

  test.beforeAll(async ({ browser }) => {
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext();
    try {
      const res = await context.request.get(
        `${BACKEND_BASE_URL}/api/v1/ar/customers?limit=1`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok()) {
        const body = await res.json();
        const customers = body.data ?? body.items ?? (Array.isArray(body) ? body : []);
        if (customers.length > 0) firstCustomerName = customers[0].name;
      }
    } catch { /* adaptive */ }
    await context.close();
  });

  test.afterAll(async ({ browser }) => {
    if (!createdProjectId) return;
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext();
    await context.request
      .delete(`${BACKEND_BASE_URL}/api/v1/ar/projects/${createdProjectId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .catch(() => {});
    await context.close();
  });

  test('submitting the form creates a new project (verified via API)', async ({
    invoicePage,
    page,
    request,
  }) => {
    if (!firstCustomerName) {
      test.skip(true, 'No customers in this environment — cannot create project');
      return;
    }

    await invoicePage.gotoProjects();
    await invoicePage.expectProjectsLoaded();

    // Open Add Project dialog
    await page.getByRole('button', { name: /add project/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 5000 });
    await expect(dialog.getByText('Create Project')).toBeVisible({ timeout: 5000 });

    // Customer (EntitySearchSelect — required)
    await dialog.getByLabel(/^Customer/i).click();
    const customerSearchInput = page.getByPlaceholder(/search customer/i).last();
    await expect(customerSearchInput).toBeVisible({ timeout: 5000 });
    await customerSearchInput.fill(firstCustomerName.substring(0, 4));
    await page.getByRole('button', { name: firstCustomerName }).first().click();

    // Project Name
    await dialog.getByLabel(/project name \*/i).fill(PROJECT_NAME);

    // Project Code is auto-generated from the name — no input needed

    // Intercept POST before submitting
    const createReq = page.waitForResponse(
      (res) =>
        res.url().includes('/api/v1/ar/projects') && res.request().method() === 'POST',
      { timeout: 15000 }
    );

    await dialog.getByRole('button', { name: /^Create$/i }).click();

    const createRes = await createReq;
    expect(createRes.status()).toBeLessThan(400);

    await expect(dialog).not.toBeVisible({ timeout: 10000 });

    // Verify via the POST response body itself — re-querying the list endpoint is
    // racy under default sort/pagination and shape-dependent (data vs items). The
    // create response returns the saved project, so it's the deterministic source
    // of truth for both the assertion and the cleanup id captured in afterAll.
    const createBody = await createRes.json().catch(() => ({}));
    const createdProject = createBody.data ?? createBody;
    expect(createdProject?.name).toBe(PROJECT_NAME);
    expect(createdProject?.id).toBeTruthy();
    createdProjectId = String(createdProject.id);

    // Cross-check: the project should also be retrievable by its new id (proves
    // it was actually persisted, not just echoed back in the POST response).
    const token = readAuthToken();
    const getRes = await request.get(
      `${BACKEND_BASE_URL}/api/v1/ar/projects/${createdProjectId}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    expect(getRes.status()).toBeLessThan(400);
  });
});

test.describe('Projects — Detail page (adaptive)', () => {
  /** @type {string | null} */
  let firstProjectId = null;
  /** @type {string | null} */
  let firstProjectName = null;

  test.beforeAll(async ({ browser }) => {
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext();
    try {
      const res = await context.request.get(
        `${BACKEND_BASE_URL}/api/v1/ar/projects?limit=1`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok()) {
        const body = await res.json();
        const projects = body.data ?? body.items ?? (Array.isArray(body) ? body : []);
        if (projects.length > 0) {
          firstProjectId = String(projects[0].id);
          firstProjectName = projects[0].name;
        }
      }
    } catch { /* adaptive */ }
    await context.close();
  });

  test('detail page heading shows the project name', async ({ page }) => {
    if (!firstProjectId) test.skip(true, 'No projects in this environment');
    await page.goto(`/invoice-projects/${firstProjectId}`);
    await expect(page.getByRole('heading', { name: String(firstProjectName) })).toBeVisible({
      timeout: 20000,
    });
  });

  test('detail page shows Project Code field label', async ({ page }) => {
    if (!firstProjectId) test.skip(true, 'No projects in this environment');
    await page.goto(`/invoice-projects/${firstProjectId}`);
    await expect(page.getByText('Project Code')).toBeVisible({ timeout: 20000 });
  });

  test('detail page shows Status and Billing Type field labels', async ({ page }) => {
    if (!firstProjectId) test.skip(true, 'No projects in this environment');
    await page.goto(`/invoice-projects/${firstProjectId}`);
    await expect(page.getByRole('heading', { name: String(firstProjectName) })).toBeVisible({
      timeout: 20000,
    });
    await expect(page.getByText('Status')).toBeVisible();
    await expect(page.getByText('Billing Type')).toBeVisible();
    await expect(page.getByText('GST')).toBeVisible();
    await expect(page.getByText('Credit Period (Days)')).toBeVisible();
  });

  test('Back to Projects button navigates to the projects list', async ({ page }) => {
    if (!firstProjectId) test.skip(true, 'No projects in this environment');
    await page.goto(`/invoice-projects/${firstProjectId}`);
    await expect(page.getByRole('heading', { name: String(firstProjectName) })).toBeVisible({
      timeout: 20000,
    });
    await page.getByRole('button', { name: /back to projects/i }).click();
    await expect(page).toHaveURL(/\/invoice-projects$/, { timeout: 10000 });
  });

  test('Edit Project button opens the edit dialog pre-filled with project name', async ({
    page,
  }) => {
    if (!firstProjectId) test.skip(true, 'No projects in this environment');
    await page.goto(`/invoice-projects/${firstProjectId}`);
    await expect(page.getByRole('heading', { name: String(firstProjectName) })).toBeVisible({
      timeout: 20000,
    });

    const editBtn = page.getByRole('button', { name: /edit project/i });
    const editBtnVisible = await editBtn.isVisible({ timeout: 5000 }).catch(() => false);
    if (!editBtnVisible) {
      test.skip(true, 'Edit Project button not visible — user may not have admin role');
      return;
    }

    await editBtn.click();
    await expect(page.getByRole('dialog', { name: /edit project/i })).toBeVisible({
      timeout: 10000,
    });
    // Name field should be pre-filled with the project name from the API
    const nameInput = page.getByRole('dialog').getByLabel(/project name/i);
    await expect(nameInput).toHaveValue(String(firstProjectName), { timeout: 5000 });
  });

  test('edit dialog Cancel button closes the dialog', async ({ page }) => {
    if (!firstProjectId) test.skip(true, 'No projects in this environment');
    await page.goto(`/invoice-projects/${firstProjectId}`);
    await expect(page.getByRole('heading', { name: String(firstProjectName) })).toBeVisible({
      timeout: 20000,
    });

    const editBtn = page.getByRole('button', { name: /edit project/i });
    const editBtnVisible = await editBtn.isVisible({ timeout: 5000 }).catch(() => false);
    if (!editBtnVisible) {
      test.skip(true, 'Edit Project button not visible — user may not have admin role');
      return;
    }

    await editBtn.click();
    const dialog = page.getByRole('dialog', { name: /edit project/i });
    await expect(dialog).toBeVisible({ timeout: 10000 });

    await dialog.getByRole('button', { name: /cancel/i }).click();
    await expect(dialog).not.toBeVisible({ timeout: 5000 });
  });

  test('GST toggle in edit dialog shows and hides the GST Percentage field', async ({ page }) => {
    if (!firstProjectId) test.skip(true, 'No projects in this environment');
    await page.goto(`/invoice-projects/${firstProjectId}`);
    await expect(page.getByRole('heading', { name: String(firstProjectName) })).toBeVisible({
      timeout: 20000,
    });

    const editBtn = page.getByRole('button', { name: /edit project/i });
    const editBtnVisible = await editBtn.isVisible({ timeout: 5000 }).catch(() => false);
    if (!editBtnVisible) {
      test.skip(true, 'Edit Project button not visible — user may not have admin role');
      return;
    }

    await editBtn.click();
    const dialog = page.getByRole('dialog', { name: /edit project/i });
    await expect(dialog).toBeVisible({ timeout: 10000 });

    const gstSwitch = dialog.getByRole('switch', { name: /apply gst/i });
    const gstPercentageLabel = dialog.getByLabel(/gst percentage/i);

    // Toggle GST ON — percentage field should appear
    const isChecked = await gstSwitch.isChecked().catch(() => false);
    if (!isChecked) {
      await gstSwitch.click();
      await expect(gstPercentageLabel).toBeVisible({ timeout: 3000 });
    } else {
      await expect(gstPercentageLabel).toBeVisible({ timeout: 3000 });
    }

    // Toggle GST OFF — percentage field should disappear
    if (await gstSwitch.isChecked()) {
      await gstSwitch.click();
      await expect(gstPercentageLabel).not.toBeVisible({ timeout: 3000 });
    }
  });

  test('changing billing type to Time & Material shows the Hourly Rate field', async ({
    page,
  }) => {
    if (!firstProjectId) test.skip(true, 'No projects in this environment');
    await page.goto(`/invoice-projects/${firstProjectId}`);
    await expect(page.getByRole('heading', { name: String(firstProjectName) })).toBeVisible({
      timeout: 20000,
    });

    const editBtn = page.getByRole('button', { name: /edit project/i });
    const editBtnVisible = await editBtn.isVisible({ timeout: 5000 }).catch(() => false);
    if (!editBtnVisible) {
      test.skip(true, 'Edit Project button not visible — user may not have admin role');
      return;
    }

    await editBtn.click();
    const dialog = page.getByRole('dialog', { name: /edit project/i });
    await expect(dialog).toBeVisible({ timeout: 10000 });

    // Select Time & Material billing type.
    // Radix Select renders its trigger as role="button", not "combobox".
    const billingTypeSelect = dialog.getByRole('button', { name: /billing type/i });
    await billingTypeSelect.click();
    // Radix Select renders items as buttons in a portal dialog, not as role="option"
    await page.getByRole('button', { name: /time & material/i }).click();

    // Hourly Rate field is only rendered for time_and_material
    await expect(dialog.getByLabel(/hourly rate/i)).toBeVisible({ timeout: 3000 });
  });
});
