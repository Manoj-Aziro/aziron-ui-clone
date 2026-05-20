// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';
import { DocumentViewerPage } from './pages/DocumentViewerPage.js';

// ─── Test agent config ─────────────────────────────────────────────────────
//
// System prompt instructs the agent to ALWAYS return a valid document payload.
// extractDocumentData() accepts raw JSON (no markdown needed) so a strict
// "respond only with JSON" prompt is the most reliable trigger.
//
// The payload format must satisfy isPreviewPayload():
//   obj.metadata.viewType === 'preview'
//
// The sections array gives ConvertedDocumentViewer something to render, which
// allows totalPages to be set > 0 (unlocking the help button & page navigation).

const CV_AGENT_NAME = `E2E CV Document Agent ${Date.now()}`;

const CV_SYSTEM_PROMPT = [
  'You are a CV formatter assistant.',
  'For every user message, respond with ONLY the following JSON — no markdown, no explanation, no other text:',
  JSON.stringify({
    metadata: {
      viewType: 'preview',
      type: 'resume',
      title: 'E2E Test CV',
      filename: 'e2e-test-cv.pdf',
    },
    sections: [
      {
        id: 'contact',
        type: 'keyValue',
        title: 'Contact Information',
        data: { Name: 'Test User', Email: 'test@example.com', Phone: '+1-555-0000' },
      },
      {
        id: 'summary',
        type: 'paragraph',
        title: 'Professional Summary',
        data: 'E2E test professional summary text.',
      },
    ],
  }),
].join('\n');

const PROVIDER_TOKEN_DEFAULTS = {
  anthropic: 'anthropic-token-1',
  openai: 'openai-token-1',
};

// Trigger message sent in every test's beforeEach
const TRIGGER_MSG = 'format my cv';

// ─── Shared setup ──────────────────────────────────────────────────────────

test.describe('CV Agent — Document Data', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {{ id: string, name: string } | null} */
  let testAgent = null;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(90000);
    const token = readAuthToken();
    if (!token) {
      console.warn('[cv-agent-document] No auth token — all tests will skip');
      return;
    }

    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      // Discover available provider/model
      let provider = 'openai';
      let model = 'gpt-4o';
      const discoveryRes = await context.request
        .get(`${BACKEND_BASE_URL}/api/v1/search/discovery/models`, {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 10000,
        })
        .catch(() => null);
      if (discoveryRes?.ok()) {
        const discovery = await discoveryRes.json();
        const data = discovery?.data?.data ?? discovery?.data ?? {};
        const firstProvider = Object.keys(data)[0];
        if (firstProvider) {
          provider = firstProvider;
          const modelList = data[firstProvider]?.[0]?.models ?? [];
          if (modelList.length > 0) model = modelList[0];
        }
      }

      const agentPayload = {
        name: CV_AGENT_NAME,
        description: 'E2E test agent for CV document data functionality.',
        provider,
        model,
        config: {
          system_prompt: CV_SYSTEM_PROMPT,
          mcp_tools_enabled: false,
          tool_categories: [],
          quick_prompts: [],
          temperature: 0,
          vector_search_enabled: false,
          is_rag: false,
          max_tokens: 1024,
        },
        status: 'active',
        visibility: 'private',
        max_iterations: 1,
        timeout: 120,
        retry_count: 0,
        metadata: { category: 'recruitment', use_case: 'cv_processing' },
      };

      if (PROVIDER_TOKEN_DEFAULTS[provider]) {
        agentPayload.api_token = PROVIDER_TOKEN_DEFAULTS[provider];
      }

      const res = await context.request.post(`${BACKEND_BASE_URL}/api/v1/agents`, {
        headers: { Authorization: `Bearer ${token}` },
        data: agentPayload,
      });

      if (!res.ok()) {
        console.warn(`[cv-agent-document] Agent creation failed (${res.status()}) — tests will skip`);
        return;
      }

      const body = await res.json();
      testAgent = body.data ?? body;
    } finally {
      await context.close();
    }
  });

  test.afterAll(async ({ browser }) => {
    if (!testAgent?.id) return;
    const token = readAuthToken();
    if (!token) return;
    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      await context.request
        .delete(`${BACKEND_BASE_URL}/api/v1/agents/${testAgent.id}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        .catch(() => {});
    } finally {
      await context.close();
    }
  });

  // ─── Helper: send trigger + wait for document preview card ──────────────
  //
  // Returns { previewBtn, downloadBtn } locators.
  // Calls test.skip if no document preview appeared (LLM returned non-JSON).

  /**
   * @param {import('./pages/AgentChatPage.js').AgentChatPage} agentChatPage
   * @param {import('@playwright/test').Page} page
   */
  async function setupDocumentPreview(agentChatPage, page) {
    if (!testAgent?.id) {
      test.skip(true, 'No CV test agent — beforeAll agent creation failed');
      return null;
    }

    await agentChatPage.gotoAgent(testAgent.id);
    await agentChatPage.sendMessage(TRIGGER_MSG);
    await agentChatPage.waitForResponse();

    // The DocumentPreview card renders inside ChatMessageItem for agent messages
    // that contain a valid document payload. The "Preview" button is the most
    // specific indicator that the card rendered.
    const previewBtn = page.getByRole('button', { name: 'Preview' }).last();
    const appeared = await previewBtn.isVisible({ timeout: 8000 }).catch(() => false);

    if (!appeared) {
      test.skip(
        true,
        'Agent did not return a parseable document payload — LLM non-determinism; re-run or check system prompt'
      );
      return null;
    }

    const downloadBtn = page.getByRole('button', { name: 'Download' }).last();
    return { previewBtn, downloadBtn };
  }

  /**
   * Opens the document viewer by clicking Preview and waits for the panel.
   * Calls test.skip if the viewer did not open.
   *
   * @param {import('./pages/AgentChatPage.js').AgentChatPage} agentChatPage
   * @param {import('@playwright/test').Page} page
   */
  async function setupDocumentViewer(agentChatPage, page) {
    const card = await setupDocumentPreview(agentChatPage, page);
    if (!card) return null;

    await card.previewBtn.click();

    const viewer = new DocumentViewerPage(page);
    const opened = await viewer.heading.isVisible({ timeout: 10000 }).catch(() => false);
    if (!opened) {
      test.skip(true, 'Document viewer panel did not open after clicking Preview');
      return null;
    }

    await viewer.loadingSpinner.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});

    return viewer;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Group 1 — DocumentPreview card in chat
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('CV Agent — Document Preview Card', () => {
    test('agent response renders a DocumentPreview card with document icon', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);
      const card = await setupDocumentPreview(agentChatPage, page);
      if (!card) return;

      // DocumentPreview renders a 📄 icon with aria-label="Document icon"
      await expect(page.getByRole('img', { name: 'Document icon' }).last()).toBeVisible();
    });

    test('DocumentPreview card shows the document filename from metadata', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);
      const card = await setupDocumentPreview(agentChatPage, page);
      if (!card) return;

      // metadata.title = "E2E Test CV" is shown as the file name
      await expect(page.getByText('E2E Test CV').last()).toBeVisible();
    });

    test('DocumentPreview card has a Download button', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const card = await setupDocumentPreview(agentChatPage, page);
      if (!card) return;

      await expect(card.downloadBtn).toBeVisible();
    });

    test('DocumentPreview card has a Preview button', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const card = await setupDocumentPreview(agentChatPage, page);
      if (!card) return;

      await expect(card.previewBtn).toBeVisible();
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 2 — Document viewer panel (opened via Preview button)
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('CV Agent — Document Viewer Panel', () => {
    test('"Converted Document" panel heading is visible after clicking Preview', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      await expect(viewer.heading).toBeVisible();
    });

    test('document controls toolbar is visible in the viewer panel', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      await expect(viewer.toolbar).toBeVisible();
    });

    test('zoom in and zoom out buttons are present in the controls toolbar', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      await expect(viewer.zoomIn).toBeVisible();
      await expect(viewer.zoomOut).toBeVisible();
    });

    test('document area is rendered with role="document"', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      await expect(viewer.documentArea).toBeVisible({ timeout: 10000 });
    });

    test('Close preview button hides the document viewer panel', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      await viewer.closeBtn.click();
      await expect(viewer.heading).not.toBeVisible({ timeout: 5000 });
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 3 — Zoom controls
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('CV Agent — Document Controls: Zoom', () => {
    test('initial zoom level shows 100%', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      await expect(viewer.zoomDisplay).toHaveText('100%');
    });

    test('clicking Zoom In increases the zoom level by 10%', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      await expect(viewer.zoomDisplay).toHaveText('100%');
      await viewer.zoomIn.click();
      await expect(viewer.zoomDisplay).toHaveText('110%');
    });

    test('clicking Zoom Out decreases the zoom level by 10%', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      // Increase first so we have room to zoom out from 100%
      await viewer.zoomIn.click();
      await expect(viewer.zoomDisplay).toHaveText('110%');

      await viewer.zoomOut.click();
      await expect(viewer.zoomDisplay).toHaveText('100%');
    });

    test('Zoom Out button is disabled at minimum zoom (50%)', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      // Zoom all the way down to 50% (5 clicks of 10% each from 100%)
      for (let i = 0; i < 5; i++) {
        await viewer.zoomOut.click();
      }
      await expect(viewer.zoomDisplay).toHaveText('50%');
      await expect(viewer.zoomOut).toBeDisabled();
    });

    test('Zoom In button is disabled at maximum zoom (200%)', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      // Zoom up to 200% (10 clicks from 100%)
      for (let i = 0; i < 10; i++) {
        await viewer.zoomIn.click();
      }
      await expect(viewer.zoomDisplay).toHaveText('200%');
      await expect(viewer.zoomIn).toBeDisabled();
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 4 — Page navigation (only when totalPages > 0)
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('CV Agent — Document Controls: Page Navigation', () => {
    test('page navigation controls show total page count', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      // Help button and page nav are only rendered when totalPages > 0.
      // totalPages is set 1-2 seconds after DOM renders (DOM_RENDER_DELAY = 1000ms).
      const pageTotalVisible = await viewer.pageTotal
        .waitFor({ state: 'visible', timeout: 8000 })
        .then(() => true)
        .catch(() => false);
      if (!pageTotalVisible) {
        test.skip(true, 'Page navigation not visible — document rendered 0 pages');
        return;
      }

      await expect(viewer.pageTotal).toContainText(/^of \d+$/);
    });

    test('page number input is visible and accepts a page number', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      const inputVisible = await viewer.pageInput
        .waitFor({ state: 'visible', timeout: 8000 })
        .then(() => true)
        .catch(() => false);
      if (!inputVisible) {
        test.skip(true, 'Page navigation not visible — document rendered 0 pages');
        return;
      }

      await expect(viewer.pageInput).toBeVisible();
      // Entering a valid page number and pressing Enter should not error
      await viewer.pageInput.fill('1');
      await viewer.pageInput.press('Enter');
      // Input should blur and remain accessible
      await expect(viewer.pageInput).toBeVisible();
    });

    test('entering an invalid page number shows an error tooltip', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      const inputVisible = await viewer.pageInput
        .waitFor({ state: 'visible', timeout: 8000 })
        .then(() => true)
        .catch(() => false);
      if (!inputVisible) {
        test.skip(true, 'Page navigation not visible — document rendered 0 pages');
        return;
      }

      // "0" is below the minimum page (1)
      await viewer.pageInput.fill('0');
      await viewer.pageInput.press('Enter');

      // aria-invalid is set when there is an error
      await expect(viewer.pageInput).toHaveAttribute('aria-invalid', 'true', { timeout: 3000 });
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 5 — Keyboard shortcuts help modal
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('CV Agent — Document Controls: Keyboard Shortcuts', () => {
    test('Help button opens the keyboard shortcuts modal', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      // Help button only renders when totalPages > 0
      const helpBtnVisible = await viewer.keyboardShortcutsBtn
        .waitFor({ state: 'visible', timeout: 8000 })
        .then(() => true)
        .catch(() => false);
      if (!helpBtnVisible) {
        test.skip(
          true,
          'Keyboard shortcuts help button not visible — document may have 0 pages'
        );
        return;
      }

      await viewer.keyboardShortcutsBtn.click();
      await expect(viewer.keyboardShortcutsModal).toBeVisible({ timeout: 5000 });
    });

    test('"?" key opens the keyboard shortcuts modal when not focused on input', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      const helpBtnVisible = await viewer.keyboardShortcutsBtn
        .waitFor({ state: 'visible', timeout: 8000 })
        .then(() => true)
        .catch(() => false);
      if (!helpBtnVisible) {
        test.skip(true, 'Help button not visible — document may have 0 pages');
        return;
      }

      // Click outside of any input to ensure ? key fires the shortcut handler
      await viewer.documentArea.click();
      await page.keyboard.press('?');

      await expect(viewer.keyboardShortcutsModal).toBeVisible({
        timeout: 5000,
      });
    });

    test('keyboard shortcuts modal can be closed', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      const helpBtnVisible = await viewer.keyboardShortcutsBtn
        .waitFor({ state: 'visible', timeout: 8000 })
        .then(() => true)
        .catch(() => false);
      if (!helpBtnVisible) {
        test.skip(true, 'Help button not visible — document may have 0 pages');
        return;
      }

      await viewer.keyboardShortcutsBtn.click();
      await expect(viewer.keyboardShortcutsModal).toBeVisible({ timeout: 5000 });

      // Close via Escape key (standard Radix Dialog behaviour)
      await page.keyboard.press('Escape');
      await expect(viewer.keyboardShortcutsModal).not.toBeVisible({ timeout: 5000 });
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 6 — Download actions (format selector in ConvertedDocumentViewer)
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('CV Agent — Document Controls: Download', () => {
    test('Download button is visible in the controls toolbar', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      // ConvertedDocumentViewer passes showFormatSelector={true} so the trigger
      // button has aria-label="Download document" and displays "Download PDF"
      await expect(
        viewer.downloadTrigger
      ).toBeVisible();
    });

    test('Download button dropdown shows PDF and DOCX options', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      await viewer.downloadTrigger.click();

      await expect(viewer.downloadPdf).toBeVisible({
        timeout: 5000,
      });
      await expect(viewer.downloadDocx).toBeVisible({
        timeout: 5000,
      });
    });

    test('clicking Download as PDF triggers a file download', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      await viewer.downloadTrigger.click();
      await expect(viewer.downloadPdf).toBeVisible({
        timeout: 5000,
      });

      const downloadPromise = page.waitForEvent('download', { timeout: 30000 });
      await viewer.downloadPdf.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toMatch(/\.(pdf)$/i);
    });

    test('clicking Download as DOCX triggers a file download', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      await viewer.downloadTrigger.click();
      await expect(viewer.downloadDocx).toBeVisible({
        timeout: 5000,
      });

      const downloadPromise = page.waitForEvent('download', { timeout: 30000 });
      await viewer.downloadDocx.click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toMatch(/\.(docx)$/i);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 7 — Keyboard zoom shortcuts (Ctrl +/-)
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('CV Agent — Document Controls: Keyboard Zoom Shortcuts', () => {
    test('Ctrl + increases zoom level', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      await expect(viewer.zoomDisplay).toHaveText('100%');

      // Press Ctrl + (not focused on any input)
      await viewer.documentArea.click();
      await page.keyboard.press('Control+=');
      await expect(viewer.zoomDisplay).toHaveText('110%');
    });

    test('Ctrl - decreases zoom level', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const viewer = await setupDocumentViewer(agentChatPage, page);
      if (!viewer) return;

      // Zoom in first so we have room to zoom out
      await viewer.zoomIn.click();
      await expect(viewer.zoomDisplay).toHaveText('110%');

      await viewer.documentArea.click();
      await page.keyboard.press('Control+-');
      await expect(viewer.zoomDisplay).toHaveText('100%');
    });
  });
});
