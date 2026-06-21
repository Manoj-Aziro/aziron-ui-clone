// @ts-check
/* global window */
import { test, expect } from './fixtures/index.js';

const json = (value) => JSON.stringify(value, null, 2);

const now = '2026-06-18T09:00:00.000Z';

const pulseEvents = [
  {
    id: 'event-index-ready',
    event_type: 'code_index.ready',
    title: 'Code index ready',
    message: 'Graph, lexical, and semantic signals are available.',
    status: 'success',
    occurred_at: now,
    metadata: {
      index_mode: 'fresh',
      timings: {
        git_s: 1.2,
        scan_s: 4.4,
        save_s: 0.8,
        lexical_s: 1.1,
        total_s: 7.5,
      },
    },
  },
  {
    id: 'event-plan',
    event_type: 'agent.thought',
    title: 'Plan accepted',
    message: 'Read the failing route, inspect dependencies, and patch the UI.',
    status: 'success',
    occurred_at: '2026-06-18T09:01:00.000Z',
  },
  {
    id: 'event-files',
    event_type: 'tool.files_read',
    title: 'Files read',
    message: 'src/pages/Pulse/PulseFlowRunDetail.jsx',
    status: 'success',
    occurred_at: '2026-06-18T09:02:00.000Z',
    metadata: {
      files: [{ path: 'src/pages/Pulse/PulseFlowRunDetail.jsx' }],
    },
  },
  {
    id: 'event-edit',
    event_type: 'tool.edit',
    title: 'Patch applied',
    message: 'Updated the flow rail and verified status handling.',
    status: 'success',
    occurred_at: '2026-06-18T09:03:00.000Z',
  },
];

const responseBodyFor = (url, method = 'GET') => {
  const lower = url.toLowerCase();

  if (lower.includes('/events/stream') || lower.includes('/stream')) {
    return {
      stream: true,
      body: `event: timeline\ndata: ${JSON.stringify({ events: pulseEvents })}\n\ndata: [DONE]\n\n`,
    };
  }

  if (lower.includes('/prompt') || lower.includes('/search')) {
    return { content: 'Investigate the issue, cite the evidence, and propose a fix.' };
  }

  if (lower.includes('/pulse/flows/flow-coverage/runs')) {
    return {
      runs: [
        {
          id: 'run-coverage',
          flow_id: 'flow-coverage',
          title: 'Coverage flow run',
          status: 'running',
          current_node_id: 'coder',
          created_at: now,
        },
      ],
    };
  }

  if (lower.includes('/pulse/flow-runs/run-coverage/cancel')) {
    return { ok: true, status: 'cancelled' };
  }

  if (lower.includes('/pulse/flow-runs/run-coverage')) {
    return {
      run: {
        id: 'run-coverage',
        flow_id: 'flow-coverage',
        title: 'Coverage fix flow',
        status: 'running',
        current_node_id: 'coder',
        branch_name: 'codex/e2e-product-coverage',
        trigger_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/issues/42',
        pr_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/43',
        cycle_count: 1,
        created_at: now,
        summary:
          'The root cause was reproduced and the builder is applying the fix. QA requested one loopback before review.',
      },
      memory:
        '## RCA\nVerdict: PASS. The failing state comes from stale flow data.\n\n## QA\nVerdict: FAIL. Retry after the builder handles empty events.\n\n## Reviewer\nVerdict: REQUEST_CHANGES. Confirm the timeline state before PR.',
      stages: [
        {
          id: 'stage-rca-1',
          node_id: 'rca',
          mode: 'rca',
          session_id: 'session-rca',
          status: 'completed',
          attempt: 1,
          started_at: '2026-06-18T09:00:00.000Z',
          finished_at: '2026-06-18T09:02:00.000Z',
        },
        {
          id: 'stage-architect-1',
          node_id: 'architect',
          mode: 'architect',
          session_id: 'session-architect',
          status: 'completed',
          attempt: 1,
          started_at: '2026-06-18T09:02:00.000Z',
          finished_at: '2026-06-18T09:04:00.000Z',
        },
        {
          id: 'stage-coder-1',
          node_id: 'coder',
          mode: 'coder',
          session_id: 'session-coder-1',
          status: 'completed',
          attempt: 1,
          started_at: '2026-06-18T09:04:00.000Z',
          finished_at: '2026-06-18T09:08:00.000Z',
        },
        {
          id: 'stage-qa-1',
          node_id: 'qa',
          mode: 'qa',
          session_id: 'session-qa',
          status: 'failed',
          attempt: 1,
          started_at: '2026-06-18T09:08:00.000Z',
          finished_at: '2026-06-18T09:09:00.000Z',
        },
        {
          id: 'stage-coder-2',
          node_id: 'coder',
          mode: 'coder',
          session_id: 'session-coder-2',
          status: 'running',
          attempt: 2,
          started_at: '2026-06-18T09:10:00.000Z',
        },
      ],
    };
  }

  if (lower.includes('/pulse/flows/flow-coverage')) {
    return {
      id: 'flow-coverage',
      name: 'Coverage Auto-Fix',
      repo_full_name: 'MsysTechnologiesllc/aziron-ui',
      created_at: now,
      graph: {
        nodes: [
          { id: 'rca', mode: 'rca' },
          { id: 'architect', mode: 'architect' },
          { id: 'coder', mode: 'coder' },
          { id: 'qa', mode: 'qa' },
          { id: 'reviewer', mode: 'reviewer' },
        ],
      },
    };
  }

  if (lower.includes('/pulse/flows')) {
    if (method === 'POST') {
      return { id: 'flow-coverage', name: 'Coverage Auto-Fix' };
    }
    return {
      flows: [
        {
          id: 'flow-coverage',
          name: 'Coverage Auto-Fix',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          created_at: now,
          graph: {
            nodes: [
              { id: 'rca', mode: 'rca' },
              { id: 'architect', mode: 'architect' },
              { id: 'coder', mode: 'coder' },
              { id: 'qa', mode: 'qa' },
              { id: 'reviewer', mode: 'reviewer' },
            ],
          },
        },
      ],
    };
  }

  if (lower.includes('/pulse/git-connections')) {
    return {
      connections: [
        {
          id: 'conn-1',
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          provider: 'github',
        },
      ],
    };
  }

  if (lower.includes('/pulse/sessions/') && lower.includes('/events')) {
    return { events: pulseEvents };
  }

  if (lower.includes('/pulse/sessions/') && lower.includes('/changes')) {
    return {
      files: [
        {
          path: 'src/pages/Pulse/PulseFlowRunDetail.jsx',
          status: 'modified',
          additions: 24,
          deletions: 7,
          patch: '@@ coverage patch @@',
        },
        {
          path: 'src/components/pulse/PulseFlowTimeline.jsx',
          status: 'modified',
          additions: 12,
          deletions: 2,
        },
      ],
    };
  }

  if (lower.includes('/pulse/sessions/') && lower.includes('/fix')) {
    return { metadata: { workspace: { llm_model: 'gpt-5-codex' } } };
  }

  if (lower.includes('/pulse/sessions')) {
    return {
      data: [{ id: 'session-rca', title: 'Coverage session', status: 'running' }],
      sessions: [{ id: 'session-rca', title: 'Coverage session', status: 'running' }],
      events: pulseEvents,
    };
  }

  if (lower.includes('/pulse')) {
    return {
      data: [{ id: 'pulse-row', title: 'Coverage Pulse row', status: 'open' }],
      tickets: [{ id: 'ticket-1', title: 'Coverage ticket', workflow_status: 'todo' }],
      autonomy: { enabled: true },
    };
  }

  if (lower.includes('/interview') && lower.includes('/live-monitor')) {
    return {
      now,
      session: {
        id: 'session-live',
        status: 'running',
        candidate_name: 'Coverage Candidate',
        requisition_title: 'Senior Frontend Engineer',
        interview_type: 'technical',
      },
      manifest: {
        candidate: { name: 'Coverage Candidate' },
        requisition: { title: 'Senior Frontend Engineer' },
        questions: [
          { section: 'React', text: 'Explain Suspense in a product UI.' },
          { section: 'Testing', text: 'How would you validate browser coverage?' },
          { section: 'Debugging', text: 'Describe a recent RCA.' },
        ],
      },
      progress: {
        live: true,
        question_index: 1,
        attention: { attention_pct: 86, glances: 1, pauses: 0 },
      },
      transcript: [
        {
          speaker_role: 'interviewer',
          speaker_name: 'AI Interviewer',
          text: 'Welcome to the coverage interview.',
          created_at: now,
        },
        {
          speaker_role: 'candidate',
          speaker_name: 'Coverage Candidate',
          text: 'I would start with deterministic browser scenarios.',
          created_at: '2026-06-18T09:01:00.000Z',
        },
      ],
      integrity: [
        {
          kind: 'presence',
          flags: ['looking_away'],
          analysis: { type: 'looking_away', detail: 'Short glance away from screen.' },
          created_at: now,
        },
      ],
    };
  }

  if (lower.includes('/interview') && lower.includes('/audit')) {
    return {
      data: [
        {
          id: 'audit-1',
          created_at: now,
          actor_user_id: 'user-coverage',
          action: 'candidate_room.joined',
          resource_type: 'session',
          resource_id: 'session-live',
          metadata: { source: 'e2e', risk: 'low' },
        },
        {
          id: 'audit-2',
          created_at: '2026-06-18T09:02:00.000Z',
          action: 'scorecard.generated',
          resource_type: 'scorecard',
          resource_id: 'scorecard-1',
          metadata: { score: 82 },
        },
      ],
      total: 2,
    };
  }

  if (lower.includes('/room') || lower.includes('/candidate-room')) {
    return {
      consent_status: 'pending',
      resumed: true,
      candidate_name: 'Coverage Candidate',
      requisition_title: 'Senior Frontend Engineer',
      question_count: 3,
      transcript: [
        {
          speaker_role: 'interviewer',
          text: 'Let us resume.',
          created_at: now,
        },
      ],
      enabled: true,
      url: 'wss://livekit.coverage.invalid',
      token: 'candidate-livekit-token',
      flags: ['looking_away'],
      analysis: {
        status: 'ok',
        attention_pct: 72,
        summary: 'Candidate looked away briefly.',
      },
      ok: true,
    };
  }

  if (lower.includes('/knowledge') || lower.includes('/vectordb')) {
    return {
      data: [
        {
          id: 'hub-1',
          name: 'Coverage Knowledge Hub',
          provider: 'local',
          collections: ['engineering', 'support'],
          is_owned: true,
          created_at: now,
          status: 'ready',
        },
      ],
      items: [],
      results: [],
      total: 1,
      totalPages: 1,
    };
  }

  if (lower.includes('/notebooks')) {
    return {
      notebooks: [{ id: 'notebook-1', name: 'coverage.ipynb', status: 'ready' }],
      runs: [{ id: 'run-1', status: 'success' }],
      content: 'print("coverage")',
      data: [{ id: 'notebook-1', name: 'coverage.ipynb' }],
      files: [{ id: 'file-1', name: 'coverage.csv' }],
    };
  }

  return {
    ok: true,
    id: 'coverage-id',
    data: [{ id: 'coverage-id', name: 'Coverage Row', title: 'Coverage Title', status: 'active' }],
    items: [{ id: 'coverage-id', name: 'Coverage Row' }],
    results: [{ id: 'coverage-id', name: 'Coverage Row' }],
    total: 1,
    totalPages: 1,
  };
};

async function installRoutes(page) {
  await page.route('**/api/**', (route) => {
    const request = route.request();
    const body = responseBodyFor(request.url(), request.method());

    if (body.stream) {
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: body.body,
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
  });
}

const groups = ['pulse-flow', 'interview-live', 'knowledge-document', 'notebook-canvas-chat'];

async function seedAuth(page) {
  await page.addInitScript((expiresAt) => {
    window.localStorage.setItem(
      'aziron-auth',
      JSON.stringify({
        token: 'e2e-product-area-token',
        refreshToken: 'e2e-product-area-refresh',
        expiresAt,
        user: {
          id: 'coverage-user',
          email: 'coverage@example.com',
          name: 'Coverage User',
          role: 'admin',
          super_user: true,
          groups: ['admin', 'az_pulse_admin', 'az_ta_admin', 'az_ta_recruiter'],
        },
      })
    );
    window.localStorage.setItem('aziron:left-sidebar-open', 'false');
  }, new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString());
}

test.describe('E2E product-area browser coverage exerciser', () => {
  for (const group of groups) {
    test(`renders and interacts with ${group} product-area modules`, async ({ page }) => {
      test.setTimeout(240000);
      await installRoutes(page);
      await seedAuth(page);
      await page.goto('/?e2e-product-area-coverage=1', { waitUntil: 'domcontentloaded' });

      const summary = await page.evaluate(async (groupName) => {
        const { exerciseProductAreaCoverage } = await import(
          '/e2e/fixtures/product-area-coverage-exerciser.jsx'
        );
        return exerciseProductAreaCoverage(groupName);
      }, group);

      expect(summary.expectedModules, json(summary)).toBeGreaterThan(4);
      expect(summary.loadedModules, json(summary)).toBeGreaterThan(3);
      expect(summary.scenarios + summary.candidates, json(summary)).toBeGreaterThan(0);
      expect(summary.rendered, json(summary)).toBeGreaterThan(0);
    });
  }
});
