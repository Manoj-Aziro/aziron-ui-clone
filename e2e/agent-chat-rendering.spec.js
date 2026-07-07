// @ts-check
//
// Agent chat — response rendering & preview coverage (hybrid: real browser,
// mocked agent stream). A real LLM won't deterministically emit specific
// markdown / tables / code / images, so — like chat-json-renderer-utilities.spec.js
// and chat-generated-image.spec.js — the agent stream (and image endpoints) are
// mocked while the rendering runs in the real browser DOM.
//
// Complements the existing rendering specs (json-renderer fences, generated images,
// FlowNodeResultCard, status accordion, CV document preview) by covering the plain
// Streamdown markdown path that every ordinary agent reply flows through:
//   • Markdown: headings, bold, lists, links, blockquote, inline code
//   • GFM tables
//   • Fenced code blocks
//   • Markdown image → click opens the right-side image preview panel

import { Buffer } from 'buffer';
import { test, expect } from './fixtures/index.js';
import {
  readAuthToken,
  discoverFirstProviderAndModel,
  createTestAgent,
  deleteAgentApi,
  buildAgentPayload,
} from './utils/api-helpers.js';

// 1x1 transparent PNG — valid image bytes for the markdown-image / preview path.
const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);
const MD_IMAGE_PATH = '/api/v1/files/e2e-render-image/stream';

const sse = (events) => `${events.map((e) => `data: ${JSON.stringify(e)}`).join('\n\n')}\n\n`;

test.describe('Agent Chat — Response Rendering', () => {
  test.use({ storageState: undefined });

  test('renders markdown headings, bold, lists, links, blockquote and inline code', async ({
    page,
  }) => {
    await page.goto('/?e2e-agent-chat-rendering-mock=markdown', {
      waitUntil: 'domcontentloaded',
    });

    const result = await page.evaluate(async () => {
      const { exerciseMarkdownRendering } = await import(
        '/e2e/fixtures/chat-rendering-logic-exerciser.jsx'
      );
      return exerciseMarkdownRendering();
    });

    expect(result.heading).toContain('Rendered Heading');
    expect(result.strong).toContain('bolded text');
    expect(result.code).toContain('inlineCode');
    expect(result.listItems.join('\n')).toContain('First bullet');
    expect(result.listItems.join('\n')).toContain('Second bullet');
    expect(result.blockquote).toContain('A quoted insight.');
    expect(result.linkHref).toContain('https://example.com');
  });
});

test.describe('Agent Chat — Response Rendering', () => {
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
        buildAgentPayload({ name: `E2E Chat Rendering ${Date.now().toString(36)}`, ...pm })
      );
      if (agent?.id) streamGlob = `**/api/v1/agents/${agent.id}/stream`;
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
    test.setTimeout(90000);
    await agentChatPage.gotoAgent(agent.id);
  });

  /**
   * Mock the agent stream to return a single completed assistant message.
   * @param {import('@playwright/test').Page} page
   * @param {string} content markdown content
   */
  async function streamContent(page, content) {
    await page.route(streamGlob, (route) =>
      route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
        body: sse([{ event_type: 'agent_response_complete', content }]),
      })
    );
  }

  // ─── Markdown formatting ────────────────────────────────────────────────────

  test('streamed response renders markdown headings, bold, lists, links, blockquote and inline code', async ({
    agentChatPage,
    page,
  }) => {
    const md = [
      '# Rendered Heading',
      '',
      'This is **bolded text** and `inlineCode` in a paragraph.',
      '',
      '- First bullet',
      '- Second bullet',
      '',
      '> A quoted insight.',
      '',
      '[Example Link](https://example.com)',
    ].join('\n');

    await streamContent(page, md);
    await agentChatPage.sendMessage('render markdown');

    await expect(page.getByRole('heading', { name: 'Rendered Heading' })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.locator('strong', { hasText: 'bolded text' })).toBeVisible();
    await expect(page.locator('code', { hasText: 'inlineCode' })).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'First bullet' })).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'Second bullet' })).toBeVisible();
    await expect(page.locator('blockquote')).toContainText('A quoted insight.');
    await expect(page.getByRole('link', { name: 'Example Link' })).toHaveAttribute(
      'href',
      'https://example.com'
    );
    await agentChatPage.waitForResponse();
  });

  // ─── GFM table ────────────────────────────────────────────────────────────────

  test('renders a GFM markdown table', async ({ agentChatPage, page }) => {
    const md = [
      '| Product | Sales |',
      '| --- | --- |',
      '| Widget A | 320 |',
      '| Widget B | 215 |',
    ].join('\n');

    await streamContent(page, md);
    await agentChatPage.sendMessage('render a table');

    await expect(page.getByRole('table')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('columnheader', { name: 'Product' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Widget A' })).toBeVisible();
    await expect(page.getByRole('cell', { name: '320' })).toBeVisible();
    await agentChatPage.waitForResponse();
  });

  // ─── Fenced code block ──────────────────────────────────────────────────────────

  test('renders a fenced code block with its code content', async ({ agentChatPage, page }) => {
    const md = ['Here is some code:', '', '```js', 'const answer = 42;', 'console.log(answer);', '```'].join(
      '\n'
    );

    await streamContent(page, md);
    await agentChatPage.sendMessage('render code');

    // @streamdown/code renders the fence into a <pre>; shiki tokenises into spans,
    // so assert on the concatenated text content of the code block.
    const pre = page.locator('pre').filter({ hasText: 'const answer = 42' });
    await expect(pre).toBeVisible({ timeout: 15000 });
    await expect(pre).toContainText('console.log(answer)');
    await agentChatPage.waitForResponse();
  });

  // ─── Markdown image + preview panel ─────────────────────────────────────────────

  test('renders a markdown image and opens the preview panel on click', async ({
    agentChatPage,
    page,
  }) => {
    await page.route(`**${MD_IMAGE_PATH}`, (route) =>
      route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1x1 })
    );
    await streamContent(page, `Here is a diagram: ![diagram](${MD_IMAGE_PATH})`);

    await agentChatPage.sendMessage('show me an image');

    const image = page.getByTestId('chat-image');
    await expect(image).toBeVisible({ timeout: 15000 });
    await agentChatPage.waitForResponse();

    // Clicking the (clickable) chat image opens the right-side preview panel.
    await image.click();
    const closePreview = page.getByRole('button', { name: 'Close preview' });
    await expect(closePreview).toBeVisible({ timeout: 10000 });

    // And it can be dismissed.
    await closePreview.click();
    await expect(closePreview).not.toBeVisible({ timeout: 5000 });
  });
});
