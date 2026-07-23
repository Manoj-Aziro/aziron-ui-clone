import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ChatSlice, { mergeFlowTranscriptTurns } from '../ChatSlice';

const mocks = vi.hoisted(() => ({
  getFlowRun: vi.fn(),
  sendSteer: vi.fn(),
  stageEvents: [],
}));

vi.mock('@/components/pulse/PulseTimeline', () => ({
  default: () => <div data-testid="pulse-timeline" />,
}));

vi.mock('@/components/pulse/PulseFlowTimeline', () => ({
  default: () => <div data-testid="pulse-flow-timeline" />,
  buildCanvasPipeline: (nodes = []) =>
    nodes.map((node) => ({
      key: node.id || node.node_id,
      node_id: node.id || node.node_id,
      label: node.label || node.id || node.node_id,
    })),
  CANVAS_LOOP_EDGE_LABEL: 'loopback',
}));

vi.mock('@/components/pulse/PulsePipelineStepper', () => ({
  default: () => <div data-testid="pulse-pipeline-stepper" />,
}));

vi.mock('@/components/pulse/StageEventsLoader', async () => {
  const React = await vi.importActual('react');
  return {
    default: ({ sessionId, onEvents }) => {
      React.useEffect(() => {
        onEvents?.(sessionId, mocks.stageEvents);
      }, [sessionId, onEvents]);
      return null;
    },
  };
});

vi.mock('@/lib/pulse/flowMemory', () => ({
  parseFlowMemory: () => ({}),
}));

vi.mock('@/lib/pulse/flowStats', () => ({
  computeStageStats: () => ({}),
  flowTokenTotals: () => ({}),
  flowContextPeak: () => ({}),
}));

vi.mock('@/services/canvasApiService', () => ({
  canvasApi: {
    getFlowRun: mocks.getFlowRun,
  },
}));

vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    sendSteer: mocks.sendSteer,
    session: vi.fn(),
    sessionEvents: vi.fn(),
  },
  pulseEventsUrl: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
  },
}));

describe('ChatSlice flow steering', () => {
  beforeEach(() => {
    if (!HTMLElement.prototype.scrollTo) {
      Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
        configurable: true,
        value: vi.fn(),
      });
    }
    window.localStorage.clear();
    mocks.stageEvents = [];
    mocks.getFlowRun.mockResolvedValue({
      run: {
        id: 'flow-1',
        status: 'running',
        current_node_id: 'canvas_datasource',
        graph_nodes: [
          { id: 'canvas_intent', label: 'Intent' },
          { id: 'canvas_datasource', label: 'Datasource' },
        ],
      },
      stages: [
        {
          id: 'stage-1',
          node_id: 'canvas_datasource',
          status: 'running',
          session_id: 'stage-session-1',
        },
      ],
      memory: '## Request\nBuild the AWS security posture dashboard',
    });
    mocks.sendSteer.mockResolvedValue({ ok: true });
  });

  it('queues notes during a running flow and steers only on explicit action', async () => {
    const onSend = vi.fn();
    render(<ChatSlice flowRunId="flow-1" onSend={onSend} />);

    const composer = screen.getByPlaceholderText('Queue a note for this flow…');
    fireEvent.change(composer, {
      target: { value: 'wait for AWS Config permissions before designing' },
    });
    fireEvent.keyDown(composer, { key: 'Enter', code: 'Enter' });

    expect(onSend).not.toHaveBeenCalled();
    expect(mocks.sendSteer).not.toHaveBeenCalled();
    expect(screen.getByText('Queued')).toBeInTheDocument();
    expect(
      screen.getByText('wait for AWS Config permissions before designing')
    ).toBeInTheDocument();

    const steerButton = await screen.findByRole('button', { name: /steer/i });
    await waitFor(() => expect(steerButton).not.toBeDisabled());
    fireEvent.click(steerButton);

    await waitFor(() =>
      expect(mocks.sendSteer).toHaveBeenCalledWith(
        'stage-session-1',
        'wait for AWS Config permissions before designing'
      )
    );
    expect(screen.getByText('Steered')).toBeInTheDocument();
  });

  it('surfaces FusionX clarification questions and answers the active stage', async () => {
    mocks.stageEvents = [
      {
        id: 'question-1',
        event_type: 'agent.taskAsk',
        title: 'ask_followup_question',
        message:
          '<ask_followup_question><question>Which AWS account scope should I inspect first?</question><follow_up>All connected accounts</follow_up><follow_up>Production only</follow_up></ask_followup_question>',
        occurred_at: new Date().toISOString(),
      },
    ];

    render(<ChatSlice flowRunId="flow-1" />);

    expect(await screen.findByText('FusionX needs direction')).toBeInTheDocument();
    expect(screen.getByText('Which AWS account scope should I inspect first?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /All connected accounts/ })).toBeInTheDocument();
    expect(screen.getByText('Recommended')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Answer FusionX question...')).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('Type your own answer here')).toBeInTheDocument();

    const option = await screen.findByRole('button', { name: 'Production only' });
    await waitFor(() => expect(option).not.toBeDisabled());
    fireEvent.click(option);

    await waitFor(() =>
      expect(mocks.sendSteer).toHaveBeenCalledWith(
        'stage-session-1',
        'FusionX clarification answer:\nProduction only'
      )
    );
  });

  it('still surfaces the question when a tool read emits taskAskResponded after it (regression)', async () => {
    // Repro of the live bug: the Intent stage asked a question, then read PLAN.md. FusionX emits
    // agent.taskAskResponded after EVERY auto-approved tool read, which used to be treated as
    // "question answered" and masked the real question so no answer box appeared.
    mocks.stageEvents = [
      {
        id: 'q-todo',
        event_type: 'agent.message',
        title: 'message',
        message:
          '{"question":"What kind of todo app would you like to build? This helps me set the right scope and data model.","suggest":[]}',
        occurred_at: new Date(Date.now() - 3000).toISOString(),
      },
      {
        id: 'ask-responded',
        event_type: 'agent.taskAskResponded',
        message: '',
        occurred_at: new Date(Date.now() - 2000).toISOString(),
      },
      {
        id: 'read-plan',
        event_type: 'agent.message',
        message: '{"tool":"readFile","path":"fusionx/PLAN.md"}',
        occurred_at: new Date(Date.now() - 1000).toISOString(),
      },
    ];

    render(<ChatSlice flowRunId="flow-1" />);

    expect(await screen.findByText('FusionX needs direction')).toBeInTheDocument();
    expect(screen.getByText(/What kind of todo app would you like to build\?/)).toBeInTheDocument();
  });

  it('surfaces a clarification from agent.clarificationRequested metadata', async () => {
    mocks.stageEvents = [
      {
        id: 'clar-1',
        event_type: 'agent.clarificationRequested',
        message: 'What kind of todo app would you like to build?',
        metadata: {
          clarification: {
            question: 'What kind of todo app would you like to build?',
            options: ['Personal single-user', 'Team shared'],
            recommended: 'Personal single-user',
          },
        },
        occurred_at: new Date().toISOString(),
      },
    ];

    render(<ChatSlice flowRunId="flow-1" />);

    expect(
      await screen.findByText('What kind of todo app would you like to build?')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Personal single-user/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Team shared' })).toBeInTheDocument();
  });

  it('uses structured FusionX suggest.answer options as recommended choices', async () => {
    mocks.stageEvents = [
      {
        id: 'question-json-answer',
        event_type: 'agent.taskAsk',
        title: 'ask_followup_question',
        message:
          '{"question":"Which AWS scope should I verify first?","suggest":[{"answer":"All connected accounts"},{"answer":"Production account only"}]}',
        occurred_at: new Date().toISOString(),
      },
    ];

    render(<ChatSlice flowRunId="flow-1" />);

    expect(await screen.findByText('Which AWS scope should I verify first?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /All connected accounts/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Production account only' })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Answer FusionX question...')).not.toBeInTheDocument();
  });

  it('ignores placeholder and operational follow-up questions from task directives', async () => {
    mocks.stageEvents = [
      {
        id: 'directive-1',
        event_type: 'agent.message',
        title: 'Task directive',
        message:
          'Clarification contract: use <ask_followup_question><question>...</question><follow_up>...</follow_up></ask_followup_question>',
        occurred_at: new Date().toISOString(),
      },
      {
        id: 'operational-1',
        event_type: 'agent.message',
        title: 'message',
        message:
          '{"question":"What app should I build in this Canvas workspace? The required brief file `.pulse/flow-memory.md` is missing here.","suggest":[]}',
        occurred_at: new Date().toISOString(),
      },
    ];

    render(<ChatSlice flowRunId="flow-1" />);

    await screen.findByTestId('pulse-flow-timeline');
    expect(screen.queryByText('FusionX needs direction')).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('Queue a note for this flow…')).toBeInTheDocument();
  });

  it('shows Stop build while the flow runs and hides it once the run is terminal', async () => {
    const onStopBuild = vi.fn();
    render(<ChatSlice flowRunId="flow-1" onStopBuild={onStopBuild} />);

    // Running flow → the composer offers the run-scoped stop (preview-preserving cancel).
    const stopButton = await screen.findByRole('button', {
      name: /stop build — cancel this run; the preview keeps running/i,
    });
    fireEvent.click(stopButton);
    expect(onStopBuild).toHaveBeenCalledTimes(1);
    // Stop build never rides the steer channel — it cancels the RUN via the handler upstream.
    expect(mocks.sendSteer).not.toHaveBeenCalled();

    // Terminal run (the poll reports cancelled) → the control disappears with the build.
    mocks.getFlowRun.mockResolvedValue({
      run: { id: 'flow-1', status: 'cancelled', graph_nodes: [] },
      stages: [],
      memory: '',
    });
    // The status lands on the FlowTurnCard's 4s run poll — allow one full cycle.
    await waitFor(
      () =>
        expect(
          screen.queryByRole('button', {
            name: /stop build — cancel this run; the preview keeps running/i,
          })
        ).not.toBeInTheDocument(),
      { timeout: 6000 }
    );
  }, 10000);

  it('auto-sends the recommended clarification answer after timeout', async () => {
    vi.useFakeTimers();
    try {
      mocks.stageEvents = [
        {
          id: 'question-timeout',
          event_type: 'agent.taskAsk',
          title: 'ask_followup_question',
          message:
            '<ask_followup_question><question>Which AWS account scope should I inspect first?</question><follow_up>All connected accounts</follow_up><follow_up>Production only</follow_up></ask_followup_question>',
          occurred_at: new Date().toISOString(),
        },
      ];

      render(<ChatSlice flowRunId="flow-1" />);

      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(screen.getByRole('button', { name: /All connected accounts/ })).toBeInTheDocument();
      await act(async () => {
        vi.advanceTimersByTime(120_000);
        await Promise.resolve();
      });

      expect(mocks.sendSteer).toHaveBeenCalledWith(
        'stage-session-1',
        'FusionX clarification answer:\nAll connected accounts'
      );
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('mergeFlowTranscriptTurns', () => {
  it('inserts a missing current flow turn after the max at value and keeps rerenders stable', () => {
    const persistedFlowTurns = [
      { id: 'flow-run-1', text: '', flowRunId: 'run-1', at: 100 },
      { id: 'flow-run-2', text: '', flowRunId: 'run-2', at: 250 },
    ];
    const flowTurns = [];
    const flowPromptByRun = { 'run-3': 'Prompt from memory' };
    const latestPrompt = 'Newest user prompt';

    const firstRender = mergeFlowTranscriptTurns({
      persistedFlowTurns,
      flowTurns,
      flowRunId: 'run-3',
      latestPrompt,
      flowPromptByRun,
    });
    const secondRender = mergeFlowTranscriptTurns({
      persistedFlowTurns,
      flowTurns,
      flowRunId: 'run-3',
      latestPrompt,
      flowPromptByRun,
    });

    expect(firstRender.map((turn) => ({ id: turn.id, at: turn.at }))).toEqual([
      { id: 'flow-run-1', at: 100 },
      { id: 'flow-run-2', at: 250 },
      { id: 'flow-run-3', at: 251 },
    ]);
    expect(firstRender[2]).toMatchObject({
      id: 'flow-run-3',
      flowRunId: 'run-3',
      text: latestPrompt,
      at: 251,
    });
    expect(secondRender).toEqual(firstRender);
  });
});
