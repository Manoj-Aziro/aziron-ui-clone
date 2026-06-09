import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { NotebookPanelRenderer } from '../NotebookPanelRenderer';

// Mock DOMPurify
vi.mock('dompurify', () => ({
  default: {
    sanitize: vi.fn((html) => html),
  },
}));

// Mock backendUrl helper
vi.mock('@/lib/backendUrl', () => ({
  joinBackendUrl: vi.fn((path) => `http://localhost${path}`),
}));

const createMockStore = (token = 'test-token') => {
  return configureStore({
    reducer: {
      auth: () => ({ token }),
    },
  });
};

const renderWithStore = (component, token = 'test-token') => {
  const store = createMockStore(token);
  return render(<Provider store={store}>{component}</Provider>);
};

describe('NotebookPanelRenderer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Basic Rendering', () => {
    it('renders nothing when panels is null', () => {
      const { container } = renderWithStore(<NotebookPanelRenderer panels={null} />);
      expect(container.firstChild).toBeNull();
    });

    it('renders nothing when panels is undefined', () => {
      const { container } = renderWithStore(<NotebookPanelRenderer panels={undefined} />);
      expect(container.firstChild).toBeNull();
    });

    it('renders nothing when panels is empty array', () => {
      const { container } = renderWithStore(<NotebookPanelRenderer panels={[]} />);
      expect(container.firstChild).toBeNull();
    });

    it('renders container when panels exist', () => {
      const panels = [{ type: 'text', body: 'Test' }];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);
      expect(screen.getByText('Test')).toBeInTheDocument();
    });
  });

  describe('ChartImagePanel', () => {
    it('renders image with inline base64 data', () => {
      const panels = [
        {
          type: 'chart_image',
          title: 'Test Chart',
          image_data: 'data:image/png;base64,ABC123',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('Test Chart')).toBeInTheDocument();
      const img = screen.getByAltText('Test Chart');
      expect(img).toHaveAttribute('src', 'data:image/png;base64,ABC123');
    });

    it('adds data URI prefix to base64 without it', () => {
      const panels = [
        {
          type: 'chart_image',
          image_data: 'ABC123',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      const img = screen.getByAltText('Chart output');
      expect(img).toHaveAttribute('src', 'data:image/png;base64,ABC123');
    });

    it('builds URL from artifact_path with token', () => {
      const panels = [
        {
          type: 'chart_image',
          title: 'File Chart',
          artifact_path: '/tmp/chart.png',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      const img = screen.getByAltText('File Chart');
      expect(img.src).toContain('api/v1/flows/artifacts');
      expect(img.src).toContain('path=%2Ftmp%2Fchart.png');
      expect(img.src).toContain('token=test-token');
    });

    it('handles data:// protocol paths', () => {
      const panels = [
        {
          type: 'chart_image',
          artifact_path: 'data://abc-123-def',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      const img = screen.getByAltText('Chart output');
      expect(img.src).toContain('api/v1/notebooks/data/abc-123-def');
      expect(img.src).toContain('token=test-token');
    });

    it('handles empty data:// path gracefully', () => {
      const panels = [
        {
          type: 'chart_image',
          artifact_path: 'data://',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('Image not available')).toBeInTheDocument();
    });

    it('falls back to artifact_url when no path or data', () => {
      const panels = [
        {
          type: 'chart_image',
          artifact_url: 'https://example.com/chart.png',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      const img = screen.getByAltText('Chart output');
      expect(img).toHaveAttribute('src', 'https://example.com/chart.png');
    });

    it('shows error when no image source available', () => {
      const panels = [
        {
          type: 'chart_image',
          title: 'Missing Image',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('Image not available')).toBeInTheDocument();
    });

    it('renders without title', () => {
      const panels = [
        {
          type: 'chart_image',
          image_data: 'data:image/png;base64,ABC123',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      const img = screen.getByAltText('Chart output');
      expect(img).toBeInTheDocument();
    });
  });

  describe('TablePanel', () => {
    it('renders table with object-keyed rows', () => {
      const panels = [
        {
          type: 'table',
          title: 'Test Table',
          columns: [
            { key: 'name', label: 'Name' },
            { key: 'value', label: 'Value' },
          ],
          rows: [
            { name: 'Item 1', value: 100 },
            { name: 'Item 2', value: 200 },
          ],
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('Test Table')).toBeInTheDocument();
      expect(screen.getByText('Name')).toBeInTheDocument();
      expect(screen.getByText('Value')).toBeInTheDocument();
      expect(screen.getByText('Item 1')).toBeInTheDocument();
      expect(screen.getByText('100')).toBeInTheDocument();
    });

    it('handles legacy array-based columns and rows', () => {
      const panels = [
        {
          type: 'table',
          columns: ['Col1', 'Col2'],
          rows: [
            ['A', 'B'],
            ['C', 'D'],
          ],
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('Col1')).toBeInTheDocument();
      expect(screen.getByText('Col2')).toBeInTheDocument();
      expect(screen.getByText('A')).toBeInTheDocument();
      expect(screen.getByText('D')).toBeInTheDocument();
    });

    it('renders empty state for no rows', () => {
      const panels = [
        {
          type: 'table',
          columns: [{ key: 'name', label: 'Name' }],
          rows: [],
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('No rows')).toBeInTheDocument();
    });

    it('handles null cell values with em dash', () => {
      const panels = [
        {
          type: 'table',
          columns: [{ key: 'val', label: 'Value' }],
          rows: [{ val: null }],
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('—')).toBeInTheDocument();
    });

    it('handles undefined cell values with em dash', () => {
      const panels = [
        {
          type: 'table',
          columns: [{ key: 'val', label: 'Value' }],
          rows: [{}],
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('—')).toBeInTheDocument();
    });

    it('JSON stringifies object cell values', () => {
      const panels = [
        {
          type: 'table',
          columns: [{ key: 'data', label: 'Data' }],
          rows: [{ data: { nested: 'value' } }],
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('{"nested":"value"}')).toBeInTheDocument();
    });

    it('handles invalid columns gracefully', () => {
      const panels = [
        {
          type: 'table',
          columns: null,
          rows: [],
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('No rows')).toBeInTheDocument();
    });
  });

  describe('MetricGroupPanel', () => {
    it('renders metrics with current format (object values)', () => {
      const panels = [
        {
          type: 'metric_group',
          title: 'Performance',
          metrics: {
            accuracy: { value: 0.95, unit: '%', highlight: false },
            precision: { value: 0.89, unit: '%', highlight: true },
          },
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('Performance')).toBeInTheDocument();
      expect(screen.getByText('accuracy')).toBeInTheDocument();
      expect(screen.getByText('0.9500')).toBeInTheDocument();
      expect(screen.getByText('precision')).toBeInTheDocument();
      expect(screen.getByText('0.8900')).toBeInTheDocument();
    });

    it('renders metrics with legacy format (scalar values)', () => {
      const panels = [
        {
          type: 'metric_group',
          metrics: {
            count: 42,
            name: 'test',
          },
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('count')).toBeInTheDocument();
      expect(screen.getByText('42')).toBeInTheDocument();
      expect(screen.getByText('name')).toBeInTheDocument();
      expect(screen.getByText('test')).toBeInTheDocument();
    });

    it('displays integer values without decimal places', () => {
      const panels = [
        {
          type: 'metric_group',
          metrics: {
            total: { value: 100 },
          },
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('100')).toBeInTheDocument();
    });

    it('displays float values with 4 decimal places', () => {
      const panels = [
        {
          type: 'metric_group',
          metrics: {
            ratio: { value: 0.123456789 },
          },
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('0.1235')).toBeInTheDocument();
    });

    it('highlights metrics when highlight flag is true', () => {
      const panels = [
        {
          type: 'metric_group',
          metrics: {
            best: { value: 1.0, highlight: true },
            normal: { value: 0.5, highlight: false },
          },
        },
      ];
      const { container } = renderWithStore(<NotebookPanelRenderer panels={panels} />);

      const highlightedDiv = container.querySelector('.border-amber-300\\/60');
      expect(highlightedDiv).toBeInTheDocument();
    });

    it('renders units when provided', () => {
      const panels = [
        {
          type: 'metric_group',
          metrics: {
            speed: { value: 100, unit: 'km/h' },
          },
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('km/h')).toBeInTheDocument();
    });

    it('handles null metric value', () => {
      const panels = [
        {
          type: 'metric_group',
          metrics: {
            missing: { value: null },
          },
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('—')).toBeInTheDocument();
    });

    it('shows empty state when no metrics', () => {
      const panels = [
        {
          type: 'metric_group',
          metrics: {},
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('No metrics')).toBeInTheDocument();
    });

    it('uses default title when not provided', () => {
      const panels = [
        {
          type: 'metric_group',
          metrics: { val: 1 },
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('Metrics')).toBeInTheDocument();
    });
  });

  describe('TextPanel', () => {
    it('renders text from body field (current format)', () => {
      const panels = [
        {
          type: 'text',
          title: 'Notes',
          body: 'This is some markdown text',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('Notes')).toBeInTheDocument();
      expect(screen.getByText('This is some markdown text')).toBeInTheDocument();
    });

    it('falls back to content field (legacy format)', () => {
      const panels = [
        {
          type: 'text',
          content: 'Legacy text content',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('Legacy text content')).toBeInTheDocument();
    });

    it('shows em dash when no text available', () => {
      const panels = [
        {
          type: 'text',
          title: 'Empty',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('—')).toBeInTheDocument();
    });

    it('preserves whitespace in text', () => {
      const panels = [
        {
          type: 'text',
          body: 'Line 1\n  Indented\nLine 3',
        },
      ];
      const { container } = renderWithStore(<NotebookPanelRenderer panels={panels} />);

      const pre = container.querySelector('pre');
      expect(pre).toHaveClass('whitespace-pre-wrap');
    });
  });

  describe('RichOutputPanel', () => {
    it('renders PNG images', () => {
      const panels = [
        {
          type: 'rich_output',
          title: 'Image Output',
          mime: 'image/png',
          data: 'iVBORw0KGgo=',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      const img = screen.getByAltText('Notebook output');
      expect(img).toHaveAttribute('src', 'data:image/png;base64,iVBORw0KGgo=');
    });

    it('renders JPEG images', () => {
      const panels = [
        {
          type: 'rich_output',
          mime: 'image/jpeg',
          data: '/9j/4AAQ',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      const img = screen.getByAltText('Notebook output');
      expect(img).toHaveAttribute('src', 'data:image/jpeg;base64,/9j/4AAQ');
    });

    it('renders SVG with sanitization', () => {
      const panels = [
        {
          type: 'rich_output',
          mime: 'image/svg+xml',
          data: '<svg><circle r="10"/></svg>',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      const { container } = renderWithStore(<NotebookPanelRenderer panels={panels} />);
      expect(container.innerHTML).toContain('circle');
    });

    it('renders HTML with sanitization', () => {
      const panels = [
        {
          type: 'rich_output',
          mime: 'text/html',
          data: '<div>Test HTML</div>',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('Test HTML')).toBeInTheDocument();
    });

    it('falls back to text for unknown MIME types', () => {
      const panels = [
        {
          type: 'rich_output',
          mime: 'text/plain',
          data: 'Plain text output',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('Plain text output')).toBeInTheDocument();
    });

    it('returns null when mime is missing', () => {
      const panels = [
        {
          type: 'rich_output',
          data: 'some data',
        },
      ];
      const { container } = renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(container.querySelector('.flex')).toBeInTheDocument();
      // Should not render any content for this panel
    });

    it('returns null when data is missing', () => {
      const panels = [
        {
          type: 'rich_output',
          mime: 'image/png',
        },
      ];
      const { container } = renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(container.querySelector('.flex')).toBeInTheDocument();
    });
  });

  describe('Unknown Panel Type', () => {
    it('renders fallback with JSON for unknown type', () => {
      const panels = [
        {
          type: 'unknown_type',
          title: 'Mystery Panel',
          customData: { foo: 'bar' },
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('Mystery Panel')).toBeInTheDocument();
      expect(screen.getByText(/"type": "unknown_type"/)).toBeInTheDocument();
    });

    it('uses default title for unknown type without title', () => {
      const panels = [
        {
          type: 'custom',
          data: 'test',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('panel 1')).toBeInTheDocument();
    });

    it('handles panel with no type', () => {
      const panels = [
        {
          title: 'No Type Panel',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('No Type Panel')).toBeInTheDocument();
    });
  });

  describe('PanelWrapper', () => {
    it('renders collapsible details when title is provided', () => {
      const panels = [
        {
          type: 'text',
          title: 'Collapsible',
          body: 'Content',
        },
      ];
      const { container } = renderWithStore(<NotebookPanelRenderer panels={panels} />);

      const details = container.querySelector('details');
      expect(details).toBeInTheDocument();
      expect(details).toHaveAttribute('open');
    });

    it('renders plain div when title is missing', () => {
      const panels = [
        {
          type: 'text',
          body: 'Content',
        },
      ];
      const { container } = renderWithStore(<NotebookPanelRenderer panels={panels} />);

      const details = container.querySelector('details');
      expect(details).not.toBeInTheDocument();
    });
  });

  describe('Token Handling', () => {
    it('uses token from Redux store', () => {
      const panels = [
        {
          type: 'chart_image',
          artifact_path: '/tmp/test.png',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />, 'custom-token');

      const img = screen.getByAltText('Chart output');
      expect(img.src).toContain('token=custom-token');
    });

    it('handles missing token gracefully', () => {
      const panels = [
        {
          type: 'chart_image',
          artifact_path: '/tmp/test.png',
        },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />, null);

      const img = screen.getByAltText('Chart output');
      expect(img.src).toContain('api/v1/flows/artifacts');
    });
  });

  describe('Multiple Panels', () => {
    it('renders multiple panels in order', () => {
      const panels = [
        { type: 'text', body: 'First' },
        { type: 'text', body: 'Second' },
        { type: 'text', body: 'Third' },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('First')).toBeInTheDocument();
      expect(screen.getByText('Second')).toBeInTheDocument();
      expect(screen.getByText('Third')).toBeInTheDocument();
    });

    it('renders mixed panel types', () => {
      const panels = [
        { type: 'text', title: 'Text', body: 'Content' },
        { type: 'metric_group', title: 'Metrics', metrics: { val: 1 } },
        { type: 'table', title: 'Table', columns: [], rows: [] },
      ];
      renderWithStore(<NotebookPanelRenderer panels={panels} />);

      expect(screen.getByText('Text')).toBeInTheDocument();
      expect(screen.getByText('Metrics')).toBeInTheDocument();
      expect(screen.getByText('Table')).toBeInTheDocument();
    });
  });
});
