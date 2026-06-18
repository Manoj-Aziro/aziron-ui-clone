// fake-session.js — canned timeline for the P1 walking skeleton.
// Produces SessionEvents in the EXACT shapes src/lib/pulseTimeline.js parses, so the studio
// renders a believable local "build turn" with no FusionX wired in yet.
const crypto = require('crypto');

function ev(sessionId, event_type, extra) {
  return {
    id: crypto.randomUUID(),
    session_id: sessionId,
    event_type,
    occurred_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    ...extra,
  };
}

// Returns the ordered events for one fake turn. The bridge reveals them one-by-one over time so
// the live timeline animates (running → idle) and onTurnCompleted fires on attempt_completion.
function buildTimeline(sessionId, task) {
  const t = (task || 'Build the app').slice(0, 80);
  return [
    ev(sessionId, 'session.created', { title: 'Session created', status: 'success' }),
    ev(sessionId, 'runner.claimed', { title: 'Runner claimed the job', message: 'local-bridge', status: 'info' }),
    ev(sessionId, 'agent.taskStarted', { title: 'Agent started working', status: 'info' }),
    ev(sessionId, 'agent.reasoning', {
      message: `Planning a build for: "${t}". This is the local-workspace bridge (P1 skeleton) — FusionX is not wired in yet, so these steps are canned to prove the event contract.`,
    }),
    ev(sessionId, 'agent.toolCall', {
      message: JSON.stringify({ tool: 'read_file' }),
      metadata: { files: ['fusionx/PLAN.md', 'canvas.routes.json'], files_total: 2, files_tag: 'file' },
    }),
    ev(sessionId, 'agent.toolCall', {
      message: JSON.stringify({
        tool: 'update_todo_list',
        todos: [
          { content: 'Scaffold the dashboard layout', status: 'completed' },
          { content: 'Wire the data source', status: 'in_progress' },
          { content: 'Build the charts + table', status: 'pending' },
        ],
      }),
    }),
    ev(sessionId, 'agent.toolCall', {
      message: JSON.stringify({ tool: 'write_to_file', path: 'src/App.jsx', diff: '+ <Dashboard source="local" />' }),
      metadata: { files: ['src/App.jsx'], files_total: 1, files_tag: 'file' },
    }),
    ev(sessionId, 'attempt_completion', {
      title: 'Proposed completion',
      status: 'success',
      message: 'Served a starter app from the local bridge. (P1 walking skeleton — the studio is rendering a LOCAL session over the same contract as a pod session.)',
    }),
  ];
}

module.exports = { buildTimeline };
