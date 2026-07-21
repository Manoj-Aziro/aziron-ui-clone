// edgeVisual encodes what the topology API already serves per edge:
// impacted keeps its amber-dash meaning and wins outright; pinned draws solid
// with an anchor glyph; observed solid; inferred dotted; confidence sets the
// weight/opacity tier. The legend must name every encoding it draws.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import TopologyGraph, { edgeVisual } from '../TopologyGraph';

describe('edgeVisual', () => {
  it('gives impacted edges precedence over every other signal', () => {
    const visual = edgeVisual({ impacted: true, pinned: true, observed: true, confidence: 0.2 });
    expect(visual).toMatchObject({
      stroke: '#F59E0B',
      strokeWidth: 2,
      strokeDasharray: '5 4',
      anchor: false,
    });
  });

  it('draws pinned edges solid, anchored, in the heavy tier', () => {
    const visual = edgeVisual({ pinned: true, observed: false, confidence: 1 });
    expect(visual).toMatchObject({
      stroke: '#2563EB',
      strokeWidth: 1.8,
      opacity: 0.75,
      strokeDasharray: undefined,
      anchor: true,
    });
  });

  it('tiers width and opacity by confidence for observed edges', () => {
    expect(edgeVisual({ observed: true, confidence: 0.9 })).toMatchObject({
      strokeWidth: 1.8,
      opacity: 0.75,
    });
    expect(edgeVisual({ observed: true, confidence: 0.72 })).toMatchObject({
      strokeWidth: 1.4,
      opacity: 0.55,
    });
    expect(edgeVisual({ observed: true, confidence: 0.41 })).toMatchObject({
      strokeWidth: 1.1,
      opacity: 0.38,
    });
  });

  it('dots inferred edges (neither observed nor pinned) and keeps observed solid', () => {
    expect(edgeVisual({ observed: false, pinned: false, confidence: 0.5 }).strokeDasharray).toBe(
      '1.5 3.5'
    );
    expect(edgeVisual({ observed: true, confidence: 0.5 }).strokeDasharray).toBeUndefined();
  });
});

describe('TopologyGraph edge rendering + legend', () => {
  const nodes = [
    { name: 'gateway', x: 40, y: 40, health: 'healthy' },
    { name: 'checkout', x: 300, y: 120, health: 'impacted' },
  ];

  it('renders the pinned anchor glyph at the edge midpoint', () => {
    render(
      <TopologyGraph
        nodes={nodes}
        edges={[{ service: 'gateway', depends_on: 'checkout', pinned: true, confidence: 1 }]}
      />
    );
    expect(screen.getByTestId('pinned-anchor')).toBeInTheDocument();
  });

  it('renders no anchor glyph for unpinned edges', () => {
    render(
      <TopologyGraph
        nodes={nodes}
        edges={[{ service: 'gateway', depends_on: 'checkout', observed: true, confidence: 0.7 }]}
      />
    );
    expect(screen.queryByTestId('pinned-anchor')).not.toBeInTheDocument();
  });

  it('names every edge encoding in the legend', () => {
    render(<TopologyGraph nodes={nodes} edges={[]} />);
    expect(screen.getByText('pinned (anchored)')).toBeInTheDocument();
    expect(screen.getByText('observed')).toBeInTheDocument();
    expect(screen.getByText('inferred (dotted)')).toBeInTheDocument();
    expect(screen.getAllByText('impacted (suppression path)').length).toBeGreaterThan(0);
    expect(screen.getByText('line weight = edge confidence')).toBeInTheDocument();
  });
});
