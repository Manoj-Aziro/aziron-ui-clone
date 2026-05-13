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

import { useEffect, useMemo, useState } from 'react';
import { normalizeFlowStatusFromExecution } from '../normalizers';

function formatElapsed(ms) {
  if (!Number.isFinite(ms) || ms == null) return null;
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

  // Pause the ticker while waiting for human approval (better UX — clock shouldn’t tick
  // against the user when they need to review and decide)
  const isHumanApprovalPending =
    (awaitingApproval?.nodeType || '') === 'human_approval' || Boolean(awaitingApproval?.nodeId);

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
      .map((e) => (e?.timestamp ? new Date(e.timestamp).getTime() : NaN))
      .filter(Number.isFinite);
    return times.length > 0 ? Math.min(...times) : null;
  }, [events]);

  // ── Execution end time — freeze the clock when flow is no longer running ──
  const executionEndMs = useMemo(() => {
    if (!isFlowDone || !Array.isArray(events) || events.length === 0) return null;
    const times = events
      .map((e) => (e?.timestamp ? new Date(e.timestamp).getTime() : NaN))
      .filter(Number.isFinite);
    return times.length > 0 ? Math.max(...times) : null;
  }, [isFlowDone, events]);

  // ── Ticker — only runs while execution is active and not awaiting human input ──
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!nodeStartMs && !executionStartMs) return undefined;
    // Stop ticking once execution has ended — use the frozen executionEndMs instead
    if (isFlowDone || flowStatus !== 'running') return undefined;
    // Pause the clock while waiting for human approval — but resume the moment a
    // *different* node starts running (meaning the user approved/rejected and the flow
    // moved on). We can't gate solely on isHumanApprovalPending because the server may
    // not clear awaitingApproval before the next node_started event arrives.
    // • Pause  → approval pending AND running node is the approval node (or no node yet)
    // • Resume → a different node is now running, regardless of awaitingApproval state
    const approvalNodeId = awaitingApproval?.nodeId || '';
    const isRunningNextNode = Boolean(runningNodeId) && runningNodeId !== approvalNodeId;
    if (isHumanApprovalPending && !isRunningNextNode) return undefined;
    // Snap the clock forward immediately so there's no visible freeze when resuming
    // after an approval/rejection (the interval alone would only update after 1 s).
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [nodeStartMs, executionStartMs, flowStatus, isFlowDone, isHumanApprovalPending, runningNodeId, awaitingApproval]);

  // Use frozen end time after completion so labels don't keep incrementing
  const effectiveNowMs = executionEndMs ?? nowMs;

  return {
    isFlowDone,
    runningNodeId,
    runningNodeName,
    completedNodeCount,
    nodeDurationLabel: formatElapsed(nodeStartMs ? effectiveNowMs - nodeStartMs : null),
    totalDurationLabel: formatElapsed(executionStartMs ? effectiveNowMs - executionStartMs : null),
  };
}
