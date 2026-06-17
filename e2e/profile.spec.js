// @ts-check
//
// Profile page — REAL end-to-end, adaptive.
//
// The profile area renders entirely from HR-integration APIs (Keka employee + GMI
// insurance policy / enrollment / prefill / pending-status). The e2e user's
// insurance state is not seedable and the enrollment form does a real POST submit,
// so these tests:
//   • assert the deterministic structure that always renders (profile header, tabs,
//     overview Info / Work / Reporting / Activity cards, tab navigation), and
//   • adapt to whichever insurance state the backend returns (pending-enrollment
//     overview, submitted view, or redirect) using .or() + skip-guards.
//
// The real enrollment SUBMIT is never triggered (it would mutate HR records) — the
// form tests stop at opening the review modal.

import { test, expect } from './fixtures/index.js';

const LOAD = { timeout: 30000 };

test.describe('Profile', () => {
  // ─── Overview page (deterministic structure) ────────────────────────────────

  test.describe('Overview', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/profile');
      await expect(page).toHaveURL(/\/profile$/, LOAD);
    });

    test('renders the profile tabs bar with Overview and Insurance', async ({ page }) => {
      await expect(page.getByRole('link', { name: 'Overview' })).toBeVisible(LOAD);
      await expect(page.getByRole('link', { name: 'Insurance' })).toBeVisible();
    });

    test('shows the Info card with the personal-detail labels', async ({ page }) => {
      await expect(page.getByText('Info', { exact: true })).toBeVisible(LOAD);
      await expect(page.getByText('Full name')).toBeVisible();
      await expect(page.getByText('E-mail')).toBeVisible();
      await expect(page.getByText('Mobile')).toBeVisible();
      await expect(page.getByText('Location')).toBeVisible();
      await expect(page.getByText('Joining date')).toBeVisible();
    });

    test('shows the Work Information card with its labels', async ({ page }) => {
      await expect(page.getByText('Work Information')).toBeVisible(LOAD);
      await expect(page.getByText('Business unit')).toBeVisible();
      await expect(page.getByText('Department')).toBeVisible();
      await expect(page.getByText('Role', { exact: true })).toBeVisible();
      await expect(page.getByText('Work mode')).toBeVisible();
      await expect(page.getByText('Employee type')).toBeVisible();
      await expect(page.getByText('Cost center')).toBeVisible();
    });

    test('shows the Reporting Structure and Recent activity cards', async ({ page }) => {
      await expect(page.getByText('Reporting Structure')).toBeVisible(LOAD);
      await expect(page.getByText('Recent activity')).toBeVisible();
    });
  });

  // ─── Tab navigation ──────────────────────────────────────────────────────────

  test.describe('Navigation', () => {
    test('clicking the Insurance tab navigates into the insurance area', async ({ page }) => {
      await page.goto('/profile');
      await expect(page.getByRole('link', { name: 'Insurance' })).toBeVisible(LOAD);
      await page.getByRole('link', { name: 'Insurance' }).click();
      // Lands on the overview or the submitted route depending on enrollment status.
      await expect(page).toHaveURL(/\/profile\/insurance/, LOAD);
    });

    test('clicking the Overview tab returns to the profile overview', async ({ page }) => {
      await page.goto('/profile/insurance');
      await expect(page.getByRole('link', { name: 'Overview' })).toBeVisible(LOAD);
      await page.getByRole('link', { name: 'Overview' }).click();
      await expect(page).toHaveURL(/\/profile$/, LOAD);
      await expect(page.getByText('Work Information')).toBeVisible(LOAD);
    });
  });

  // ─── Insurance overview (adaptive) ──────────────────────────────────────────

  test.describe('Insurance overview', () => {
    test.describe.configure({ timeout: 60000 });

    const heroBadge = (page) => page.getByText('Enrollment open').first();
    const nonPendingNotice = (page) =>
      page.getByText(/Unable to check enrollment status|Request failed/);

    /**
     * Navigates to the insurance overview and waits until it settles on a real
     * terminal state: the pending-enrollment hero, or a notice/redirect when the
     * user has no open enrollment. Returns true when the pending overview rendered.
     *
     * Waiting directly for the hero (or a notice) rather than for the transient
     * "Loading insurance details..." text avoids racing the several sequential GMI
     * calls (prefill + pending-status + agent-config) the page depends on.
     */
    async function openInsuranceOverview(page) {
      await page.goto('/profile/insurance');
      await heroBadge(page)
        .or(nonPendingNotice(page))
        .first()
        .waitFor({ state: 'visible', timeout: 30000 })
        .catch(() => {});
      return heroBadge(page)
        .isVisible()
        .catch(() => false);
    }

    test('insurance area reaches a terminal state (pending overview, submitted, or notice)', async ({
      page,
    }) => {
      await openInsuranceOverview(page);
      // openInsuranceOverview already waited for a terminal marker to appear.
      await expect(heroBadge(page).or(nonPendingNotice(page)).first()).toBeVisible({
        timeout: 5000,
      });
    });

    test('pending overview shows the hero card and the welcome details card', async ({ page }) => {
      const pending = await openInsuranceOverview(page);
      test.skip(!pending, 'No pending-enrollment overview for this user');
      await expect(page.getByText('Enrollment open').first()).toBeVisible();
      await expect(page.getByText(/^Welcome,/)).toBeVisible();
      await expect(page.getByRole('button', { name: /Continue Enrollment/i }).first()).toBeVisible();
    });

    test('"What if I miss the deadline?" toggle expands the explainer', async ({ page }) => {
      const pending = await openInsuranceOverview(page);
      test.skip(!pending, 'No pending-enrollment overview for this user');
      await page.getByRole('button', { name: 'What if I miss the deadline?' }).click();
      await expect(
        page.getByText(/employee-only plan applies automatically/i)
      ).toBeVisible({ timeout: 5000 });
    });

    test('"View Policy Details" opens the policy preview sheet', async ({ page }) => {
      const pending = await openInsuranceOverview(page);
      test.skip(!pending, 'No pending-enrollment overview for this user');
      await page.getByRole('button', { name: 'Open policy details panel' }).click();
      await expect(page.getByText('Policy Preview')).toBeVisible({ timeout: 5000 });
      await expect(page.getByText("What's covered")).toBeVisible();
      await expect(page.getByText('Key highlights')).toBeVisible();
    });

    test('"Have questions?" opens the policy assistant and Back returns', async ({ page }) => {
      const pending = await openInsuranceOverview(page);
      test.skip(!pending, 'No pending-enrollment overview for this user');
      await page.getByRole('button', { name: /Have questions/i }).click();
      const backBtn = page.getByRole('button', { name: 'Back' });
      await expect(backBtn).toBeVisible({ timeout: 5000 });
      await backBtn.click();
      await expect(page.getByRole('button', { name: /Have questions/i })).toBeVisible({
        timeout: 5000,
      });
    });

    test('"Continue Enrollment" navigates to the enrollment form', async ({ page }) => {
      const pending = await openInsuranceOverview(page);
      test.skip(!pending, 'No pending-enrollment overview for this user');
      await page.getByRole('button', { name: /Continue Enrollment/i }).first().click();
      await expect(page).toHaveURL(/\/profile\/insurance\/enrollment/, LOAD);
    });
  });

  // ─── Enrollment form (adaptive — never submits) ─────────────────────────────

  test.describe('Enrollment form', () => {
    test('enrollment route renders the form or redirects when not pending', async ({ page }) => {
      await page.goto('/profile/insurance/enrollment');
      await page
        .getByText(/Checking enrollment status/i)
        .waitFor({ state: 'hidden', timeout: 20000 })
        .catch(() => {});

      const form = page.getByRole('heading', { name: 'Insurance Enrollment' });
      const redirectedToSubmitted = page.getByText('Submitted').first();
      const notice = page.getByText(/Unable to check enrollment status/);
      await expect(form.or(redirectedToSubmitted).or(notice)).toBeVisible({ timeout: 20000 });
    });

    test('when the form renders it shows the enrollment sections', async ({ page }) => {
      await page.goto('/profile/insurance/enrollment');
      await page
        .getByText(/Checking enrollment status/i)
        .waitFor({ state: 'hidden', timeout: 20000 })
        .catch(() => {});

      const formHeading = page.getByRole('heading', { name: 'Insurance Enrollment' });
      const hasForm = await formHeading.isVisible({ timeout: 20000 }).catch(() => false);
      test.skip(!hasForm, 'No pending enrollment — form redirected to submitted');

      await expect(page.getByText('Self Insurance Details')).toBeVisible({ timeout: 10000 });
    });
  });

  // ─── Submitted view (adaptive) ──────────────────────────────────────────────

  test.describe('Submitted enrollment', () => {
    test('submitted route reaches a terminal state', async ({ page }) => {
      await page.goto('/profile/insurance/submitted');
      await page
        .getByText('Loading insurance details...')
        .waitFor({ state: 'hidden', timeout: 20000 })
        .catch(() => {});

      // Submitted view, the "unable to check" notice, or a redirect into the
      // insurance overview (pending) — any is a valid terminal state.
      const submitted = page.getByText('Submitted').first();
      const notice = page.getByText(/Unable to check enrollment status/);
      const pendingOverview = page.getByText('Enrollment open').first();
      await expect(submitted.or(notice).or(pendingOverview).first()).toBeVisible({ timeout: 20000 });
    });
  });
});
