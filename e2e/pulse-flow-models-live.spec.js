// @ts-check
// Live coverage for the Settings → Repositories flow-model pickers. No mocked APIs:
// drives the real UI against the running gateway + pulse, proving the global defaults
// card and the per-repo pickers persist through the same endpoints the production UI
// uses, and that the per-repo picker advertises the global default it inherits.
// Restores the exact prior llm_models state (global + repo) before finishing.
import { test, expect } from './fixtures/index.js';
import { BACKEND_BASE_URL, getPulseToken, injectPulseAuth } from './utils/pulse-helpers.js';

const token = getPulseToken();

async function api(request, method, path, body) {
  const res = await request.fetch(`${BACKEND_BASE_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    data: body ? JSON.stringify(body) : undefined,
    timeout: 30000,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { error: text };
  }
  return { ok: res.ok(), status: res.status(), body: json };
}

// The backend stores a sparse map; normalize to plain {flow: model} for restores.
function modelMap(blob) {
  const out = {};
  for (const key of ['review', 'rca', 'fix', 'ut']) {
    if (blob && typeof blob[key] === 'string' && blob[key].trim()) out[key] = blob[key].trim();
  }
  return out;
}

test.describe('Pulse flow-model preferences live', () => {
  test.skip(!token, 'No Pulse token (set PULSE_E2E_TOKEN or sign in to populate storageState).');

  test.beforeEach(async ({ context }) => {
    await injectPulseAuth(context, token);
    await context.addInitScript(() => {
      globalThis.localStorage.setItem('aziron:left-sidebar-open', 'false');
      globalThis.localStorage.removeItem('aziron_backend_url');
    });
  });

  test('global default + repo override persist with repo-wins precedence', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);

    // Snapshot current state so the test leaves the deployment exactly as found.
    const autonomyBefore = await api(request, 'GET', '/api/v1/pulse/autonomy');
    expect(autonomyBefore.ok, `autonomy GET failed: ${autonomyBefore.status}`).toBeTruthy();
    const connectionsBefore = await api(request, 'GET', '/api/v1/pulse/git-connections');
    expect(connectionsBefore.ok, `connections GET failed: ${connectionsBefore.status}`).toBeTruthy();
    const targetConn = (connectionsBefore.body.connections || [])[0];
    expect(targetConn, 'no linked repo to exercise the per-repo picker').toBeTruthy();
    const globalRestore = modelMap(autonomyBefore.body.llm_models);
    const repoRestore = modelMap(targetConn.llm_models);

    try {
      await page.goto('/pulse/settings/repositories', { waitUntil: 'domcontentloaded' });

      // The global defaults card renders on the Linked tab.
      const card = page.getByTestId('global-flow-models');
      await expect(card).toBeVisible();
      await expect(card).toContainText('Flow models');

      // 1. Set the GLOBAL rca default. The picker PUTs the full map and reflects it.
      await card.getByTestId('global-flow-model-rca').click();
      const putWait = page.waitForResponse(
        (r) => /\/api\/v1\/pulse\/autonomy$/.test(r.url()) && r.request().method() === 'PUT'
      );
      await page.getByRole('button', { name: 'claude-sonnet-4-6', exact: true }).click();
      const putRes = await putWait;
      expect(putRes.ok()).toBeTruthy();
      await expect(card.getByTestId('global-flow-model-rca')).toContainText('claude-sonnet-4-6');

      // 2. The repo picker inherits: trigger shows "global" and the dropdown names the
      //    resolved global default so the choice is informed.
      const repoCard = page
        .locator('div.group', { hasText: targetConn.repo_full_name })
        .first();
      const repoRcaTrigger = repoCard.getByTestId('flow-model-rca');
      await expect(repoRcaTrigger).toContainText('rca: global');
      await repoRcaTrigger.click();
      await expect(
        page.getByRole('button', { name: 'Global (claude-sonnet-4-6)', exact: true })
      ).toBeVisible();

      // 3. Pin the repo's rca to a DIFFERENT model — the repo override must win.
      const patchWait = page.waitForResponse(
        (r) =>
          new RegExp(`/api/v1/pulse/git-connections/${targetConn.id}$`).test(r.url()) &&
          r.request().method() === 'PATCH'
      );
      await page.getByRole('button', { name: 'gpt-5.4', exact: true }).click();
      const patchRes = await patchWait;
      expect(patchRes.ok()).toBeTruthy();
      await expect(repoRcaTrigger).toContainText('rca: gpt-5.4');

      // 4. Persistence + precedence, straight from the live APIs the flows resolve from:
      //    repo override (gpt-5.4) beats the tenant/global default (claude-sonnet-4-6).
      const autonomyAfter = await api(request, 'GET', '/api/v1/pulse/autonomy');
      expect(autonomyAfter.body.llm_models?.rca).toBe('claude-sonnet-4-6');
      const connectionsAfter = await api(request, 'GET', '/api/v1/pulse/git-connections');
      const connAfter = (connectionsAfter.body.connections || []).find(
        (c) => c.id === targetConn.id
      );
      expect(connAfter?.llm_models?.rca).toBe('gpt-5.4');

      // 5. Reload — the pickers rehydrate from the persisted state, not local memory.
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('global-flow-model-rca')).toContainText('claude-sonnet-4-6');
      await expect(
        page
          .locator('div.group', { hasText: targetConn.repo_full_name })
          .first()
          .getByTestId('flow-model-rca')
      ).toContainText('rca: gpt-5.4');
    } finally {
      // Leave the deployment exactly as found.
      const restoreGlobal = await api(request, 'PUT', '/api/v1/pulse/autonomy', {
        llm_models: globalRestore,
      });
      const restoreRepo = await api(
        request,
        'PATCH',
        `/api/v1/pulse/git-connections/${targetConn.id}`,
        { llm_models: repoRestore }
      );
      expect(restoreGlobal.ok, 'failed to restore global llm_models').toBeTruthy();
      expect(restoreRepo.ok, 'failed to restore repo llm_models').toBeTruthy();
    }
  });
});
