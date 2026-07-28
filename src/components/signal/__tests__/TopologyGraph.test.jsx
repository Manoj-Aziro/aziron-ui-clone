// TopologyGraph renders with React Flow (floating, border-anchored edges). The
// RF canvas needs a real layout engine, so these tests cover the pure logic that
// feeds it: edgeVisual (per-edge styling), buildTopologyFlow (API → RF nodes/
// edges), and getEdgeParams (floating-edge geometry). The page-level render is
// covered by SignalTopology.test, which mocks this component.
import { describe, expect, it } from 'vitest';
import { Position } from '@xyflow/react';

import { buildTopologyFlow, edgeVisual } from '../TopologyGraph';
import { getEdgeParams } from '../topologyFloating';

describe('edgeVisual', () => {
  it('gives impacted edges precedence over every other signal', () => {
    const visual = edgeVisual({ impacted: true, pinned: true, observed: true, confidence: 0.2 });
    expect(visual).toMatchObject({ stroke: '#F59E0B', strokeWidth: 2, strokeDasharray: '5 4' });
  });

  it('draws pinned edges solid blue in the heavy tier', () => {
    expect(edgeVisual({ pinned: true, observed: false, confidence: 1 })).toMatchObject({
      stroke: '#2563EB',
      strokeWidth: 1.8,
      opacity: 0.8,
      strokeDasharray: undefined,
    });
  });

  it('tiers width and opacity by confidence for observed edges', () => {
    expect(edgeVisual({ observed: true, confidence: 0.9 })).toMatchObject({ strokeWidth: 1.8, opacity: 0.8 });
    expect(edgeVisual({ observed: true, confidence: 0.72 })).toMatchObject({ strokeWidth: 1.4, opacity: 0.6 });
    expect(edgeVisual({ observed: true, confidence: 0.41 })).toMatchObject({ strokeWidth: 1.1, opacity: 0.42 });
  });

  it('dots inferred edges (neither observed nor pinned) and keeps observed solid', () => {
    expect(edgeVisual({ observed: false, pinned: false, confidence: 0.5 }).strokeDasharray).toBe('2 4');
    expect(edgeVisual({ observed: true, confidence: 0.5 }).strokeDasharray).toBeUndefined();
  });
});

describe('buildTopologyFlow', () => {
  const nodes = [
    { name: 'gateway', x: 40, y: 40, health: 'healthy' },
    { name: 'checkout', x: 300, y: 120, health: 'impacted' },
  ];

  it('maps API nodes to positioned React Flow service nodes', () => {
    const { rfNodes } = buildTopologyFlow(nodes, []);
    expect(rfNodes).toHaveLength(2);
    expect(rfNodes[0]).toMatchObject({ id: 'gateway', type: 'service', position: { x: 40, y: 40 } });
    expect(rfNodes[0].data.health).toBe('healthy');
  });

  it('builds floating edges styled by edgeVisual', () => {
    const { rfEdges } = buildTopologyFlow(nodes, [
      { service: 'gateway', depends_on: 'checkout', observed: true, confidence: 0.9 },
    ]);
    expect(rfEdges).toHaveLength(1);
    expect(rfEdges[0]).toMatchObject({ source: 'gateway', target: 'checkout', type: 'floating' });
    expect(rfEdges[0].style.stroke).toBe('#94A3B8');
    expect(rfEdges[0].markerEnd.color).toBe('#94A3B8');
  });

  it('drops edges whose endpoints are not both present (never draws to a missing node)', () => {
    const { rfEdges } = buildTopologyFlow(nodes, [
      { service: 'gateway', depends_on: 'ghost' },
      { service: 'gateway', depends_on: 'checkout' },
    ]);
    expect(rfEdges).toHaveLength(1);
    expect(rfEdges[0].target).toBe('checkout');
  });
});

describe('getEdgeParams (floating geometry)', () => {
  const mkNode = (x, y, w = 120, h = 52) => ({
    measured: { width: w, height: h },
    internals: { positionAbsolute: { x, y } },
  });

  it('anchors on the borders facing the peer', () => {
    // source is to the left of target → edge leaves source's right, enters
    // target's left.
    const source = mkNode(0, 0);
    const target = mkNode(400, 0);
    const { sourcePos, targetPos, sx, tx } = getEdgeParams(source, target);
    expect(sourcePos).toBe(Position.Right);
    expect(targetPos).toBe(Position.Left);
    expect(sx).toBeGreaterThan(100); // near source's right edge (x0=0,w=120)
    expect(tx).toBeLessThan(420); // near target's left edge (x0=400)
  });

  it('degrades to node center when a node has no measured size', () => {
    const source = { internals: { positionAbsolute: { x: 0, y: 0 } } };
    const target = mkNode(400, 0);
    const { sx, sy } = getEdgeParams(source, target);
    expect(sx).toBe(0);
    expect(sy).toBe(0);
  });
});
