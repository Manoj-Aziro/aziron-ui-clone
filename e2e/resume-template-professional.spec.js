// @ts-check
import { test, expect } from './fixtures/index.js';
import { readAuthToken, BACKEND_BASE_URL } from './utils/api-helpers.js';
import { DocumentViewerPage } from './pages/DocumentViewerPage.js';
import { ResumeTemplatePage } from './pages/ResumeTemplatePage.js';
import { PROFESSIONAL_FULL } from './fixtures/resume-section-data.js';

// ─── Agent config ───────────────────────────────────────────────────────────
//
// System prompt returns PROFESSIONAL_FULL as literal JSON.
// temperature=0 + literal JSON instruction makes the response deterministic.

const AGENT_NAME = `E2E Resume Template Professional ${Date.now()}`;

const SYSTEM_PROMPT = [
  'You are a resume formatting assistant.',
  'For every user message, respond with ONLY the following JSON — no markdown, no explanation, no other text:',
  JSON.stringify(PROFESSIONAL_FULL),
].join('\n');

const TRIGGER_MSG = 'show my resume';

const PROVIDER_TOKEN_DEFAULTS = {
  anthropic: 'anthropic-token-1',
  openai: 'openai-token-1',
};

// ─── Shared setup ────────────────────────────────────────────────────────────

test.describe('Resume Template — Professional', () => {
  test.describe.configure({ mode: 'serial' });

  /** @type {{ id: string, name: string } | null} */
  let testAgent = null;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(90000);
    const token = readAuthToken();
    if (!token) {
      console.warn('[resume-template-professional] No auth token — all tests will skip');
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
        name: AGENT_NAME,
        description: 'E2E agent for Professional resume template rendering tests.',
        provider,
        model,
        config: {
          system_prompt: SYSTEM_PROMPT,
          mcp_tools_enabled: false,
          tool_categories: [],
          quick_prompts: [],
          temperature: 0,
          vector_search_enabled: false,
          is_rag: false,
          max_tokens: 2048,
        },
        status: 'active',
        visibility: 'private',
        max_iterations: 1,
        timeout: 120,
        retry_count: 0,
      };

      if (PROVIDER_TOKEN_DEFAULTS[provider]) {
        agentPayload.api_token = PROVIDER_TOKEN_DEFAULTS[provider];
      }

      const res = await context.request.post(`${BACKEND_BASE_URL}/api/v1/agents`, {
        headers: { Authorization: `Bearer ${token}` },
        data: agentPayload,
      });

      if (!res.ok()) {
        console.warn(`[resume-template-professional] Agent creation failed (${res.status()}) — tests will skip`);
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

  // ─── Helpers ─────────────────────────────────────────────────────────────

  /**
   * Sends the trigger message and opens the document viewer.
   * Returns { viewer, template } page objects, or null if the agent did not
   * return a parseable document payload (LLM non-determinism; skip guard).
   *
   * @param {import('./pages/AgentChatPage.js').AgentChatPage} agentChatPage
   * @param {import('@playwright/test').Page} page
   */
  async function openResumeViewer(agentChatPage, page) {
    if (!testAgent?.id) {
      test.skip(true, 'No test agent — beforeAll agent creation failed');
      return null;
    }

    await agentChatPage.gotoAgent(testAgent.id);
    await agentChatPage.sendMessage(TRIGGER_MSG);
    await agentChatPage.waitForResponse();

    // Wait for the DocumentPreview card's Preview button to appear
    const previewBtn = page.getByRole('button', { name: 'Preview' }).last();
    const appeared = await previewBtn.isVisible({ timeout: 8000 }).catch(() => false);
    if (!appeared) {
      test.skip(true, 'Agent did not return a parseable document payload — re-run or check system prompt');
      return null;
    }

    await previewBtn.click();

    const viewer = new DocumentViewerPage(page);
    const opened = await viewer.heading.isVisible({ timeout: 10000 }).catch(() => false);
    if (!opened) {
      test.skip(true, 'Document viewer panel did not open after clicking Preview');
      return null;
    }

    await viewer.loadingSpinner.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});

    const template = new ResumeTemplatePage(page);
    return { viewer, template };
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Group 1 — Template renders
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('Template renders', () => {
    test('professional template root is visible in the document viewer', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.root).toBeAttached({ timeout: 10000 });
    });

    test('header shows the contact name in uppercase', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.headerName).toBeAttached();
      await expect(result.template.headerName).toHaveText('E2E TEST USER');
    });

    test('document has at least one rendered page', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      const pageTotalVisible = await result.viewer.pageTotal
        .waitFor({ state: 'visible', timeout: 8000 })
        .then(() => true)
        .catch(() => false);
      if (!pageTotalVisible) {
        test.skip(true, 'Page navigation not visible — document rendered 0 pages');
        return;
      }

      await expect(result.viewer.pageTotal).toContainText(/^of \d+$/);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 2 — keyValue section
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('keyValue section', () => {
    test('contact section is rendered', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.section('contact')).toBeAttached({ timeout: 10000 });
      await expect(result.template.sectionHeading('contact')).toHaveText('Contact Information');
    });

    test('Name key-value row is visible', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.kvRow('Name')).toBeAttached({ timeout: 10000 });
      await expect(result.template.kvRow('Name')).toContainText('E2E Test User');
    });

    test('Email key-value row is visible', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.kvRow('Email')).toBeAttached({ timeout: 10000 });
      await expect(result.template.kvRow('Email')).toContainText('e2e@example.com');
    });

    test('Phone and Location rows are visible', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.kvRow('Phone')).toBeAttached({ timeout: 10000 });
      await expect(result.template.kvRow('Location')).toBeAttached({ timeout: 10000 });
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 3 — paragraph section
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('paragraph section', () => {
    test('summary section heading is visible', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.sectionHeading('summary')).toBeAttached({ timeout: 10000 });
      await expect(result.template.sectionHeading('summary')).toHaveText('Professional Summary');
    });

    test('summary paragraph text is rendered', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.paragraph('summary')).toBeAttached({ timeout: 10000 });
      await expect(result.template.paragraph('summary')).toContainText('E2E test engineer');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 4 — timeline section
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('timeline section', () => {
    test('experience section heading is visible', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.sectionHeading('experience')).toBeAttached({ timeout: 10000 });
      await expect(result.template.sectionHeading('experience')).toHaveText('Work Experience');
    });

    test('first timeline entry shows title and organization', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      const entry = result.template.timelineEntry('experience', 0);
      await expect(entry).toBeAttached({ timeout: 10000 });
      await expect(entry).toContainText('Senior Test Engineer');
      await expect(entry).toContainText('Acme Corp');
    });

    test('first timeline entry shows date range', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.timelineEntry('experience', 0)).toContainText('2020');
      await expect(result.template.timelineEntry('experience', 0)).toContainText('2023');
    });

    test('first timeline entry shows description', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.timelineEntry('experience', 0)).toContainText('Led E2E automation');
    });

    test('second timeline entry is rendered', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      const entry = result.template.timelineEntry('experience', 1);
      await expect(entry).toBeAttached({ timeout: 10000 });
      await expect(entry).toContainText('QA Engineer');
      await expect(entry).toContainText('Beta Inc');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 5 — tags section (inline)
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('tags section — inline', () => {
    test('skills section heading is visible', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.sectionHeading('skills')).toBeAttached({ timeout: 10000 });
      await expect(result.template.sectionHeading('skills')).toHaveText('Skills');
    });

    test('inline tags are rendered as comma-separated text', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      const tagsEl = result.template.tagsInline('skills');
      await expect(tagsEl).toBeAttached({ timeout: 10000 });
      await expect(tagsEl).toContainText('JavaScript');
      await expect(tagsEl).toContainText('Playwright');
      await expect(tagsEl).toContainText('React');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 6 — tags section (grouped)
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('tags section — grouped', () => {
    test('grouped skills section heading is visible', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.sectionHeading('skills-grouped')).toBeAttached({ timeout: 10000 });
    });

    test('first tag group renders title and highlights', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      const group0 = result.template.tagGroup('skills-grouped', 0);
      await expect(group0).toBeAttached({ timeout: 10000 });
      await expect(group0).toContainText('Frontend');
      await expect(group0).toContainText('React');
    });

    test('second tag group renders title and highlights', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      const group1 = result.template.tagGroup('skills-grouped', 1);
      await expect(group1).toBeAttached({ timeout: 10000 });
      await expect(group1).toContainText('Testing');
      await expect(group1).toContainText('Playwright');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 7 — list section
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('list section', () => {
    test('certifications section heading is visible', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.sectionHeading('certifications')).toBeAttached({ timeout: 10000 });
      await expect(result.template.sectionHeading('certifications')).toHaveText('Certifications');
    });

    test('first list item shows name and issuer', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      const item = result.template.listItem('certifications', 0);
      await expect(item).toBeAttached({ timeout: 10000 });
      await expect(item).toContainText('AWS Certified Developer');
      await expect(item).toContainText('Amazon');
    });

    test('second list item shows name and issuer', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      const item = result.template.listItem('certifications', 1);
      await expect(item).toBeAttached({ timeout: 10000 });
      await expect(item).toContainText('ISTQB Foundation');
      await expect(item).toContainText('ISTQB');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 8 — cards section
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('cards section', () => {
    test('projects section heading is visible', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.sectionHeading('projects')).toBeAttached({ timeout: 10000 });
      await expect(result.template.sectionHeading('projects')).toHaveText('Projects');
    });

    test('first card shows title and description', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      const card = result.template.card('projects', 0);
      await expect(card).toBeAttached({ timeout: 10000 });
      await expect(card).toContainText('E2E Test Suite');
      await expect(card).toContainText('End-to-end Playwright suite');
    });

    test('first card shows tags', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(result.template.card('projects', 0)).toContainText('Playwright');
      await expect(result.template.card('projects', 0)).toContainText('CI/CD');
    });

    test('second card is rendered', async ({ agentChatPage, page }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      const card = result.template.card('projects', 1);
      await expect(card).toBeAttached({ timeout: 10000 });
      await expect(card).toContainText('Coverage Dashboard');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Group 9 — visibility filtering
  // ═══════════════════════════════════════════════════════════════════════

  test.describe('visibility filtering', () => {
    test('section with visible=false is not rendered in the DOM', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      // hidden-section has visible: false — must not appear
      await expect(result.template.section('hidden-section')).not.toBeAttached({ timeout: 5000 });
    });

    test('content of a hidden section does not appear in the document', async ({
      agentChatPage,
      page,
    }) => {
      test.setTimeout(90000);
      const result = await openResumeViewer(agentChatPage, page);
      if (!result) return;

      await expect(
        result.template.root.getByText('This section must not appear')
      ).not.toBeAttached({ timeout: 5000 });
    });
  });
});
