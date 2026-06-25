import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { BlastRadiusGraph, buildGraphModel, denoiseEdges } from '../ChangeGraphViews';

// Mock the two side-effect imports the right rail pulls in so the component renders in jsdom.
vi.mock('@/services/pulseApiService', () => ({
  pulseApi: {
    mapServiceToRepo: vi.fn(),
    runLens: vi.fn(),
    fleet: vi.fn(() => Promise.resolve({})),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// ── Real run 90191c65 (PR #674) — the sparse payload that exposed every defect ──
const SPARSE_DATA = {
  repo: 'MsysTechnologiesllc/aziron-ui',
  changed_files: 14,
  changed_symbols: 16,
  exported: 16,
  cross_repo_impacts: [],
  unlinked_dependencies: [],
  served_routes: [],
  impacted_services: [],
  files: [
    { path: 'e2e/canvas-studio-features.spec.js', changes: 10, status: 'modified' },
    { path: 'e2e/canvas-studio-sources.spec.js', changes: 11, status: 'modified' },
    { path: 'e2e/canvas-studio-versions.spec.js', changes: 12, status: 'modified' },
    { path: 'e2e/studio-vite.config.js', changes: 29, status: 'added' },
  ],
  edges: [
    { edge: 'e2e/canvas-studio-features.spec.js → ./fixtures/index.js', detail: 'imports' },
    { edge: 'e2e/canvas-studio-sources.spec.js → ./fixtures/index.js', detail: 'imports' },
    { edge: 'e2e/canvas-studio-versions.spec.js → ./fixtures/index.js', detail: 'imports' },
  ],
};
const SPARSE_SELECTION = {
  selected: 1,
  cached: 0,
  executed: 0,
  suites: [
    {
      suite: 'vitest e2e',
      file_path: 'e2e/studio-vite.config.js',
      framework: 'vitest',
      state: 'run',
      p_fail: 0.22,
      result: '',
      from_cache: false,
    },
  ],
};

// ── Synthetic dense payload — exercises 6 callers + 6 suites + cross-repo arm ──
const DENSE_DATA = {
  repo: 'MsysTechnologiesllc/aziron-ui',
  changed_files: 14,
  changed_symbols: 24,
  exported: 24,
  files: [{ path: 'src/lib/utils.ts', changes: 10 }],
  cross_repo_impacts: [
    {
      consumer_repo: 'MsysTechnologiesllc/aziron-server',
      linked: false,
      risk_level: 'high',
      via_routes: ['/api/v1/canvas'],
      calling_files: ['internal/canvas/canvas.go'],
      tests: ['a::t1', 'b::t2', 'c::t3', 'd::t4', 'e::t5'],
    },
  ],
  unlinked_dependencies: [{ repo: 'aziron-server', severity: 'high' }],
  served_routes: ['/api/v1/canvas'],
  impacted_services: ['aziron-server'],
  // 6 distinct callers with varied out-edge weights (none are changed/test files).
  edges: [
    ...Array.from({ length: 1705 }, (_, i) => ({ edge: `internal/handler.go → dep${i}` })),
    ...Array.from({ length: 950 }, (_, i) => ({ edge: `src/CellOutput.jsx → dep${i}` })),
    ...Array.from({ length: 420 }, (_, i) => ({ edge: `src/lib/utils.ts → dep${i}` })),
    ...Array.from({ length: 310 }, (_, i) => ({ edge: `src/api.ts → dep${i}` })),
    ...Array.from({ length: 140 }, (_, i) => ({ edge: `src/store.ts → dep${i}` })),
    ...Array.from({ length: 60 }, (_, i) => ({ edge: `src/index.ts → dep${i}` })),
  ],
};
const DENSE_SELECTION = {
  selected: 6,
  cached: 2,
  executed: 120,
  suites: [
    {
      suite: 'App.coverage.test.jsx',
      file_path: 'src/App.coverage.test.jsx',
      state: 'run',
      p_fail: 0.42,
      result: 'fail',
    },
    {
      suite: 'PulseTimeline.test.jsx',
      file_path: 'src/PulseTimeline.test.jsx',
      state: 'run',
      p_fail: 0.31,
      result: 'fail',
    },
    {
      suite: 'NotebookEditor.test.jsx',
      file_path: 'src/NotebookEditor.test.jsx',
      state: 'run',
      p_fail: 0.24,
      result: 'pass',
    },
    {
      suite: 'CellOutput.test.jsx',
      file_path: 'src/CellOutput.test.jsx',
      state: 'cache',
      p_fail: 0.18,
      from_cache: true,
    },
    {
      suite: 'Sidebar.test.jsx',
      file_path: 'src/Sidebar.test.jsx',
      state: 'run',
      p_fail: 0.12,
      result: 'pass',
    },
    {
      suite: 'Toolbar.test.jsx',
      file_path: 'src/Toolbar.test.jsx',
      state: 'cache',
      p_fail: 0.08,
      from_cache: true,
    },
  ],
};

const VIEW_W = 920;
const VIEW_H = 540;

// Reconstruct a label's screen bounding box from the baked node fields (mirrors the component's
// own box() math: 0.62em advance, 10px font). Used to assert zero label overlaps on the output.
function labelBox(n) {
  const FS = 10;
  const w = (n.labelText || '').length * 0.62 * FS;
  let x0;
  let x1;
  if (n.labelAnchor === 'start') {
    x0 = n.labelX;
    x1 = n.labelX + w;
  } else if (n.labelAnchor === 'end') {
    x0 = n.labelX - w;
    x1 = n.labelX;
  } else {
    x0 = n.labelX - w / 2;
    x1 = n.labelX + w / 2;
  }
  return { x0, x1, y0: n.labelY - FS, y1: n.labelY + 3 };
}
function anyLabelOverlap(nodes) {
  const boxes = nodes.map(labelBox);
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const A = boxes[i];
      const B = boxes[j];
      const x = !(A.x1 < B.x0 || B.x1 < A.x0);
      const y = !(A.y1 < B.y0 || B.y1 < A.y0);
      if (x && y)
        return `${nodes[i].id}(${nodes[i].labelText}) ∩ ${nodes[j].id}(${nodes[j].labelText})`;
    }
  }
  return null;
}
function anyNodeOverlap(nodes) {
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i];
      const b = nodes[j];
      if (Math.hypot(a.sx - b.sx, a.sy - b.sy) < a.r + b.r) return `${a.id} ∩ ${b.id}`;
    }
  }
  return null;
}
// A label whose box pokes past the left/right frame edge is a clip (the defect at the horizontal
// extremes). Allow a 1px rounding slack.
function anyLabelClipped(nodes) {
  for (const n of nodes) {
    const b = labelBox(n);
    if (b.x0 < -1 || b.x1 > VIEW_W + 1) return `${n.id}(${n.labelText}) x0=${b.x0} x1=${b.x1}`;
  }
  return null;
}

describe('buildGraphModel — sparse real run 90191c65', () => {
  const model = buildGraphModel(SPARSE_DATA, denoiseEdges(SPARSE_DATA.edges), SPARSE_SELECTION);
  const byId = Object.fromEntries(model.nodes.map((n) => [n.id, n]));

  it('collapses the 3 changed test specs into one honest self node (no double-count)', () => {
    expect(byId.f_self).toBeTruthy();
    expect(byId.f_self.changedSelf).toBe(true);
    expect(byId.f_self.labelText).toBe('3 changed test specs');
    // Exactly core + f_self + one suite — no fanned-out duplicate spec nodes.
    expect(model.nodes).toHaveLength(3);
  });

  it('fixes the meaningless "e2e" suite label → file basename', () => {
    expect(byId.s0.labelText).toBe('studio-vite.config.js');
    expect(model.nodes.map((n) => n.labelText)).not.toContain('e2e');
  });

  it('centers the core horizontally in the frame', () => {
    expect(Math.abs(byId.core.sx - VIEW_W / 2)).toBeLessThan(1);
  });

  it('produces no node overlaps, no label overlaps, no clipped labels, nothing out of frame', () => {
    expect(anyNodeOverlap(model.nodes)).toBeNull();
    expect(anyLabelOverlap(model.nodes)).toBeNull();
    expect(anyLabelClipped(model.nodes)).toBeNull();
    model.nodes.forEach((n) => {
      expect(n.sx - n.r).toBeGreaterThanOrEqual(0);
      expect(n.sx + n.r).toBeLessThanOrEqual(VIEW_W);
      expect(n.sy - n.r).toBeGreaterThanOrEqual(0);
      expect(n.sy + n.r).toBeLessThanOrEqual(VIEW_H);
    });
  });

  it('has no cross arm (so the empty-consumer affordance applies)', () => {
    expect(model.hasCross).toBe(false);
    expect(byId.cross).toBeUndefined();
  });
});

describe('buildGraphModel — dense payload with cross-repo arm', () => {
  const model = buildGraphModel(DENSE_DATA, denoiseEdges(DENSE_DATA.edges), DENSE_SELECTION);
  const byId = Object.fromEntries(model.nodes.map((n) => [n.id, n]));

  it('renders all tiers + the rose cross-repo arm', () => {
    expect(model.hasCross).toBe(true);
    expect(byId.route).toBeTruthy();
    expect(byId.cross).toBeTruthy();
    // 6 callers (f0..f5) + 6 suites (s0..s5).
    expect(model.nodes.filter((n) => /^f\d$/.test(n.id))).toHaveLength(6);
    expect(model.nodes.filter((n) => /^s\d$/.test(n.id))).toHaveLength(6);
  });

  it('keeps the core centered and the layout overlap-free (incl. the caller-over-suite class)', () => {
    expect(Math.abs(byId.core.sx - VIEW_W / 2)).toBeLessThan(15);
    expect(anyNodeOverlap(model.nodes)).toBeNull();
    expect(anyLabelOverlap(model.nodes)).toBeNull();
    expect(anyLabelClipped(model.nodes)).toBeNull();
    model.nodes.forEach((n) => {
      expect(n.sx - n.r).toBeGreaterThanOrEqual(0);
      expect(n.sx + n.r).toBeLessThanOrEqual(VIEW_W);
    });
  });

  it('sizes the heaviest caller (handler.go) largest', () => {
    const f0 = model.nodes.find((n) => n.labelText === 'handler.go');
    expect(f0).toBeTruthy();
    const otherCallers = model.nodes.filter((n) => /^f\d$/.test(n.id) && n !== f0);
    otherCallers.forEach((n) => expect(f0.r).toBeGreaterThanOrEqual(n.r));
  });
});

// Regression for run ce622285: the top callers are the CHANGED SOURCE files (Projects.jsx,
// InvoiceProjectDetail.jsx), not test specs. They must be shown individually as ring-1 nodes (the
// file→dependency structure), NOT collapsed/mislabeled as "changed test specs".
describe('buildGraphModel — changed source-file callers are shown, not collapsed', () => {
  const SRC_DATA = {
    repo: null,
    changed_files: 3,
    changed_symbols: 29,
    exported: 29,
    cross_repo_impacts: [],
    unlinked_dependencies: [],
    served_routes: [],
    impacted_services: [],
    files: [
      { path: 'src/pages/invoice/Projects.jsx', changes: 40, status: 'modified' },
      { path: 'src/pages/invoice/InvoiceProjectDetail.jsx', changes: 30, status: 'modified' },
      { path: 'src/pages/invoice/shared/projectCode.js', changes: 12, status: 'added' },
    ],
    edges: [
      ...Array.from({ length: 29 }, (_, i) => ({
        edge: `src/pages/invoice/Projects.jsx → @/m${i}`,
      })),
      ...Array.from({ length: 26 }, (_, i) => ({
        edge: `src/pages/invoice/InvoiceProjectDetail.jsx → @/m${i}`,
      })),
    ],
  };
  const SRC_SELECTION = {
    selected: 3,
    suites: [
      {
        suite: 'InvoiceCreate.test.jsx',
        file_path: 'src/InvoiceCreate.test.jsx',
        state: 'run',
        p_fail: 0.4,
        result: 'fail',
      },
      {
        suite: 'InvoiceList.test.jsx',
        file_path: 'src/InvoiceList.test.jsx',
        state: 'run',
        p_fail: 0.35,
        result: 'fail',
      },
      {
        suite: 'AdvancePayments.test.jsx',
        file_path: 'src/AdvancePayments.test.jsx',
        state: 'run',
        p_fail: 0.33,
        result: 'fail',
      },
    ],
  };
  const model = buildGraphModel(SRC_DATA, denoiseEdges(SRC_DATA.edges), SRC_SELECTION);
  // node.label is the untruncated basename; labelText is what's drawn (truncated past 22 chars).
  const callerLabels = model.nodes.filter((n) => /^f\d$/.test(n.id)).map((n) => n.label);

  it('shows both changed source files as their own nodes (no test-spec collapse)', () => {
    expect(model.nodes.find((n) => n.id === 'f_self')).toBeUndefined();
    expect(callerLabels).toContain('Projects.jsx');
    expect(callerLabels).toContain('InvoiceProjectDetail.jsx');
    expect(model.nodes.every((n) => !/changed test spec/.test(n.label || ''))).toBe(true);
  });

  it('does not put a dashed self-ring on changed source files (only on test specs)', () => {
    const callers = model.nodes.filter((n) => /^f\d$/.test(n.id));
    expect(callers).toHaveLength(2);
    callers.forEach((n) => expect(n.changedSelf).toBe(false));
  });

  it('stays centered with no overlaps or clipped labels', () => {
    const core = model.nodes.find((n) => n.id === 'core');
    expect(Math.abs(core.sx - VIEW_W / 2)).toBeLessThan(15);
    expect(anyNodeOverlap(model.nodes)).toBeNull();
    expect(anyLabelOverlap(model.nodes)).toBeNull();
    expect(anyLabelClipped(model.nodes)).toBeNull();
  });

  it('attaches importable file→function satellites to each changed source file (in-frame)', () => {
    const callers = model.nodes.filter((n) => /^f\d$/.test(n.id));
    callers.forEach((n) => {
      expect(Array.isArray(n.imports)).toBe(true);
      expect(n.imports.length).toBeGreaterThan(0);
      n.imports.forEach((m) => {
        expect(m.labelText.length).toBeGreaterThan(0);
        expect(m.sx).toBeGreaterThanOrEqual(0);
        expect(m.sx).toBeLessThanOrEqual(VIEW_W);
        expect(m.sy).toBeGreaterThanOrEqual(0);
        expect(m.sy).toBeLessThanOrEqual(VIEW_H);
      });
    });
  });
});

describe('buildGraphModel — determinism', () => {
  it('produces identical coordinates across rebuilds (no randomness)', () => {
    const a = buildGraphModel(DENSE_DATA, denoiseEdges(DENSE_DATA.edges), DENSE_SELECTION);
    const b = buildGraphModel(DENSE_DATA, denoiseEdges(DENSE_DATA.edges), DENSE_SELECTION);
    expect(a.nodes.map((n) => [n.id, n.sx, n.sy, n.labelX, n.labelY])).toEqual(
      b.nodes.map((n) => [n.id, n.sx, n.sy, n.labelX, n.labelY])
    );
  });
});

describe('BlastRadiusGraph — renders and stays stable on focus', () => {
  it('mounts the sparse run without throwing and shows the fixed labels', () => {
    const denoised = denoiseEdges(SPARSE_DATA.edges);
    const { container, getAllByText } = render(
      <BlastRadiusGraph data={SPARSE_DATA} denoised={denoised} selection={SPARSE_SELECTION} />
    );
    // The suite label is fixed and the collapsed self node is present in the SVG.
    expect(getAllByText('studio-vite.config.js').length).toBeGreaterThan(0);
    expect(getAllByText('3 changed test specs').length).toBeGreaterThan(0);
    expect(container).not.toHaveTextContent('no external consumers');
    expect(container.querySelector('text')).not.toBeNull();

    // Clicking a node must not move the layout. Capture the suite label position, click the core,
    // and confirm it is unchanged.
    const suiteText = [...container.querySelectorAll('text')].find(
      (t) => t.textContent === 'studio-vite.config.js'
    );
    const before = { x: suiteText.getAttribute('x'), y: suiteText.getAttribute('y') };
    const node = container.querySelector('g[role="button"]');
    fireEvent.click(node);
    const suiteAfter = [...container.querySelectorAll('text')].find(
      (t) => t.textContent === 'studio-vite.config.js'
    );
    expect({ x: suiteAfter.getAttribute('x'), y: suiteAfter.getAttribute('y') }).toEqual(before);
  });

  it('lets users drag a node and redraws connected edges at the new position', () => {
    const denoised = denoiseEdges(DENSE_DATA.edges);
    const { container } = render(
      <BlastRadiusGraph data={DENSE_DATA} denoised={denoised} selection={DENSE_SELECTION} />
    );
    const svg = container.querySelector('svg[role="img"]');
    svg.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      width: VIEW_W,
      height: VIEW_H,
      right: VIEW_W,
      bottom: VIEW_H,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const core = container.querySelector(
      'g[role="button"][aria-label="MsysTechnologiesllc/aziron-ui"]'
    );
    const coreCircle = core.querySelector('circle');
    const startX = Number(coreCircle.getAttribute('cx'));
    const startY = Number(coreCircle.getAttribute('cy'));
    const pointerEvent = (type, options) => {
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: options.clientX,
        clientY: options.clientY,
        button: options.button ?? 0,
      });
      Object.defineProperty(event, 'pointerId', { value: options.pointerId ?? 1 });
      return event;
    };

    fireEvent(core, pointerEvent('pointerdown', { clientX: startX, clientY: startY }));
    fireEvent(
      core,
      pointerEvent('pointermove', {
        clientX: startX + 60,
        clientY: startY + 35,
      })
    );
    fireEvent(core, pointerEvent('pointerup', { clientX: startX + 60, clientY: startY + 35 }));

    const movedCore = container.querySelector(
      'g[role="button"][aria-label="MsysTechnologiesllc/aziron-ui"]'
    );
    const movedCoreCircle = movedCore.querySelector('circle');
    const movedFirstEdge = svg.querySelector('path');
    expect(Number(movedCoreCircle.getAttribute('cx'))).toBeCloseTo(startX + 60);
    expect(Number(movedCoreCircle.getAttribute('cy'))).toBeCloseTo(startY + 35);
    const [, edgeStartX, edgeStartY] =
      movedFirstEdge.getAttribute('d').match(/^M ([\d.]+) ([\d.]+)/) || [];
    expect(Number(edgeStartX)).toBeCloseTo(startX + 60);
    expect(Number(edgeStartY)).toBeCloseTo(startY + 35);
  });
});
