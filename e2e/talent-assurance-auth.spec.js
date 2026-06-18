// @ts-check
/* global window */
import { test, expect } from './fixtures/index.js';

const seedAuthState = async (page, groups) => {
  const authState = {
    token: 'ta-e2e-access-token',
    refreshToken: 'ta-e2e-refresh-token',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'ta-e2e@aziron.local',
      role: 'user',
      groups,
    },
  };

  await page.addInitScript((state) => {
    window.localStorage.setItem('aziron-auth', JSON.stringify(state));
    window.localStorage.setItem('aziron:left-sidebar-open', 'true');
  }, authState);
};

const mockTalentAssuranceApis = async (page) => {
  await page.route('**/api/v1/apps', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: [
          {
            name: 'Talent Assurance',
            slug: 'talent-assurance-service',
            route_prefix: '/ta',
            access_mode: 'groups_only',
            status: 'active',
          },
        ],
      }),
    });
  });

  const paged = (total, data = []) => ({
    data,
    total,
    page: 1,
    limit: 25,
  });

  await page.route('**/api/v1/ta/requisitions**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        paged(2, [
          {
            id: 'req-e2e-1',
            title: 'Senior Go Developer',
            department: 'Engineering',
            location: 'Bengaluru',
            status: 'open',
          },
          {
            id: 'req-e2e-2',
            title: 'Cloud Platform Lead',
            department: 'Platform',
            location: 'Remote',
            status: 'on_hold',
          },
        ])
      ),
    });
  });

  await page.route('**/api/v1/ta/candidates**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(paged(3)),
    });
  });

  await page.route('**/api/v1/ta/applications**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(paged(4)),
    });
  });

  await page.route('**/api/v1/ta/sessions**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(paged(5)),
    });
  });
};

test.describe('Talent Assurance route access', () => {
  test('redirects authenticated users without TA groups away from /interview', async ({ page }) => {
    await seedAuthState(page, ['engineering']);

    await page.goto('/interview/dashboard');

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });
  });

  test('renders dashboard stats and requisitions for a TA recruiter', async ({ page }) => {
    await seedAuthState(page, ['az_ta_recruiter']);
    await mockTalentAssuranceApis(page);

    await page.goto('/interview/dashboard');

    await expect(page).toHaveURL(/\/interview\/dashboard/, { timeout: 10000 });
    await expect(page.getByRole('heading', { name: /interview management/i })).toBeVisible();
    await expect(page.getByText('Requisitions').first()).toBeVisible();
    await expect(page.getByText('2').first()).toBeVisible();
    await expect(page.getByText('Interview Sessions')).toBeVisible();
    await expect(page.getByText('5').first()).toBeVisible();

    await page.getByRole('link', { name: /view requisitions/i }).click();

    await expect(page).toHaveURL(/\/interview\/requisitions/, { timeout: 10000 });
    await expect(page.getByRole('heading', { name: /requisitions/i })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Senior Go Developer' })).toBeVisible();
    await expect(page.getByText('Cloud Platform Lead')).toBeVisible();
  });
});
