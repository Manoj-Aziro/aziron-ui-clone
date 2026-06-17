import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { FlowNodeResultCard } from '../FlowNodeResultCard';

// -- Mocks --------------------------------------------------------------------

const authState = { token: 'tok-123' };
vi.mock('react-redux', () => ({
  useSelector: (selector) => selector({ auth: authState }),
}));

vi.mock('@/lib/utils', () => ({
  cn: (...args) => args.filter(Boolean).join(' '),
}));

vi.mock('@/lib/backendUrl', () => ({
  joinBackendUrl: (p) => `http://api.test${p}`,
}));

vi.mock('lucide-react', () => {
  const Icon = (name) => () => <span data-testid={`icon-${name}`} />;
  return {
    Activity: Icon('activity'),
    AlertTriangle: Icon('alert'),
    Bell: Icon('bell'),
    CheckCircle2: Icon('check'),
    ChevronDown: Icon('chevron-down'),
    ChevronUp: Icon('chevron-up'),
    Clock: Icon('clock'),
    Film: Icon('film'),
    Gauge: Icon('gauge'),
    Layers: Icon('layers'),
    ShieldAlert: Icon('shield'),
    Video: Icon('video'),
  };
});

// -----------------------------------------------------------------------------

describe('FlowNodeResultCard', () => {
  beforeEach(() => {
    authState.token = 'tok-123';
  });

  // -- header: success / failure ---------------------------------------------

  it('renders success header by default', () => {
    render(<FlowNodeResultCard nodeOutput={{}} nodeName="My Node" nodeType="object_detection" />);
    expect(screen.getByText('My Node')).toBeInTheDocument();
    expect(screen.getByText('Success')).toBeInTheDocument();
    expect(screen.getByTestId('icon-check')).toBeInTheDocument();
    // nodeType underscores replaced with spaces
    expect(screen.getByText('object detection')).toBeInTheDocument();
  });

  it('renders failure header when success is false', () => {
    render(<FlowNodeResultCard nodeOutput={{ success: false }} />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByTestId('icon-alert')).toBeInTheDocument();
    // default node name fallback
    expect(screen.getByText('Node Result')).toBeInTheDocument();
  });

  it('renders failure header when status is error', () => {
    render(<FlowNodeResultCard nodeOutput={{ status: 'error' }} />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  it('renders failure header when status is failed', () => {
    render(<FlowNodeResultCard nodeOutput={{ inference_status: 'failed' }} />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  it('renders executionId suffix when nodeType present', () => {
    render(
      <FlowNodeResultCard nodeOutput={{}} nodeType="vision" executionId="abcdef123456" />
    );
    expect(screen.getByText('#123456')).toBeInTheDocument();
  });

  it('does not render nodeType row when nodeType missing', () => {
    render(<FlowNodeResultCard nodeOutput={{}} executionId="abcdef123456" />);
    expect(screen.queryByText('#123456')).not.toBeInTheDocument();
  });

  // -- metrics grid -----------------------------------------------------------

  it('renders all metric stat cards', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          metrics: {
            violations_count: 3,
            violation_rate_pct: 60,
            fps: 24.5,
            total_frames: 1000,
            violation_frames: 12,
            resolution: '1920x1080',
            violation_classes_detected: ['helmet', 'vest'],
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
    // violation classes chips
    expect(screen.getByText('helmet')).toBeInTheDocument();
    expect(screen.getByText('vest')).toBeInTheDocument();
    // 60% rate > 50 => high risk highlight (rendered)
    expect(screen.getByText('60.0')).toBeInTheDocument();
  });

  it('uses inference_metrics when present', () => {
    render(
      <FlowNodeResultCard nodeOutput={{ inference_metrics: { violations_count: 0 } }} />
    );
    expect(screen.getByText('Violations')).toBeInTheDocument();
    // fmt(0) => '0'
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('handles non-numeric metric values via fmt fallback', () => {
    render(<FlowNodeResultCard nodeOutput={{ metrics: { violations_count: 'NaNval' } }} />);
    expect(screen.getByText('NaNval')).toBeInTheDocument();
  });

  it('does not render metrics section when no metrics', () => {
    render(<FlowNodeResultCard nodeOutput={{}} />);
    expect(screen.queryByText('Inference Metrics')).not.toBeInTheDocument();
  });

  it('does not render violation classes when empty array', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{ metrics: { violations_count: 1, violation_classes_detected: [] } }}
      />
    );
    expect(screen.getByText('Violations')).toBeInTheDocument();
  });

  // -- metadata rows ----------------------------------------------------------

  it('renders all execution detail rows', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          uploaded_count: 5,
          upload_summary: 'all good',
          batch_id: 'b-1',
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
  });

  it('formats array and object metadata values', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{ upload_summary: ['a', 'b'], batch_id: { id: 1 } }}
      />
    );
    expect(screen.getByText('a, b')).toBeInTheDocument();
    expect(screen.getByText('{"id":1}')).toBeInTheDocument();
  });

  // -- media: video / image / data-uri ----------------------------------------

  it('renders a video for an mp4 artifact path with token-bearing url', () => {
    const { container } = render(
      <FlowNodeResultCard nodeOutput={{ artifact_path: 'out/clip.mp4' }} />
    );
    expect(screen.getByText('Output Video')).toBeInTheDocument();
    const video = container.querySelector('video');
    expect(video).toBeTruthy();
    expect(video.getAttribute('src')).toContain('token=tok-123');
  });

  it('renders an image for a png artifact path', () => {
    const { container } = render(
      <FlowNodeResultCard nodeOutput={{ artifact_path: 'out/frame.png', alt: 'frame' }} />
    );
    expect(screen.getByText('Output Image')).toBeInTheDocument();
    const imgs = container.querySelectorAll('img');
    expect(imgs.length).toBeGreaterThan(0);
  });

  it('collapses and expands the media section via the toggle button', () => {
    const { container } = render(
      <FlowNodeResultCard nodeOutput={{ artifact_path: 'out/frame.png' }} />
    );
    // starts expanded
    expect(container.querySelector('img')).toBeTruthy();
    fireEvent.click(screen.getByText('Output Image'));
    // collapsed
    expect(container.querySelector('img')).toBeFalsy();
    fireEvent.click(screen.getByText('Output Image'));
    expect(container.querySelector('img')).toBeTruthy();
  });

  it('renders data:// video via declared media_type', () => {
    const { container } = render(
      <FlowNodeResultCard
        nodeOutput={{ artifact_path: 'data://xyz', media_type: 'VIDEO' }}
      />
    );
    expect(container.querySelector('video')).toBeTruthy();
    expect(container.querySelector('video').getAttribute('src')).toContain(
      '/api/v1/notebooks/data/xyz'
    );
  });

  it('renders data:// image via declared media_type', () => {
    const { container } = render(
      <FlowNodeResultCard
        nodeOutput={{ artifact_path: 'data://img1', media_type: 'image' }}
      />
    );
    expect(container.querySelector('img')).toBeTruthy();
  });

  it('builds data:// url without token when token is absent', () => {
    authState.token = undefined;
    const { container } = render(
      <FlowNodeResultCard nodeOutput={{ artifact_path: 'data://img1', media_type: 'image' }} />
    );
    const src = container.querySelector('img').getAttribute('src');
    expect(src).toContain('/api/v1/notebooks/data/img1');
    expect(src).not.toContain('token=');
  });

  it('returns no media for empty data:// id', () => {
    render(<FlowNodeResultCard nodeOutput={{ artifact_path: 'data://', media_type: 'image' }} />);
    expect(screen.queryByText('Output Image')).not.toBeInTheDocument();
  });

  it('does not show media for artifact_url-only output (extension check is on path)', () => {
    // showImage/showVideo test artifactPath (empty here), not the url — so no media.
    render(<FlowNodeResultCard nodeOutput={{ artifact_url: 'http://x/y.png' }} />);
    expect(screen.queryByText('Output Image')).not.toBeInTheDocument();
    expect(screen.queryByText('Output Video')).not.toBeInTheDocument();
  });

  it('renders no media section when no artifact', () => {
    render(<FlowNodeResultCard nodeOutput={{}} />);
    expect(screen.queryByText('Output Image')).not.toBeInTheDocument();
    expect(screen.queryByText('Output Video')).not.toBeInTheDocument();
  });

  // -- panels: every type ------------------------------------------------------

  it('renders chart_image panel from artifact_path', () => {
    const { container } = render(
      <FlowNodeResultCard
        nodeOutput={{ panels: [{ type: 'chart_image', title: 'Chart', artifact_path: 'c.png' }] }}
      />
    );
    expect(screen.getByText('Chart')).toBeInTheDocument();
    const chartImg = container.querySelector('img[alt="Chart"]');
    expect(chartImg).toBeTruthy();
  });

  it('renders chart_image panel from artifact_url fallback', () => {
    const { container } = render(
      <FlowNodeResultCard
        nodeOutput={{ panels: [{ type: 'chart_image', artifact_url: 'http://x/c.png' }] }}
      />
    );
    expect(container.querySelector('img[alt="chart"]')).toBeTruthy();
  });

  it('skips chart_image panel with no source', () => {
    render(<FlowNodeResultCard nodeOutput={{ panels: [{ type: 'chart_image' }] }} />);
    // no image rendered, but panels container exists
    expect(screen.queryByAltText('chart')).not.toBeInTheDocument();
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
              rows: [['Bob', 90], ['Al', null]],
            },
          ],
        }}
      />
    );
    expect(screen.getByText('Data')).toBeInTheDocument();
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('90')).toBeInTheDocument();
    // null cell renders dash
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('renders table panel with object columns and object rows', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          panels: [
            {
              type: 'table',
              columns: [{ key: 'k1', label: 'L1' }, { label: 'L2' }, null],
              rows: [{ k1: 'v1', L2: 'v2' }, 'notobject'],
            },
          ],
        }}
      />
    );
    expect(screen.getByText('L1')).toBeInTheDocument();
    expect(screen.getByText('L2')).toBeInTheDocument();
    expect(screen.getByText('v1')).toBeInTheDocument();
  });

  it('skips table panel with no columns or no rows', () => {
    const { container } = render(
      <FlowNodeResultCard nodeOutput={{ panels: [{ type: 'table', columns: [], rows: [] }] }} />
    );
    expect(container.querySelector('table')).toBeFalsy();
  });

  it('renders metric_group panel', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          panels: [
            {
              type: 'metric_group',
              title: 'Metrics',
              metrics: {
                Latency: { value: 120, unit: 'ms', highlight: true },
                Plain: 42,
                Missing: { value: null },
              },
            },
          ],
        }}
      />
    );
    expect(screen.getByText('Latency')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('Plain')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('skips metric_group panel with no metrics', () => {
    render(<FlowNodeResultCard nodeOutput={{ panels: [{ type: 'metric_group', metrics: {} }] }} />);
    expect(screen.queryByText('Latency')).not.toBeInTheDocument();
  });

  it('renders text panel', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{ panels: [{ type: 'text', title: 'Notes', body: 'Hello body' }] }}
      />
    );
    expect(screen.getByText('Notes')).toBeInTheDocument();
    expect(screen.getByText('Hello body')).toBeInTheDocument();
  });

  it('skips text panel without body', () => {
    render(<FlowNodeResultCard nodeOutput={{ panels: [{ type: 'text', title: 'T' }] }} />);
    expect(screen.queryByText('T')).not.toBeInTheDocument();
  });

  it('renders unknown panel type as JSON dump', () => {
    render(
      <FlowNodeResultCard nodeOutput={{ panels: [{ type: 'mystery', foo: 'bar' }] }} />
    );
    expect(screen.getByText(/"type": "mystery"/)).toBeInTheDocument();
  });

  it('ignores non-object panels', () => {
    const { container } = render(
      <FlowNodeResultCard nodeOutput={{ panels: ['string-panel', null] }} />
    );
    expect(container).toBeTruthy();
  });

  // -- adaptive card ----------------------------------------------------------

  it('renders adaptive card with TextBlock, FactSet and Container', () => {
    render(
      <FlowNodeResultCard
        nodeOutput={{
          adaptive_card: {
            body: [
              { type: 'TextBlock', text: 'Big title', size: 'Large', weight: 'Bolder' },
              { type: 'TextBlock', text: 'Small note' },
              {
                type: 'FactSet',
                facts: [{ title: 'Key', value: 'Val' }],
              },
              {
                type: 'Container',
                items: [{ type: 'TextBlock', text: 'Nested text' }],
              },
              { type: 'Unknown' },
              { notype: true },
            ],
          },
        }}
      />
    );
    expect(screen.getByText('Notification Card')).toBeInTheDocument();
    expect(screen.getByText('Big title')).toBeInTheDocument();
    expect(screen.getByText('Small note')).toBeInTheDocument();
    expect(screen.getByText('Key')).toBeInTheDocument();
    expect(screen.getByText('Val')).toBeInTheDocument();
    expect(screen.getByText('Nested text')).toBeInTheDocument();
  });

  it('does not render adaptive card when body empty', () => {
    render(<FlowNodeResultCard nodeOutput={{ adaptive_card: { body: [] } }} />);
    expect(screen.queryByText('Notification Card')).not.toBeInTheDocument();
  });

  it('renders without crashing when nodeOutput is undefined', () => {
    expect(() => render(<FlowNodeResultCard />)).not.toThrow();
  });
});
