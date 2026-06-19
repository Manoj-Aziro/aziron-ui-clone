// @ts-check
import { test, expect } from './fixtures/index.js';
import { gotoCoverageHarness } from './fixtures/coverage-harness.js';

const PROJECT_ID = 'gap-project-1111-4222-8333-444444444444';
const SESSION_ID = 'gap-session-1111-4222-8333-444444444444';
const FLOW_RUN_ID = 'gap-flow-1111-4222-8333-444444444444';
const STAGE_SESSION_ID = 'gap-stage-1111-4222-8333-444444444444';

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const sse = (route, body) =>
  route.fulfill({ status: 200, contentType: 'text/event-stream', body });

function notebookContentFor(url) {
  if (url.includes('gap_ipynb')) {
    return JSON.stringify({
      cells: [
        { cell_type: 'markdown', source: ['# Gap ipynb\n', 'Rendered markdown branch.'] },
        { cell_type: 'code', source: 'print("ipynb branch")' },
        { cell_type: 'raw', source: 'ignored raw branch' },
      ],
      metadata: { kernelspec: { name: 'python3', display_name: 'Python 3' } },
      nbformat: 4,
      nbformat_minor: 5,
    });
  }
  return 'print("gap first cell")\nprint("gap second line")';
}

function bodyFor(request) {
  const url = request.url();
  const method = request.method();

  if (url.includes('/api/v1/search/discovery/models')) {
    return { data: { openai: [{ provider: 'openai', models: ['gpt-4.1-mini'] }] } };
  }
  if (url.includes('/api/v1/search/discovery/tools')) {
    return { data: { research: [{ name: 'coverage_lookup', description: 'Coverage lookup' }] } };
  }
  if (url.includes('/api/v1/databases/vector')) {
    if (url.includes('/collections')) {
      return { data: { collections: [{ id: 'coverage_docs' }, 'coverage_logs'] } };
    }
    return { data: [{ id: 'db-gap', name: 'Gap DB', collections: ['embedded_docs'] }] };
  }
  if (url.includes('/api/v1/vaults')) {
    return { data: { env_variables: [{ key: 'COVERAGE_TOKEN', description: 'Synthetic token' }] } };
  }
  if (url.includes('/api/v1/search')) {
    return { content: 'Dashboard gap coverage answer.', model: 'gpt-4.1-mini' };
  }

  if (url.includes('/api/v1/notebooks/list')) {
    return {
      notebooks: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          name: 'gap_py',
          created_at: '2026-06-01T00:00:00.000Z',
          updated_at: '2026-06-02T00:00:00.000Z',
        },
        {
          id: '22222222-2222-4222-8222-222222222222',
          name: 'gap_ipynb',
          created_at: '2026-06-03T00:00:00.000Z',
          updated_at: '2026-06-04T00:00:00.000Z',
        },
      ],
    };
  }
  if (url.includes('/api/v1/notebooks/') && url.includes('/content')) {
    if (method === 'GET') return { content: notebookContentFor(url) };
    return { ok: true };
  }
  if (url.includes('/api/v1/notebooks/runs/') && url.includes('/finalize')) {
    return { id: 'parent-run-gap', status: 'success' };
  }
  if (url.includes('/api/v1/notebooks/runs/') && method === 'GET') {
    return {
      run: {
        id: 'run-gap-1',
        run_name: 'gap_py_success',
        kind: 'run-all',
        status: 'success',
        started_at: '2026-06-10T10:00:00.000Z',
        finished_at: '2026-06-10T10:00:01.000Z',
        duration_seconds: 0.65,
        stdout: 'review stdout',
        metrics: { rows: 3 },
        panels: [{ type: 'text', title: 'Review panel', body: 'Notebook review panel branch.' }],
      },
      children: [
        {
          id: 'child-gap-1',
          cell_id: 'missing-cell-id',
          status: 'success',
          stdout: 'child stdout',
          duration_seconds: 0.12,
        },
      ],
    };
  }
  if (url.includes('/api/v1/notebooks/runs')) {
    if (method === 'POST') {
      return { id: 'parent-run-gap', run_name: 'gap_py_run_all', notebook_id: null };
    }
    return {
      runs: [
        {
          id: 'run-gap-1',
          run_name: 'gap_py_success',
          notebook_id: null,
          kind: 'run-all',
          status: 'success',
          started_at: '2026-06-10T10:00:00.000Z',
          duration_seconds: 0.65,
        },
      ],
    };
  }
  if (url.includes('/api/v1/notebooks/') && url.includes('/kernel')) {
    return { ok: true };
  }

  if (url.includes(`/api/v1/pulse/canvas/projects/${PROJECT_ID}/flow-run`)) {
    return { data: { flow_run_id: FLOW_RUN_ID, status: 'running', title: 'Gap flow' } };
  }
  if (url.includes(`/api/v1/pulse/flow-runs/${FLOW_RUN_ID}`)) {
    return {
      run: {
        id: FLOW_RUN_ID,
        status: 'running',
        title: 'Gap flow run',
        current_node_id: 'build',
        graph_nodes: [{ id: 'build', label: 'Build UI' }],
      },
      stages: [
        {
          id: 'stage-1',
          node_id: 'build',
          session_id: STAGE_SESSION_ID,
          status: 'running',
          started_at: '2026-06-12T10:00:00.000Z',
        },
        {
          id: 'stage-0',
          node_id: 'plan',
          session_id: 'gap-old-stage',
          status: 'completed',
          started_at: '2026-06-12T09:00:00.000Z',
        },
      ],
      memory: 'Flow memory coverage note.',
      events_by_stage: {},
    };
  }
  if (url.includes(`/api/v1/pulse/canvas/projects/${PROJECT_ID}/sessions`)) {
    return { data: { kind: 'flow', flow_run_id: FLOW_RUN_ID, status: 'queued' } };
  }
  if (url.includes(`/api/v1/pulse/canvas/projects/${PROJECT_ID}/versions`)) {
    return {
      data: {
        bound: true,
        versions: [{ name: 'Checkpoint 1', tag: 'checkpoint-1', created_at: '2026-06-12T10:00:00.000Z' }],
      },
    };
  }
  if (url.includes(`/api/v1/pulse/canvas/projects/${PROJECT_ID}/next-suggestions`)) {
    return { data: ['Add keyboard controls', 'Show notebook metrics'] };
  }
  if (url.includes(`/api/v1/pulse/canvas/projects/${PROJECT_ID}/sources`)) {
    return { data: [] };
  }
  if (url.includes('/api/v1/pulse/canvas/connectors')) {
    return { data: [] };
  }
  if (url.includes(`/api/v1/pulse/canvas/projects/${PROJECT_ID}/publish`)) {
    return { data: { published_url: '/canvas/p/gap-project' } };
  }
  if (url.includes(`/api/v1/pulse/canvas/projects/${PROJECT_ID}/unpublish`)) {
    return { data: { ok: true } };
  }
  if (url.includes(`/api/v1/pulse/canvas/projects/${PROJECT_ID}`)) {
    return {
      data: {
        id: PROJECT_ID,
        name: 'Gap Coverage Canvas',
        prompt: 'Build a gap coverage dashboard',
        status: 'ready',
        git_branch: 'canvas/gap/branch',
      },
    };
  }
  if (url.includes('/api/v1/pulse/sessions/') && url.includes('/app/status')) {
    return { data: { ready: true, state: 'ready', pod_name: 'gap-pod', port: 5173 } };
  }
  if (url.includes('/api/v1/pulse/sessions/') && url.includes('/changes')) {
    return { files: [{ path: 'src/App.jsx', status: 'modified' }] };
  }
  if (url.includes('/api/v1/pulse/sessions/') && url.includes('/steer')) {
    return { ok: true };
  }
  if (url.includes('/api/v1/pulse/sessions/')) {
    return {
      id: SESSION_ID,
      status: 'completed',
      session_type: 'canvas',
      branch_name: 'canvas/gap/branch',
      title: 'Completed gap session',
    };
  }

  return { data: {} };
}

async function installRoutes(page) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/api/v1/notebooks/') && url.includes('/kernel/execute/stream')) {
      return sse(
        route,
        [
          'event: run_started',
          'data: {"run_id":"cell-run-gap"}',
          '',
          'event: log',
          'data: gap kernel log',
          '',
          'event: done',
          'data: {"status":"success"}',
          '',
        ].join('\n')
      );
    }
    if (url.includes('/api/v1/pulse/sessions/') && url.includes('/events/stream')) {
      return sse(route, ': connected\n\n');
    }
    return json(route, bodyFor(route.request()));
  });
}

test.describe('E2E dashboard canvas notebook gap coverage', () => {
  test('drives targeted gap files through deterministic browser imports', async ({ page }) => {
    test.setTimeout(180000);
    await installRoutes(page);
    await gotoCoverageHarness(page);

    const summary = await page.evaluate(async () => {
      const { exerciseDashboardCanvasNotebookGapCoverage } = await import(
        '/e2e/fixtures/dashboard-canvas-notebook-gap-coverage-exerciser.jsx'
      );
      return exerciseDashboardCanvasNotebookGapCoverage();
    });

    expect(summary.errors, JSON.stringify(summary, null, 2)).toHaveLength(0);
    expect(summary.panels.rendered, JSON.stringify(summary, null, 2)).toBeGreaterThan(18);
    expect(summary.renderer.widgets, JSON.stringify(summary, null, 2)).toBeGreaterThan(12);
    expect(summary.renderer.interactions, JSON.stringify(summary, null, 2)).toBeGreaterThan(3);
    expect(summary.hooks.transitions, JSON.stringify(summary, null, 2)).toBeGreaterThan(8);
    expect(summary.dashboard.rendered, JSON.stringify(summary, null, 2)).toBeGreaterThan(1);
    expect(summary.notebook.rendered, JSON.stringify(summary, null, 2)).toBeGreaterThan(0);
    expect(summary.canvasStudio.rendered, JSON.stringify(summary, null, 2)).toBeGreaterThan(0);
  });
});
