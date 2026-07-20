// @ts-check
/* global window, Buffer, URL */
import { test, expect } from './fixtures/index.js';

// Self-seeded auth (no login dependency) + fully mocked skill APIs, mirroring the
// ta-mock pattern. Runs under the `skill-mock` project. These tests deterministically
// exercise the skill-marketplace UI: target-icon stack, version badge, tag chips,
// faceted filters, the detail sheet (prereqs/changelog), and the install handoff.

function makeJwt(payload) {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.sig`;
}

const seedAuth = async (page) => {
  const token = makeJwt({ sub: 'skill-e2e', exp: Math.floor(Date.now() / 1000) + 3600 });
  const state = {
    token,
    refreshToken: 'skill-e2e-refresh',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    user: {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'skill-e2e@aziron.local',
      first_name: 'Skill',
      last_name: 'E2E',
      role: 'user',
      groups: [],
    },
  };
  await page.addInitScript((s) => {
    window.localStorage.setItem('aziron-auth', JSON.stringify(s));
    window.localStorage.setItem('aziron:left-sidebar-open', 'true');
  }, state);
};

const SKILLS = [
  {
    id: 'sk-aws',
    slug: 'aws-cost-report',
    name: 'AWS Cost Report',
    description: 'Generate an AWS cost report and open a PR with findings.',
    targets: ['claude', 'codex'],
    tags: ['aws', 'finops'],
    category: 'devops',
    icon: 'aws',
    latest_version: '1.4.2',
    customized_for: [],
    has_prerequisites: true,
    visibility: 'public',
    updated_at: '2026-06-01T00:00:00Z',
  },
  {
    id: 'sk-pr',
    slug: 'pr-reviewer',
    name: 'PR Reviewer',
    description: 'Adversarial pull-request review.',
    targets: [], // empty ⇒ all supported targets
    tags: ['review', 'git'],
    category: 'quality',
    icon: '',
    latest_version: '2.0.0',
    customized_for: ['claude'],
    has_prerequisites: false,
    visibility: 'public',
    updated_at: '2026-06-02T00:00:00Z',
  },
  {
    id: 'sk-slack',
    slug: 'slack-notify',
    name: 'Slack Notify',
    description: 'Send Slack notifications from your agent.',
    targets: ['claude'],
    tags: ['slack'],
    category: 'devops',
    icon: '',
    latest_version: '1.0.0',
    customized_for: [],
    has_prerequisites: false,
    visibility: 'public',
    updated_at: '2026-06-03T00:00:00Z',
  },
];

const TELEMETRY = {
  'sk-aws': { install_count: 42, avg_rating: 4.5, rating_count: 8 },
  'sk-pr': { install_count: 100, avg_rating: 4.0, rating_count: 20 },
  'sk-slack': { install_count: 5, avg_rating: 0, rating_count: 0 },
};

function detailFor(id) {
  const s = SKILLS.find((x) => x.id === id) || SKILLS[0];
  return {
    ...s,
    author_id: 'author-1',
    author_handle: 'alice',
    author_name: 'Alice Author',
    install_count: TELEMETRY[id]?.install_count ?? 0,
    avg_rating: TELEMETRY[id]?.avg_rating ?? 0,
    rating_count: TELEMETRY[id]?.rating_count ?? 0,
    prerequisites: s.has_prerequisites
      ? [
          {
            id: 'aws-cli',
            label: 'AWS CLI installed',
            check: { kind: 'binary', value: 'aws' },
            install: 'brew install awscli',
            targets: ['claude', 'codex'],
          },
        ]
      : [],
    files: [
      {
        file_path: `${s.slug}/SKILL.md`,
        content: `---\nname: ${s.slug}\n---\n# ${s.name}\n\nThis is the overview body for ${s.name}.`,
        is_executable: false,
      },
    ],
  };
}

function versionsFor(id) {
  const s = SKILLS.find((x) => x.id === id) || SKILLS[0];
  return [
    {
      id: `${id}-v-latest`,
      version: s.latest_version,
      release_notes: 'Latest release notes.',
      published_at: '2026-06-03T00:00:00Z',
      published_by: 'author-1',
      // SKILL.md changed (sha differs) + a new report.py added vs v1.0.0.
      manifest: {
        schemaVersion: 2,
        files: [
          { path: `${s.slug}/SKILL.md`, sha256: 'sha-skill-v2' },
          { path: `${s.slug}/report.py`, sha256: 'sha-report-v1' },
        ],
      },
    },
    {
      id: `${id}-v-100`,
      version: '1.0.0',
      release_notes: 'Initial release.',
      published_at: '2026-05-01T00:00:00Z',
      published_by: 'author-1',
      manifest: {
        schemaVersion: 1,
        files: [{ path: `${s.slug}/SKILL.md`, sha256: 'sha-skill-v1' }],
      },
    },
  ];
}

const mockApi = async (page) => {
  // Generic empty fallback for unrelated app-shell calls (registered first so the
  // specific routes below take precedence — Playwright matches newest-first).
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({
      status: 200,
      json: {
        items: [],
        data: [],
        skills: [],
        agents: [],
        flows: [],
        results: [],
        notifications: [],
      },
    })
  );

  await page.route('**/api/v1/marketplace**', (route) =>
    route.fulfill({ json: { agents: [], flows: [], metadata: {} } })
  );

  await page.route('**/api/v1/skills**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.endsWith('/versions')) {
      const id = path.split('/')[4];
      return route.fulfill({ json: { versions: versionsFor(id) } });
    }
    const detailMatch = path.match(/\/api\/v1\/skills\/([^/]+)$/);
    if (detailMatch && detailMatch[1] !== 'resolve') {
      return route.fulfill({ json: detailFor(detailMatch[1]) });
    }
    return route.fulfill({
      json: {
        skills: SKILLS.map((s) => ({
          ...s,
          author_handle: 'alice',
          author_name: 'Alice Author',
          install_count: TELEMETRY[s.id]?.install_count ?? 0,
          avg_rating: TELEMETRY[s.id]?.avg_rating ?? 0,
          rating_count: TELEMETRY[s.id]?.rating_count ?? 0,
        })),
        total: SKILLS.length,
        limit: 100,
        offset: 0,
      },
    });
  });

  // Rating endpoint — accept and record.
  await page.route('**/api/v1/skills/*/rating', (route) =>
    route.fulfill({ status: 204, body: '' })
  );

  // Recommended collections (registered after the skills route so it wins).
  await page.route('**/api/v1/skills/collections', (route) =>
    route.fulfill({
      json: {
        collections: [
          {
            id: 'col-devops',
            slug: 'devops-bundle',
            name: 'DevOps Bundle',
            description: 'CI/CD and deployment skills.',
            icon: 'git-branch',
            role: 'DevOps Engineer',
            category: 'devops',
            position: 10,
            is_system: true,
          },
          {
            id: 'col-qa',
            slug: 'qa-bundle',
            name: 'QA Bundle',
            description: 'Testing skills.',
            icon: 'bug',
            role: 'QA Engineer',
            category: 'quality',
            position: 20,
            is_system: true,
          },
        ],
      },
    })
  );

  // By default the loopback helper is NOT running.
  await page.route('http://127.0.0.1:7878/**', (route) => route.abort());
};

test.describe('Skill Marketplace', () => {
  test.beforeEach(async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await seedAuth(page);
    await mockApi(page);
  });

  const card = (page, name) => page.getByTestId('marketplace-skill-card').filter({ hasText: name });

  test('skill cards show target-icon stack, version badge, tags, and setup chip', async ({
    page,
  }) => {
    await page.goto('/marketplace?only=skills');
    const cards = page.getByTestId('marketplace-skill-card');
    await expect(cards).toHaveCount(3, { timeout: 20000 });

    const aws = card(page, 'AWS Cost Report');
    await expect(aws.getByText('v1.4.2')).toBeVisible();
    await expect(aws.getByText('aws', { exact: true })).toBeVisible();
    await expect(aws.getByText('Setup', { exact: true })).toBeVisible();
    // Target stack exposes an aria-label listing supported tools.
    await expect(aws.getByRole('img', { name: /Supports Claude, Codex/ })).toBeVisible();
    // Author attribution.
    await expect(aws.getByText('by Alice Author')).toBeVisible();
    // Telemetry: install count + average rating.
    await expect(aws.getByTestId('install-count')).toContainText('42');
    await expect(aws.getByTestId('skill-rating')).toContainText('4.5');
  });

  test('recommended bundles render and "View bundle" filters by category', async ({ page }) => {
    await page.goto('/marketplace?only=skills');
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(3, { timeout: 20000 });

    const bundles = page.getByTestId('recommended-bundles');
    await expect(bundles).toBeVisible();
    // DevOps bundle matches aws-cost-report + slack-notify (both category: devops).
    await expect(bundles.getByTestId('bundle-devops-bundle')).toContainText('DevOps Bundle');
    await expect(bundles.getByTestId('bundle-devops-bundle')).toContainText('2');
    await expect(bundles.getByTestId('bundle-devops-bundle')).toContainText('View bundle');
    await expect(bundles.getByTestId('bundle-devops-bundle')).toContainText('Install all');
    await expect
      .poll(async () =>
        bundles.getByTestId('bundle-devops-bundle').evaluate((card) => {
          const cardRect = card.getBoundingClientRect();
          const actions = [...card.querySelectorAll('button')].map((button) =>
            button.getBoundingClientRect()
          );
          return actions.every(
            (rect) => rect.left >= cardRect.left && rect.right <= cardRect.right
          );
        })
      )
      .toBe(true);

    await page.getByTestId('bundle-view-devops-bundle').click();
    await expect(page).toHaveURL(/category=devops/);
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(2);
    await expect(page.getByText('PR Reviewer')).toHaveCount(0);
  });

  test('recommended bundle "Install all" copies the marketplace bundle install command', async ({
    page,
  }) => {
    await page.goto('/marketplace?only=skills');
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(3, { timeout: 20000 });

    await page.getByTestId('bundle-install-devops-bundle').click();
    await expect(page.getByTestId('bundle-install-devops-bundle')).toContainText('Copied');
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe('aziron skill bundle install devops-bundle --yes');
  });

  test('sort dropdown sets the sort URL param', async ({ page }) => {
    await page.goto('/marketplace?only=skills');
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(3, { timeout: 20000 });
    await page.getByTestId('filter-sort').selectOption('installs');
    await expect(page).toHaveURL(/sort=installs/);
  });

  test('rating a skill from the detail sheet posts the rating', async ({ page }) => {
    await page.goto('/marketplace?only=skills');
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(3, { timeout: 20000 });
    await card(page, 'AWS Cost Report').getByText('AWS Cost Report', { exact: true }).click();

    const sheet = page.getByTestId('skill-detail-sheet');
    await expect(sheet.getByTestId('detail-rating')).toBeVisible();

    const ratingReq = page.waitForRequest(
      (r) => r.url().includes('/rating') && r.method() === 'POST'
    );
    await sheet.getByTestId('rate-star-4').click();
    const req = await ratingReq;
    expect(JSON.parse(req.postData() || '{}')).toEqual({ rating: 4 });
  });

  test('tags= URL param filters the grid', async ({ page }) => {
    await page.goto('/marketplace?only=skills&tags=slack');
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(1, { timeout: 20000 });
    await expect(page.getByText('Slack Notify')).toBeVisible();
  });

  test('target filter narrows to skills that support the tool', async ({ page }) => {
    await page.goto('/marketplace?only=skills');
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(3, { timeout: 20000 });

    await page.getByTestId('filter-target-codex').click();
    await expect(page).toHaveURL(/target=codex/);
    // aws (claude,codex) + pr-reviewer (empty ⇒ all targets) match; slack drops.
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(2);
    await expect(page.getByText('Slack Notify')).toHaveCount(0);
  });

  test('Cursor target is available and matches provider-neutral skills', async ({ page }) => {
    await page.goto('/marketplace?only=skills');
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(3, { timeout: 20000 });

    await page.getByTestId('filter-target-cursor').click();
    await expect(page).toHaveURL(/target=cursor/);
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(1);
    await expect(page.getByText('PR Reviewer')).toBeVisible();
  });

  test('clicking a tag chip on a card applies the tag filter', async ({ page }) => {
    await page.goto('/marketplace?only=skills');
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(3, { timeout: 20000 });

    await card(page, 'AWS Cost Report').getByText('finops', { exact: true }).click();
    await expect(page).toHaveURL(/tags=finops/);
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(1);
    await expect(page.getByText('AWS Cost Report', { exact: true })).toBeVisible();
  });

  test('opening a card shows the detail sheet with prerequisites, changelog, and install command', async ({
    page,
  }) => {
    await page.goto('/marketplace?only=skills');
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(3, { timeout: 20000 });
    await card(page, 'AWS Cost Report').getByText('AWS Cost Report', { exact: true }).click();

    const sheet = page.getByTestId('skill-detail-sheet');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId('detail-name')).toHaveText('AWS Cost Report');
    await expect(sheet.getByTestId('detail-author')).toContainText('Alice Author');

    await sheet.getByTestId('detail-tab-prerequisites').click();
    await expect(sheet.getByTestId('prereq-item')).toContainText('AWS CLI installed');

    await sheet.getByTestId('detail-tab-versions').click();
    await expect(sheet.getByTestId('version-row').first()).toContainText('v1.4.2');

    await expect(sheet.getByTestId('install-command')).toContainText(
      'aziron skill install aws-cost-report'
    );
  });

  test('changelog shows per-version file diff from manifest sha256', async ({ page }) => {
    await page.goto('/marketplace?only=skills');
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(3, { timeout: 20000 });
    await card(page, 'AWS Cost Report').getByText('AWS Cost Report', { exact: true }).click();

    const sheet = page.getByTestId('skill-detail-sheet');
    await sheet.getByTestId('detail-tab-versions').click();
    const rows = sheet.getByTestId('version-row');
    // Newest first: v1.4.2 vs v1.0.0 → SKILL.md changed + report.py added.
    await expect(rows.first().getByTestId('version-diff')).toContainText('+1 · ~1 · -0');
    await expect(rows.first()).toContainText('report.py');
    // Oldest is the initial release.
    await expect(rows.last().getByTestId('version-diff')).toContainText('1 files');
  });

  test('install copy-command works and shows the helper hint when the CLI helper is absent', async ({
    page,
  }) => {
    await page.goto('/marketplace?only=skills');
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(3, { timeout: 20000 });
    await card(page, 'Slack Notify').getByText('Slack Notify', { exact: true }).click();

    const sheet = page.getByTestId('skill-detail-sheet');
    await expect(sheet.getByTestId('helper-unavailable')).toBeVisible({ timeout: 15000 });

    await sheet.getByTestId('copy-install-command').click();
    await expect(sheet.getByTestId('copy-install-command')).toContainText('Copied');
  });

  test('one-click install streams progress when the loopback helper is detected', async ({
    page,
  }) => {
    // Override the default abort: the helper is up and answers ping + install (SSE).
    await page.route('http://127.0.0.1:7878/v1/ping', (route) =>
      route.fulfill({ json: { ok: true, tools: ['claude', 'codex'] } })
    );
    await page.route('http://127.0.0.1:7878/v1/skills/install', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: [
          'event: phase\ndata: {"phase":"resolve"}',
          'event: tool\ndata: {"tool":"claude","status":"installed","version":"1.4.2"}',
          'event: summary\ndata: {"slug":"aws-cost-report","tools":[]}',
          'event: done\ndata: {"ok":true}',
          '',
        ].join('\n\n'),
      })
    );

    await page.goto('/marketplace?only=skills');
    await expect(page.getByTestId('marketplace-skill-card')).toHaveCount(3, { timeout: 20000 });
    await card(page, 'AWS Cost Report').getByText('AWS Cost Report', { exact: true }).click();

    const sheet = page.getByTestId('skill-detail-sheet');
    await expect(sheet.getByTestId('helper-available')).toBeVisible({ timeout: 15000 });

    await sheet.getByTestId('install-via-cli').click();
    await expect(sheet.getByTestId('tool-result-claude')).toContainText('installed', {
      timeout: 15000,
    });
  });
});
