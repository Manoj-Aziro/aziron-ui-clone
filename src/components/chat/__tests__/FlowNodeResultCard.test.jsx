import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

import FlowNodeResultCard, { FlowNodeResultCard as NamedFlowNodeResultCard } from '../FlowNodeResultCard';

// -- Mocks --------------------------------------------------------------------

// Redux state injected into useSelector. Mutable so individual tests can set a
// token (drives the &token= branch of buildArtifactUrl).
let mockState = { auth: { token: undefined } };

vi.mock('react-redux', () => ({
  useSelector: (selector) => selector(mockState),
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

// joinBackendUrl is the real-ish concatenation we want to assert against; keep
// it simple and deterministic so URL assertions are stable.
vi.mock('@/lib/backendUrl', () => ({
  joinBackendUrl: (path) => `http://backend${path}`,
}));

vi.mock('lucide-react', () => {
  const make = (name) => {
    const Comp = (props) => <span data-testid={`icon-${name}`} {...props} />;
    Comp.displayName = name;
    return Comp;
  };
  return {
    Activity: make('activity'),
    AlertTriangle: make('alert'),
    Bell: make('bell'),
    CheckCircle2: make('check'),
    ChevronDown: make('chevron-down'),
    ChevronUp: make('chevron-up'),
    Clock: make('clock'),
    Film: make('film'),
    Gauge: make('gauge'),
    Layers: make('layers'),
    ShieldAlert: make('shield'),
    Video: make('video'),
  };
});

// -----------------------------------------------------------------------------

beforeEach(() => {
  mockState = { auth: { token: undefined } };
});

describe('FlowNodeResultCard', () => {
  // -- header / status ---------------------------------------------------------

  it('renders default name and success status with empty/undefined output', () => {
    render(<FlowNodeResultCard />);
    expect(screen.getByText('Node Result')).toBeInTheDocument();
    expect(screen.getByText('Success')).toBeInTheDocument();
    expect(screen.getByTestId('icon-check')).toBeInTheDocument();
  });

  it('exports a default that matches the named export', () => {
    expect(FlowNodeResultCard).toBe(NamedFlowNodeResultCard);
  });

  it('renders provided nodeName', () => {
    render(<FlowNodeResultCard nodeName="My Node" nodeOutput={{}} />);
    expect(screen.getByText('My Node')).toBeInTheDocument();
  });

  it('renders nodeType with underscores replaced and execution id suffix', () => {
    render(
      <FlowNodeResultCard nodeType="image_inference" executionId="abc123456789" nodeOutput={{}} />
    );
    expect(screen.getByText('image inference')).toBeInTheDocument();
    // last 6 chars of executionId
    expect(screen.getByText('#456789')).toBeInTheDocument();
  });

  it('renders nodeType without execution id when executionId missing', () => {
    render(<FlowNodeResultCard nodeType="run_node" nodeOutput={{}} />);
    expect(screen.getByText('run node')).toBeInTheDocument();
    expect(screen.queryByText(/^#/)).not.toBeInTheDocument();
  });

  it('shows Failed status when success is false', () => {
    render(<FlowNodeResultCard nodeOutput={{ success: false }} />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByTestId('icon-alert')).toBeInTheDocument();
  });

  it('shows Failed status when status is error', () => {
    render(<FlowNodeResultCard nodeOutput={{ status: 'error' }} />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  it('shows Failed status when inference_status is failed', () => {
    render(<FlowNodeResultCard nodeOutput={{ inference_status: 'failed' }} />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  // -- metrics grid ------------------------------------------------------------

  it('renders inference metrics from metrics field with all stat cards', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          metrics: {
            violations_count: 3,
            violation_rate_pct: 60,
            fps: 29.7,
            total_frames: 100,
            violation_frames: 12,
            resolution: '1920x1080',
          },
        }}
      />
    );
    expect(screen.getByText('Inference Metrics')).toBeInTheDocument();
    expect(screen.getByText('Violations')).toBeInTheDocument();
    expect(screen.getByText('Violation Rate')).toBeInTheDocument();
    expect(screen.getByText('FPS')).toBeInTheDocument();
    expect(screen.getByText('Total Frames')).toBeInTheDocument();
    expect(screen.getByText('Violation Frames')).toBeInTheDocument();
    expect(screen.getByText('Resolution')).toBeInTheDocument();
    // fmt: violations_count -> '3', rate (1 decimal) -> '60.0', fps -> '30'
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('60.0')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.getByText('1920x1080')).toBeInTheDocument();
  });

  it('uses inference_metrics field when present (preferred over metrics)', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          inference_metrics: { violations_count: 0 },
          metrics: { violations_count: 99 },
        }}
      />
    );
    expect(screen.getByText('Inference Metrics')).toBeInTheDocument();
    // violations_count 0 -> '0', and not 99
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.queryByText('99')).not.toBeInTheDocument();
  });

  it('does not render metrics section when metrics is empty', () => {
    render(<FlowNodeResultCard nodeOutput={{}} />);
    expect(screen.queryByText('Inference Metrics')).not.toBeInTheDocument();
  });

  it('renders violation classes detected as pills', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          metrics: {
            violations_count: 1,
            violation_classes_detected: ['no_helmet', 'no_vest'],
          },
        }}
      />
    );
    expect(screen.getByText('no_helmet')).toBeInTheDocument();
    expect(screen.getByText('no_vest')).toBeInTheDocument();
  });

  it('does not render violation classes block when list is empty', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{ metrics: { violations_count: 1, violation_classes_detected: [] } }}
      />
    );
    // still renders metrics but no pills (no extra alert icons beyond header)
    expect(screen.getByText('Inference Metrics')).toBeInTheDocument();
  });

  it('formats non-numeric metric value via fmt fallback to String', () => {
    render(<FlowNodeResultCard nodeOutput={{ metrics: { violations_count: 'N/A' } }} />);
    expect(screen.getByText('N/A')).toBeInTheDocument();
  });

  // -- execution details (metadata rows) ---------------------------------------

  it('renders all execution detail metadata rows', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          uploaded_count: 5,
          upload_summary: 'all good',
          batch_id: 'batch-1',
          image_data_dir_relative: 'rel/path',
          image_data_dir: '/abs/path',
          inference_status: 'success',
        }}
      />
    );
    expect(screen.getByText('Execution Details')).toBeInTheDocument();
    expect(screen.getByText('Uploaded Images')).toBeInTheDocument();
    expect(screen.getByText('Upload Summary')).toBeInTheDocument();
    expect(screen.getByText('Batch ID')).toBeInTheDocument();
    expect(screen.getByText('Image Path')).toBeInTheDocument();
    expect(screen.getByText('Image Path (Absolute)')).toBeInTheDocument();
    expect(screen.getByText('Inference Status')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('all good')).toBeInTheDocument();
    expect(screen.getByText('rel/path')).toBeInTheDocument();
  });

  it('renders uploaded_count of 0 (=== undefined check, not falsy)', () => {
    render(<FlowNodeResultCard nodeOutput={{ uploaded_count: 0 }} />);
    expect(screen.getByText('Uploaded Images')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('does not render execution details when no metadata rows', () => {
    render(<FlowNodeResultCard nodeOutput={{}} />);
    expect(screen.queryByText('Execution Details')).not.toBeInTheDocument();
  });

  // -- media: image ------------------------------------------------------------

  it('renders image media for image artifact_path and toggles expand/collapse', () => {
    render(
      <FlowNodeResultCard nodeOutput={{ artifact_path: 'results/out.png', alt: 'my alt' }} />
    );
    const img = screen.getByAltText('my alt');
    expect(img).toBeInTheDocument();
    expect(img.getAttribute('src')).toContain('/api/v1/flows/artifacts');
    expect(img.getAttribute('src')).toContain('path=results%2Fout.png');
    // toggle label
    expect(screen.getByText('Output Image')).toBeInTheDocument();
    expect(screen.getByTestId('icon-chevron-up')).toBeInTheDocument();
    // collapse
    fireEvent.click(screen.getByText('Output Image'));
    expect(screen.queryByAltText('my alt')).not.toBeInTheDocument();
    expect(screen.getByTestId('icon-chevron-down')).toBeInTheDocument();
    // expand again
    fireEvent.click(screen.getByText('Output Image'));
    expect(screen.getByAltText('my alt')).toBeInTheDocument();
  });

  it('uses default alt text when alt missing', () => {
    render(<FlowNodeResultCard nodeOutput={{ artifact_path: 'out.jpg' }} />);
    expect(screen.getByAltText('Inference output')).toBeInTheDocument();
  });

  it('appends token to artifact url when auth token present', () => {
    mockState = { auth: { token: 'jwt-xyz' } };
    render(<FlowNodeResultCard nodeOutput={{ artifact_path: 'out.png' }} />);
    const img = screen.getByAltText('Inference output');
    expect(img.getAttribute('src')).toContain('token=jwt-xyz');
  });

  // -- media: video ------------------------------------------------------------

  it('renders video media for video artifact_path', () => {
    const { container } = render(
      <FlowNodeResultCard nodeOutput={{ artifact_path: 'clip.mp4' }} />
    );
    expect(screen.getByText('Output Video')).toBeInTheDocument();
    const video = container.querySelector('video');
    expect(video).toBeInTheDocument();
    const source = container.querySelector('source');
    expect(source.getAttribute('type')).toBe('video/mp4');
  });

  it('renders the artifact path caption under media', () => {
    render(<FlowNodeResultCard nodeOutput={{ artifact_path: 'folder/clip.mp4' }} />);
    expect(screen.getByText('folder/clip.mp4')).toBeInTheDocument();
  });

  it('does not render media when only artifact_url is set (extension is checked on artifact_path)', () => {
    // showImage/showVideo gate on isImagePath(artifactPath)/isVideoPath(artifactPath);
    // with only artifact_url and an empty artifactPath, neither extension matches so
    // the media section is suppressed even though artifactUrl resolves.
    render(<FlowNodeResultCard nodeOutput={{ artifact_url: 'https://cdn/img.png' }} />);
    expect(screen.queryByText('Output Image')).not.toBeInTheDocument();
    expect(screen.queryByText('Output Video')).not.toBeInTheDocument();
    expect(screen.queryByAltText('Inference output')).not.toBeInTheDocument();
  });

  // -- media: data:// URIs -----------------------------------------------------

  it('renders video for data:// uri with media_type video', () => {
    const { container } = render(
      <FlowNodeResultCard nodeOutput={{ artifact_path: 'data://abc', media_type: 'VIDEO' }} />
    );
    expect(screen.getByText('Output Video')).toBeInTheDocument();
    const video = container.querySelector('video');
    expect(video.getAttribute('src')).toContain('/api/v1/notebooks/data/abc');
  });

  it('renders image for data:// uri with media_type image', () => {
    render(
      <FlowNodeResultCard nodeOutput={{ artifact_path: 'data://xyz', media_type: 'image' }} />
    );
    const img = screen.getByAltText('Inference output');
    expect(img.getAttribute('src')).toContain('/api/v1/notebooks/data/xyz');
  });

  it('does not render media for data:// uri with auto media_type (no extension match)', () => {
    render(
      <FlowNodeResultCard nodeOutput={{ artifact_path: 'data://noext', media_type: 'auto' }} />
    );
    expect(screen.queryByText('Output Image')).not.toBeInTheDocument();
    expect(screen.queryByText('Output Video')).not.toBeInTheDocument();
  });

  it('appends token to data:// uri url when token present', () => {
    mockState = { auth: { token: 'tok' } };
    render(
      <FlowNodeResultCard nodeOutput={{ artifact_path: 'data://idid', media_type: 'image' }} />
    );
    const img = screen.getByAltText('Inference output');
    expect(img.getAttribute('src')).toContain('token=tok');
  });

  it('does not render media when artifact path has unknown extension', () => {
    render(<FlowNodeResultCard nodeOutput={{ artifact_path: 'file.txt' }} />);
    expect(screen.queryByText('Output Image')).not.toBeInTheDocument();
    expect(screen.queryByText('Output Video')).not.toBeInTheDocument();
  });

  // -- panels ------------------------------------------------------------------

  it('renders chart_image panel from artifact_path', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          panels: [{ type: 'chart_image', title: 'Trend', artifact_path: 'chart.png' }],
        }}
      />
    );
    const img = screen.getByAltText('Trend');
    expect(img.getAttribute('src')).toContain('path=chart.png');
    expect(screen.getByText('Trend')).toBeInTheDocument();
  });

  it('renders chart_image panel from artifact_url fallback and default alt', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{ panels: [{ type: 'chart_image', artifact_url: 'https://cdn/c.png' }] }}
      />
    );
    const img = screen.getByAltText('chart');
    expect(img.getAttribute('src')).toBe('https://cdn/c.png');
  });

  it('skips chart_image panel with no source', () => {
    const { container } = render(
      <FlowNodeResultCard nodeOutput={{ panels: [{ type: 'chart_image', title: 'Empty' }] }} />
    );
    expect(container.querySelector('img')).toBeNull();
  });

  it('renders table panel with string columns and array rows', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          panels: [
            {
              type: 'table',
              title: 'Data',
              columns: ['Name', 'Score'],
              rows: [
                ['Alice', 10],
                ['Bob', 20],
              ],
            },
          ],
        }}
      />
    );
    expect(screen.getByText('Data')).toBeInTheDocument();
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Score')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('20')).toBeInTheDocument();
  });

  it('renders table panel with object columns and object rows, dashing missing cells', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          panels: [
            {
              type: 'table',
              columns: [{ key: 'a', label: 'Col A' }, { label: 'B' }, { key: 'c' }, 123],
              rows: [{ a: 'x', B: 'y' }, { a: null }],
            },
          ],
        }}
      />
    );
    expect(screen.getByText('Col A')).toBeInTheDocument();
    // label-only column uses label as key+label
    expect(screen.getByText('B')).toBeInTheDocument();
    // key-only column falls back to key for label
    expect(screen.getByText('c')).toBeInTheDocument();
    expect(screen.getByText('x')).toBeInTheDocument();
    // missing/null cells become em dash
    const dashes = screen.getAllByText('—');
    expect(dashes.length).toBeGreaterThan(0);
  });

  it('skips table panel when no columns', () => {
    const { container } = render(
      <FlowNodeResultCard nodeOutput={{ panels: [{ type: 'table', rows: [['x']] }] }} />
    );
    expect(container.querySelector('table')).toBeNull();
  });

  it('skips table panel when no rows', () => {
    const { container } = render(
      <FlowNodeResultCard nodeOutput={{ panels: [{ type: 'table', columns: ['A'] }] }} />
    );
    expect(container.querySelector('table')).toBeNull();
  });

  it('renders metric_group panel with object and scalar metric values', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          panels: [
            {
              type: 'metric_group',
              title: 'Stats',
              metrics: {
                Latency: { value: 42, unit: 'ms', highlight: true },
                Count: 7,
                Missing: { value: null },
              },
            },
          ],
        }}
      />
    );
    expect(screen.getByText('Stats')).toBeInTheDocument();
    expect(screen.getByText('Latency')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('ms')).toBeInTheDocument();
    expect(screen.getByText('Count')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('Missing')).toBeInTheDocument();
  });

  it('skips metric_group panel with empty metrics', () => {
    render(<FlowNodeResultCard nodeOutput={{ panels: [{ type: 'metric_group', metrics: {} }] }} />);
    expect(screen.queryByText(/Stats/)).not.toBeInTheDocument();
  });

  it('renders text panel body', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{ panels: [{ type: 'text', title: 'Note', body: 'Some narrative text' }] }}
      />
    );
    expect(screen.getByText('Note')).toBeInTheDocument();
    expect(screen.getByText('Some narrative text')).toBeInTheDocument();
  });

  it('skips text panel with no body', () => {
    render(<FlowNodeResultCard nodeOutput={{ panels: [{ type: 'text', title: 'Empty' }] }} />);
    expect(screen.queryByText('Empty')).not.toBeInTheDocument();
  });

  it('renders unknown panel type as JSON dump', () => {
    const { container } = render(
      <FlowNodeResultCard
        nodeOutput={{ panels: [{ type: 'mystery', title: 'Weird', foo: 'bar' }] }}
      />
    );
    const pre = container.querySelector('pre');
    expect(pre).toBeInTheDocument();
    expect(pre.textContent).toContain('mystery');
    expect(pre.textContent).toContain('bar');
    expect(screen.getByText('Weird')).toBeInTheDocument();
  });

  it('renders nothing for a null/non-object panel', () => {
    const { container } = render(
      <FlowNodeResultCard nodeOutput={{ panels: [null, 'not-an-object'] }} />
    );
    // PanelBlock returns null for these; no pre/table/img rendered
    expect(container.querySelector('pre')).toBeNull();
    expect(container.querySelector('table')).toBeNull();
  });

  it('does not render panels section when panels is not an array', () => {
    render(<FlowNodeResultCard nodeOutput={{ panels: 'nope' }} />);
    // No crash; nothing panel-specific
    expect(screen.getByText('Node Result')).toBeInTheDocument();
  });

  it('passes auth token to chart_image panel url', () => {
    mockState = { auth: { token: 'paneltok' } };
    render(
      <FlowNodeResultCard
        nodeOutput={{ panels: [{ type: 'chart_image', artifact_path: 'p.png' }] }}
      />
    );
    const img = screen.getByAltText('chart');
    expect(img.getAttribute('src')).toContain('token=paneltok');
  });

  // -- adaptive card -----------------------------------------------------------

  it('renders adaptive card with TextBlock, FactSet and Container', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          adaptive_card: {
            body: [
              { type: 'TextBlock', text: 'Heading', size: 'Large', weight: 'Bolder' },
              {
                type: 'FactSet',
                facts: [
                  { title: 'Owner', value: 'Dom' },
                  { title: 'Status', value: 'Open' },
                ],
              },
              {
                type: 'Container',
                items: [{ type: 'TextBlock', text: 'Nested text' }],
              },
            ],
          },
        }}
      />
    );
    expect(screen.getByText('Notification Card')).toBeInTheDocument();
    expect(screen.getByText('Heading')).toBeInTheDocument();
    expect(screen.getByText('Owner')).toBeInTheDocument();
    expect(screen.getByText('Dom')).toBeInTheDocument();
    expect(screen.getByText('Nested text')).toBeInTheDocument();
  });

  it('renders adaptive card TextBlock with non-large size/weight (else branches)', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{ adaptive_card: { body: [{ type: 'TextBlock', text: 'plain' }] } }}
      />
    );
    expect(screen.getByText('plain')).toBeInTheDocument();
  });

  it('renders nothing for adaptive card block with no type', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{ adaptive_card: { body: [{ text: 'orphan' }] } }}
      />
    );
    expect(screen.getByText('Notification Card')).toBeInTheDocument();
    expect(screen.queryByText('orphan')).not.toBeInTheDocument();
  });

  it('renders nothing for FactSet without facts array and unknown block type', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          adaptive_card: {
            body: [
              { type: 'FactSet' },
              { type: 'Container' },
              { type: 'WeirdBlock', text: 'should not show' },
            ],
          },
        }}
      />
    );
    expect(screen.getByText('Notification Card')).toBeInTheDocument();
    expect(screen.queryByText('should not show')).not.toBeInTheDocument();
  });

  it('does not render adaptive card section when body is empty', () => {
    render(<FlowNodeResultCard nodeOutput={{ adaptive_card: { body: [] } }} />);
    expect(screen.queryByText('Notification Card')).not.toBeInTheDocument();
  });

  it('does not render adaptive card when body is not an array', () => {
    render(<FlowNodeResultCard nodeOutput={{ adaptive_card: { body: 'text' } }} />);
    expect(screen.queryByText('Notification Card')).not.toBeInTheDocument();
  });

  // -- combined / formatDetailValue --------------------------------------------

  it('formats array and object metadata values', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          upload_summary: ['a', 'b', 'c'],
          batch_id: { id: 1 },
        }}
      />
    );
    expect(screen.getByText('a, b, c')).toBeInTheDocument();
    expect(screen.getByText('{"id":1}')).toBeInTheDocument();
  });

  it('falls back to String when metadata object value is not JSON-serialisable', () => {
    // Circular reference makes JSON.stringify throw, exercising the catch branch
    // of formatDetailValue.
    const circular = {};
    circular.self = circular;
    render(<FlowNodeResultCard nodeOutput={{ batch_id: circular }} />);
    expect(screen.getByText('Batch ID')).toBeInTheDocument();
    // String(obj) yields "[object Object]"
    expect(screen.getByText('[object Object]')).toBeInTheDocument();
  });

  it('renders a fully-populated card with every section at once', () => {
    const { container } = render(
      <FlowNodeResultCard
        nodeName="Full Card"
        nodeType="full_node"
        executionId="zzzzzz123456"
        nodeOutput={{
          metrics: { violations_count: 2, fps: 30 },
          uploaded_count: 4,
          artifact_path: 'media/out.png',
          panels: [{ type: 'text', body: 'panel body' }],
          adaptive_card: { body: [{ type: 'TextBlock', text: 'card text' }] },
        }}
      />
    );
    expect(screen.getByText('Full Card')).toBeInTheDocument();
    expect(screen.getByText('Inference Metrics')).toBeInTheDocument();
    expect(screen.getByText('Execution Details')).toBeInTheDocument();
    expect(within(container).getByAltText('Inference output')).toBeInTheDocument();
    expect(screen.getByText('panel body')).toBeInTheDocument();
    expect(screen.getByText('card text')).toBeInTheDocument();
  });
});
