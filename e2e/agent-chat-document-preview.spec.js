// @ts-check
//
// Agent chat — document previews (original + converted) and their controls.
//
// Two distinct preview surfaces share the right-side panel + DocumentControls:
//   • Converted Document — an agent reply carrying a `viewType: 'preview'` payload
//     renders a DocumentPreview card; "Preview" opens ConvertedDocumentViewer
//     (handleDocumentPreview → showOriginal: false). The agent reply is mocked
//     (a real LLM won't emit the exact payload deterministically), mirroring
//     chat-json-renderer-utilities / chat-generated-image.
//   • Original Document — clicking a *sent* file attachment opens
//     OriginalDocumentViewer (handleFileAttachmentClick → handleFilePreview →
//     showOriginal: true). This path is real e2e: the file is genuinely attached,
//     uploaded and sent; only the agent's reply stream is mocked so the run is fast.
//
// Complements cv-agent-document.spec.js (converted viewer via a real LLM) by making
// the converted card path deterministic and adding the uncovered original viewer.

import { Buffer } from 'buffer';
import { test, expect } from './fixtures/index.js';
import {
  readAuthToken,
  discoverFirstProviderAndModel,
  createTestAgent,
  deleteAgentApi,
  buildAgentPayload,
} from './utils/api-helpers.js';
import { DocumentViewerPage } from './pages/DocumentViewerPage.js';

// 1x1 transparent PNG — valid image bytes for the original-image viewer.
const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

const sse = (events) => `${events.map((e) => `data: ${JSON.stringify(e)}`).join('\n\n')}\n\n`;

// A document payload that satisfies isPreviewPayload() (metadata.viewType === 'preview').
const DOC_PAYLOAD = {
  metadata: {
    viewType: 'preview',
    type: 'resume',
    title: 'E2E Doc Preview',
    filename: 'e2e-doc-preview.pdf',
  },
  sections: [
    {
      id: 'contact',
      type: 'keyValue',
      title: 'Contact Information',
      data: { Name: 'Test User', Email: 'test@example.com' },
    },
    {
      id: 'summary',
      type: 'paragraph',
      title: 'Professional Summary',
      data: 'E2E converted document summary text.',
    },
  ],
};

test.describe('Agent Chat — Document Preview', () => {
  test.use({ storageState: undefined });

  test('a sent file attachment renders a clickable thumbnail on the user message', async ({
    page,
  }) => {
    await page.goto('/?e2e-agent-chat-document-preview-mock=original-thumbnail', {
      waitUntil: 'domcontentloaded',
    });

    const result = await page.evaluate(async () => {
      const { exerciseOriginalAttachmentPreview } = await import(
        '/e2e/fixtures/chat-revamp-mock-exerciser.jsx'
      );
      return exerciseOriginalAttachmentPreview();
    });

    expect(result.thumbnailLabel).toContain('e2e-original.png');
    expect(result.previewName).toBe('e2e-original.png');
    expect(result.previewType).toBe('image/png');
    expect(result.showOriginal).toBe(true);
  });
});

test.describe('Agent Chat — Document Preview', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {string | null} */ let token = null;
  /** @type {Record<string, any> | null} */ let agent = null;
  let streamGlob = '';

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(90000);
    token = readAuthToken();
    if (!token) throw new Error('No auth token in e2e/.auth/user.json — run setup first');

    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      const pm = await discoverFirstProviderAndModel(context, token);
      agent = await createTestAgent(
        context,
        token,
        buildAgentPayload({ name: `E2E Doc Preview ${Date.now().toString(36)}`, ...pm })
      );
      if (agent?.id) streamGlob = `**/api/v1/agents/${agent.id}/stream**`;
    } finally {
      await context.close();
    }
  });

  test.afterAll(async ({ browser }) => {
    if (!token || !agent?.id) return;
    const context = await browser.newContext({ storageState: 'e2e/.auth/user.json' });
    try {
      await deleteAgentApi(context, token, agent.id);
    } finally {
      await context.close();
    }
  });

  test.beforeEach(async ({ agentChatPage }) => {
    test.skip(!agent, 'Agent seeding failed — backend unavailable');
    test.setTimeout(120000);
    await agentChatPage.gotoAgent(agent.id);
  });

  /** Mock the stream to return a single completed message with the given content. */
  async function streamReply(page, content) {
    await page.route(streamGlob, (route) =>
      route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
        body: sse([{ event_type: 'agent_response_complete', content }]),
      })
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Converted document preview (mocked agent reply → DocumentPreview card)
  // ═══════════════════════════════════════════════════════════════════════════

  test.describe('Converted document', () => {
    /**
     * Streams the document payload and waits for the DocumentPreview card.
     * @returns {Promise<{ previewBtn: import('@playwright/test').Locator, downloadBtn: import('@playwright/test').Locator }>}
     */
    async function showCard(agentChatPage, page) {
      await streamReply(page, JSON.stringify(DOC_PAYLOAD));
      await agentChatPage.sendMessage('format my document');
      const previewBtn = page.getByRole('button', { name: 'Preview' }).last();
      await expect(previewBtn).toBeVisible({ timeout: 15000 });
      await agentChatPage.waitForResponse();
      return { previewBtn, downloadBtn: page.getByRole('button', { name: 'Download' }).last() };
    }

    /** Opens the converted viewer panel and returns the viewer page object. */
    async function openViewer(agentChatPage, page) {
      const { previewBtn } = await showCard(agentChatPage, page);
      await previewBtn.click();
      const viewer = new DocumentViewerPage(page);
      await expect(viewer.heading).toBeVisible({ timeout: 10000 });
      await viewer.loadingSpinner.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
      return viewer;
    }

    test('agent document reply renders a DocumentPreview card with icon, title and buttons', async ({
      agentChatPage,
      page,
    }) => {
      const card = await showCard(agentChatPage, page);
      await expect(page.getByRole('img', { name: 'Document icon' }).last()).toBeVisible();
      await expect(page.getByText('E2E Doc Preview').last()).toBeVisible();
      await expect(card.previewBtn).toBeVisible();
      await expect(card.downloadBtn).toBeVisible();
    });

    test('clicking Preview opens the "Converted Document" viewer panel', async ({
      agentChatPage,
      page,
    }) => {
      const viewer = await openViewer(agentChatPage, page);
      await expect(viewer.heading).toBeVisible();
      await expect(viewer.toolbar).toBeVisible();
    });

    test('converted viewer zoom controls increase the zoom level', async ({
      agentChatPage,
      page,
    }) => {
      const viewer = await openViewer(agentChatPage, page);
      await expect(viewer.zoomDisplay).toHaveText('100%');
      await viewer.zoomIn.click();
      await expect(viewer.zoomDisplay).toHaveText('110%');
    });

    test('converted viewer download menu offers PDF and DOCX', async ({ agentChatPage, page }) => {
      const viewer = await openViewer(agentChatPage, page);
      await viewer.downloadTrigger.click();
      await expect(viewer.downloadPdf).toBeVisible({ timeout: 5000 });
      await expect(viewer.downloadDocx).toBeVisible({ timeout: 5000 });
    });

    test('Close preview hides the converted viewer panel', async ({ agentChatPage, page }) => {
      const viewer = await openViewer(agentChatPage, page);
      await viewer.closeBtn.click();
      await expect(viewer.heading).not.toBeVisible({ timeout: 5000 });
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Original document preview (real attachment → OriginalDocumentViewer)
  // ═══════════════════════════════════════════════════════════════════════════

  test.describe('Original document', () => {
    const FILE_NAME = 'e2e-original.png';

    /**
     * Attaches a real PNG, sends it (agent reply mocked for speed), and returns the
     * clickable attachment thumbnail on the sent user message.
     */
    async function attachAndSend(agentChatPage, page) {
      await streamReply(page, 'Received your file.');
      const fileMetadataId = 'e2e-original-meta';
      await page.route(`**/api/v1/agents/${agent.id}/files/upload**`, async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            files: [
              {
                file_name: FILE_NAME,
                file_metadata_id: fileMetadataId,
                status: 'uploaded',
              },
            ],
          }),
        });
      });
      await page.route(
        `**/api/v1/agents/${agent.id}/files/${fileMetadataId}/status**`,
        async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ file_metadata_id: fileMetadataId, status: 'completed' }),
          });
        }
      );

      const fileInput = page.locator('input[type="file"]').first();
      test.skip((await fileInput.count()) === 0, 'File input not present — upload disabled');

      await fileInput.setInputFiles({ name: FILE_NAME, mimeType: 'image/png', buffer: PNG_1x1 });
      await expect(page.getByText(FILE_NAME)).toBeVisible({ timeout: 8000 });

      await agentChatPage.chatInput.fill('preview my original file');
      await agentChatPage.sendButton.click();

      const thumbnail = page.getByRole('button', { name: `Open attachment ${FILE_NAME}` });
      await expect(thumbnail).toBeVisible({ timeout: 30000 });
      return thumbnail;
    }

    /** Opens the original viewer panel by clicking the sent attachment thumbnail. */
    async function openOriginal(agentChatPage, page) {
      const thumbnail = await attachAndSend(agentChatPage, page);
      await thumbnail.click();
      const originalHeading = page.getByRole('heading', { name: 'Original Document' });
      await expect(originalHeading).toBeVisible({ timeout: 10000 });
      return originalHeading;
    }

    test('uploaded file attachment renders a clickable thumbnail through the upload flow', async ({
      agentChatPage,
      page,
    }) => {
      const thumbnail = await attachAndSend(agentChatPage, page);
      await expect(thumbnail).toBeVisible();
    });

    test('clicking the attachment opens the "Original Document" viewer with the image', async ({
      agentChatPage,
      page,
    }) => {
      await openOriginal(agentChatPage, page);
      // OriginalDocumentViewer renders the image inside a role="img" container.
      await expect(page.getByRole('img', { name: /Image preview:/ })).toBeVisible({
        timeout: 10000,
      });
    });

    test('original viewer exposes zoom controls and a download button', async ({
      agentChatPage,
      page,
    }) => {
      await openOriginal(agentChatPage, page);
      const viewer = new DocumentViewerPage(page);
      await expect(viewer.toolbar).toBeVisible();
      await expect(viewer.zoomDisplay).toHaveText('100%');
      await viewer.zoomIn.click();
      await expect(viewer.zoomDisplay).toHaveText('110%');
      await viewer.zoomOut.click();
      await expect(viewer.zoomDisplay).toHaveText('100%');
      // Original viewer uses the simple (no format-selector) download button.
      await expect(viewer.downloadBtn).toBeVisible();
    });

    test('Close preview hides the original viewer panel', async ({ agentChatPage, page }) => {
      const originalHeading = await openOriginal(agentChatPage, page);
      await new DocumentViewerPage(page).closeBtn.click();
      await expect(originalHeading).not.toBeVisible({ timeout: 5000 });
    });
  });
});
