/**
 * useFlowExecutionStrip
 *
 * Derives the "execution strip" data shown above the canvas while a flow runs:
 *   - Which node is currently executing (runningNodeId / runningNodeName)
 *   - Per-node elapsed time (nodeDurationLabel)
 *   - Total execution elapsed time (totalDurationLabel)
 *
 * Uses a 1-second interval to refresh labels while execution is active.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { normalizeFlowStatusFromExecution } from '../normalizers';

function formatElapsed(ms) {
  if (!Number.isFinite(ms)) return null;
  const totalSec = Math.floor(Math.max(0, ms) / 1000);
  const m = Math.floor(totalSec / 60);
  return m > 0 ? `${m}m ${totalSec % 60}s` : `${totalSec}s`;
}

export function useFlowExecutionStrip({ flowExecution, nodes, awaitingApproval = null }) {
  const events = flowExecution?.events;
  // Normalize the raw server status so comparisons are always against canonical values
  const rawFlowStatus = flowExecution?.flowStatus;
  const flowStatus = normalizeFlowStatusFromExecution(rawFlowStatus);
  const currentNode = flowExecution?.currentNode;
  const nodeStatuses = flowExecution?.nodeStatuses;

  // ── Direct event-level completion detection — most reliable source of truth ──────────
  // Reads straight from the events array so we never depend on reducer normalization chains.
  const isFlowDone = useMemo(() => {
    if (flowStatus === 'completed' || flowStatus === 'failed' || flowStatus === 'cancelled') {
      return true;
    }
    if (!Array.isArray(events)) return false;
    return events.some(
      (e) =>
        e?.eventType === 'flow_completed' ||
        e?.flowStatus === 'completed' ||
        normalizeFlowStatusFromExecution(e?.flowStatus) === 'completed'
    );
  }, [events, flowStatus]);

  // Pause the ticker while waiting for human approval (better UX — clock shouldn't tick
  // against the user when they need to review and decide).
  // Extract stable primitives so the effect below doesn't re-run just because the
  // awaitingApproval object was recreated (e.g. a new capturedAt timestamp each poll).
  const approvalNodeId = awaitingApproval?.nodeId || '';
  const approvalNodeType = awaitingApproval?.nodeType || '';
  const isHumanApprovalPending = approvalNodeType === 'human_approval' || Boolean(approvalNodeId);

  // ── Completed node count ─────────────────────────────────────────────────
  const completedNodeCount = useMemo(() => {
    if (!nodeStatuses) return 0;
    const DONE = new Set(['Completed', 'Success', 'completed', 'success', 'done', 'Done']);
    return Object.values(nodeStatuses).filter((s) => DONE.has(s)).length;
  }, [nodeStatuses]);

  // ── Recent events (last 8, newest first) ─────────────────────────────────
  const recentFlowEvents = useMemo(() => {
    if (!Array.isArray(events)) return [];
    return events.slice(-8).reverse();
  }, [events]);

  // ── Currently running node ID ────────────────────────────────────────────
  const runningNodeId = useMemo(() => {
    if (isFlowDone) return '';
    if (flowStatus !== 'running') return '';
    if (currentNode) return currentNode;
    return [...recentFlowEvents].find((e) => e?.eventType === 'node_started')?.nodeId || '';
  }, [currentNode, isFlowDone, flowStatus, recentFlowEvents]);

  // ── Running node display name ────────────────────────────────────────────
  const runningNodeName = useMemo(() => {
    if (!runningNodeId) return '';
    const fromEvent = recentFlowEvents.find(
      (e) => e?.nodeId === runningNodeId && e?.nodeName
    )?.nodeName;
    if (fromEvent) return fromEvent;
    return nodes.find((n) => n.id === runningNodeId)?.data?.label || runningNodeId;
  }, [nodes, recentFlowEvents, runningNodeId]);

  // ── Timestamps ───────────────────────────────────────────────────────────
  const nodeStartMs = useMemo(() => {
    if (!runningNodeId || !Array.isArray(events)) return null;
    const ev = [...events]
      .reverse()
      .find((e) => e?.eventType === 'node_started' && e?.nodeId === runningNodeId);
    return ev?.timestamp ? new Date(ev.timestamp).getTime() : null;
  }, [runningNodeId, events]);

  const executionStartMs = useMemo(() => {
    if (!Array.isArray(events) || events.length === 0) return null;
    const times = events
      .map((e) => (e?.timestamp ? new Date(e.timestamp).getTime() : Number.NaN))
      .filter(Number.isFinite);
    return times.length > 0 ? Math.min(...times) : null;
  }, [events]);

  // ── Execution end time — freeze the clock when flow is no longer running ──
  const executionEndMs = useMemo(() => {
    if (!isFlowDone || !Array.isArray(events) || events.length === 0) return null;
    const times = events
      .map((e) => (e?.timestamp ? new Date(e.timestamp).getTime() : Number.NaN))
      .filter(Number.isFinite);
    return times.length > 0 ? Math.max(...times) : null;
  }, [isFlowDone, events]);

  // ── Ticker — only runs while execution is active and not awaiting human input ──
  //
  // `nowMs` and `accumulatedPauseMs` are bundled into ONE state object so they are
  // always updated atomically in a single setState call.  Keeping them separate caused
  // an intermediate render where nowMs had jumped to T_resume but accumulatedPauseMs
  // was still 0 — making `totalDuration = T_resume - T_start - 0 ≈ 0s`.
  const [timerState, setTimerState] = useState(() => ({
    nowMs: Date.now(),
    accumulatedPauseMs: 0,
    forExecutionStartMs: null, // tracks which execution this state belongs to
  }));

  // Ref: wall-clock moment the current pause began (written/read only inside the effect).
  const pauseStartMsRef = useRef(null);

  useEffect(() => {
    if (!executionStartMs) return undefined;
    // Stop ticking once execution has ended — use the frozen executionEndMs instead
    if (isFlowDone || flowStatus !== 'running') return undefined;
    // Pause the clock while waiting for human approval — but resume the moment a
    // *different* node starts running (meaning the user approved/rejected and the flow
    // moved on). We can't gate solely on isHumanApprovalPending because the server may
    // not clear awaitingApproval before the next node_started event arrives.
    // • Pause  → approval pending AND running node is still the approval node
    // • Resume → a different node is now running, regardless of awaitingApproval state
    const isRunningNextNode = Boolean(runningNodeId) && runningNodeId !== approvalNodeId;
    const shouldPause = isHumanApprovalPending && !isRunningNextNode;

    if (shouldPause) {
      // Capture the wall-clock start of this pause (guard against repeated effect runs)
      if (pauseStartMsRef.current === null) {
        pauseStartMsRef.current = Date.now();
      }
      return undefined;
    }

    // Resuming — compute how long this pause lasted and fold it into accumulatedPauseMs
    // in the SAME setState call as the nowMs advance so no render ever sees them out of sync.
    const extraPauseMs =
      pauseStartMsRef.current !== null ? Date.now() - pauseStartMsRef.current : 0;
    pauseStartMsRef.current = null;

    // Snap forward immediately on the first tick so the display updates right away,
    // then keep ticking every second.  Both nowMs and accumulatedPauseMs are updated
    // in a single setState to guarantee they're never mismatched in a render.
    // If executionStartMs changed (new execution cycle), reset accumulatedPauseMs to 0.
    const tick = () =>
      setTimerState((prev) => ({
        nowMs: Date.now(),
        accumulatedPauseMs:
          prev.forExecutionStartMs === executionStartMs
            ? prev.accumulatedPauseMs + extraPauseMs
            : extraPauseMs, // ← new execution: discard stale pause total from previous run
        forExecutionStartMs: executionStartMs,
      }));
    tick(); // immediate snap-forward (extraPauseMs folds in here and never again below)

    const id = window.setInterval(
      () =>
        setTimerState((prev) => ({
          ...prev,
          nowMs: Date.now(),
          forExecutionStartMs: executionStartMs,
        })),
      1000
    );
    return () => window.clearInterval(id);
  }, [
    executionStartMs,
    flowStatus,
    isFlowDone,
    isHumanApprovalPending,
    runningNodeId,
    approvalNodeId,
  ]);

  // Use frozen end time after completion so labels don't keep incrementing
  const effectiveNowMs = executionEndMs ?? timerState.nowMs;

  return {
    isFlowDone,
    flowStatus,
    runningNodeId,
    runningNodeName,
    completedNodeCount,
    nodeDurationLabel: formatElapsed(nodeStartMs ? effectiveNowMs - nodeStartMs : null),
    totalDurationLabel: formatElapsed(
      executionStartMs ? effectiveNowMs - executionStartMs - timerState.accumulatedPauseMs : null
    ),
  };
}
