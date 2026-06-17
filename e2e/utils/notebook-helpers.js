// @ts-check

/** @typedef {import('@playwright/test').Page} Page */

export const SAMPLE_NOTEBOOKS = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'analysis',
    size_bytes: 2048,
    created_at: '2026-01-15T10:00:00Z',
    updated_at: '2026-01-15T10:00:00Z',
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    name: 'training',
    size_bytes: 4096,
    created_at: '2026-02-01T08:30:00Z',
    updated_at: '2026-02-01T08:30:00Z',
  },
];

export const SAMPLE_PY_CONTENT = '# E2E notebook\nprint("Hello from Aziron Notebooks!")\n';

export const SAMPLE_IPYNB_CONTENT = JSON.stringify({
  cells: [
    { cell_type: 'markdown', source: '# Training Notebook\n\nE2E ipynb fixture.' },
    { cell_type: 'code', source: 'print("training")' },
  ],
  metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } },
  nbformat: 4,
  nbformat_minor: 5,
});

export const SAMPLE_RUNS = [
  {
    id: 'run-aaaa-bbbb-cccc-dddddddddddd',
    run_name: 'analysis_2026-03-01T12-00-00',
    notebook_id: '11111111-1111-1111-1111-111111111111',
    status: 'success',
    started_at: '2026-03-01T12:00:00Z',
    finished_at: '2026-03-01T12:00:05Z',
    duration_seconds: 5.2,
    stdout: 'Hello from Aziron Notebooks!\n',
  },
];

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const RESERVED_NOTEBOOK_SEGMENTS = new Set(['list', 'upload', 'runs', 'ai', 'execute', 'data']);

/**
 * Stub notebook API calls so component tests run without a live ds-service.
 * Non-notebook requests are passed through to the real backend unless the blanket
 * stub below is enabled via `stubLayoutApis: true`.
 *
 * Playwright uses the *last* registered matching route — register specific notebook
 * handlers after the blanket/layout stub, and the per-name DELETE/PUT handler before them.
 *
 * @param {Page} page
 * @param {{
 *   notebooks?: any[],
 *   contentByName?: Record<string, string>,
 *   runs?: any[],
 *   listStatus?: number,
 *   uploadStatus?: number,
 *   deleted?: string[],
 *   uploaded?: unknown[],
 *   listCalls?: number[],
 *   stubLayoutApis?: boolean,
 * }} [opts]
 */
export async function mockNotebookApis(page, opts = {}) {
  const {
    notebooks = SAMPLE_NOTEBOOKS,
    contentByName = {
      analysis: SAMPLE_PY_CONTENT,
      training: SAMPLE_IPYNB_CONTENT,
    },
    runs = [],
    listStatus = 200,
    uploadStatus = 200,
    deleted,
    uploaded,
    listCalls,
    stubLayoutApis = true,
  } = opts;

  if (stubLayoutApis) {
    // Layout / unrelated API noise → empty envelope. Registered first so the specific
    // notebook stubs below (registered later) win for matching URLs.
    await page.route('**/api/**', (route) => json(route, { data: {} }));
  }

  // DELETE/PUT /notebooks/{name} and /kernel — registered before the collection routes.
  await page.route('**/api/v1/notebooks/**', (route) => {
    const url = new URL(route.request().url());
    const segments = url.pathname.split('/').filter(Boolean);
    const nbIdx = segments.indexOf('notebooks');
    const segment = nbIdx >= 0 ? segments[nbIdx + 1] : '';
    const sub = nbIdx >= 0 ? segments[nbIdx + 2] : '';
    const method = route.request().method();

    if (!segment || RESERVED_NOTEBOOK_SEGMENTS.has(segment)) {
      return route.continue();
    }

    if (sub === 'content') {
      if (method === 'GET') {
        const content = contentByName[segment] ?? SAMPLE_PY_CONTENT;
        return json(route, { content });
      }
      if (method === 'PUT') {
        return json(route, { data: { ok: true } });
      }
    }

    if (sub === 'kernel') {
      return json(route, { data: { ok: true } });
    }

    if (method === 'DELETE') {
      deleted?.push(segment);
      return json(route, { data: { ok: true } });
    }

    return route.continue();
  });

  // Collection + run routes — registered last so they win over the blanket stub.
  await page.route('**/api/v1/notebooks/list', (route) => {
    listCalls?.push(Date.now());
    if (listStatus !== 200) {
      return json(route, { detail: 'list failed' }, listStatus);
    }
    return json(route, { notebooks });
  });

  await page.route('**/api/v1/notebooks/upload', (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    uploaded?.push(route.request().postData());
    if (uploadStatus !== 200) {
      return json(route, { detail: 'upload failed' }, uploadStatus);
    }
    return json(route, { data: { ok: true } });
  });

  await page.route('**/api/v1/search/discovery/models', (route) =>
    json(route, {
      data: {
        anthropic: [{ provider: 'anthropic', models: ['claude-sonnet-4-6'] }],
      },
    })
  );

  await page.route('**/api/v1/notebooks/runs**', (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (method === 'GET' && /\/runs\/[^/?]+$/.test(url) && !url.endsWith('/runs')) {
      const id = decodeURIComponent(url.split('/runs/')[1]?.split('?')[0] || '');
      const hit = runs.find((r) => r.id === id || r.run_name === id);
      return json(route, {
        run: hit || runs[0] || {},
        children: [],
      });
    }

    if (method === 'GET') {
      return json(route, { runs });
    }

    return route.continue();
  });
}
