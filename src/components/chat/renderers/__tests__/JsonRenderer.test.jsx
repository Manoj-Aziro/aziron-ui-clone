import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import JsonRenderer from '../JsonRenderer';

vi.mock('@json-render/react', () => ({
  JSONUIProvider: ({ children }) => <>{children}</>,
  Renderer: ({ spec, registry }) => {
    const renderNode = (nodeKey) => {
      const element = spec.elements[nodeKey];
      const Component = registry[element.type];
      const childNodes = Array.isArray(element.children)
        ? element.children.map((childKey) => renderNode(childKey))
        : [];

      return (
        <Component key={nodeKey} element={element}>
          {childNodes}
        </Component>
      );
    };

    return renderNode(spec.root);
  },
}));

describe('JsonRenderer', () => {
  it('renders known component types with existing registry behavior', () => {
    render(
      <JsonRenderer
        data={{
          root: 'root-1',
          elements: {
            'root-1': {
              type: 'root',
              props: { title: 'Summary' },
              children: ['text-1'],
            },
            'text-1': {
              type: 'text',
              props: { text: 'Hello world' },
            },
          },
        }}
      />
    );

    expect(screen.getByText('Summary')).toBeInTheDocument();
    expect(screen.getByText('Hello world')).toBeInTheDocument();
  });

  it('falls back gracefully for unknown component types', () => {
    render(
      <JsonRenderer
        data={{
          root: 'root-1',
          elements: {
            'root-1': {
              type: 'root',
              props: { title: 'Summary' },
              children: ['metric-1'],
            },
            'metric-1': {
              type: 'RevenueCard',
              props: {
                label: 'Revenue',
                value: '$12,000',
                description: 'Month to date',
              },
            },
          },
        }}
      />
    );

    expect(screen.getByText('Revenue')).toBeInTheDocument();
    expect(screen.getByText('$12,000')).toBeInTheDocument();
    expect(screen.getByText('Month to date')).toBeInTheDocument();
  });

  it('renders nested children inside fallback components', () => {
    render(
      <JsonRenderer
        data={{
          root: 'root-1',
          elements: {
            'root-1': {
              type: 'root',
              props: {},
              children: ['wrapper-1'],
            },
            'wrapper-1': {
              type: 'CustomSection',
              props: { title: 'Highlights' },
              children: ['text-1'],
            },
            'text-1': {
              type: 'text',
              props: { text: 'Nested content' },
            },
          },
        }}
      />
    );

    expect(screen.getByText('Highlights')).toBeInTheDocument();
    expect(screen.getByText('Nested content')).toBeInTheDocument();
  });

  it('renders structured objects in fallback components without crashing', () => {
    render(
      <JsonRenderer
        data={{
          root: 'root-1',
          elements: {
            'root-1': {
              type: 'root',
              props: {},
              children: ['custom-1'],
            },
            'custom-1': {
              type: 'CustomWidget',
              props: {
                title: 'Diagnostics',
                payload: { status: 'ok', count: 2 },
              },
            },
          },
        }}
      />
    );

    expect(screen.getByText('Diagnostics')).toBeInTheDocument();
    expect(screen.getByText(/"status": "ok"/)).toBeInTheDocument();
  });

  it('returns null for malformed payloads', () => {
    const { container } = render(<JsonRenderer data={null} />);

    expect(container.firstChild).toBeNull();
  });

  it('renders navbar brand and links from props', () => {
    render(
      <JsonRenderer
        data={{
          root: 'root-1',
          elements: {
            'root-1': {
              type: 'root',
              props: {},
              children: ['nav-1'],
            },
            'nav-1': {
              type: 'navbar',
              props: {
                brand: '✦ MyDashboard',
                links: [
                  { label: 'Home', href: '#' },
                  { label: 'Analytics', href: '#' },
                  { label: 'Reports', href: '#' },
                  { label: 'Settings', href: '#' },
                ],
              },
            },
          },
        }}
      />
    );

    expect(screen.getByText('✦ MyDashboard')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Analytics' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reports' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument();
  });

  it('renders supported chart component types', () => {
    render(
      <JsonRenderer
        data={{
          root: 'root-1',
          elements: {
            'root-1': {
              type: 'root',
              props: {},
              children: [
                'line-1',
                'bar-1',
                'area-1',
                'pie-1',
                'donut-1',
                'scatter-1',
                'radar-1',
                'composed-1',
                'chart-1',
              ],
            },
            'line-1': {
              type: 'linegraph',
              props: {
                data: [
                  { label: 'Jan', value: 10 },
                  { label: 'Feb', value: 18 },
                ],
              },
            },
            'bar-1': {
              type: 'barchart',
              props: {
                data: [
                  { label: 'Jan', value: 7 },
                  { label: 'Feb', value: 12 },
                ],
              },
            },
            'area-1': {
              type: 'areachart',
              props: {
                data: [
                  { label: 'Jan', value: 3 },
                  { label: 'Feb', value: 9 },
                ],
              },
            },
            'pie-1': {
              type: 'piechart',
              props: {
                data: [
                  { name: 'A', value: 30 },
                  { name: 'B', value: 70 },
                ],
              },
            },
            'donut-1': {
              type: 'donutchart',
              props: {
                data: [
                  { name: 'A', value: 20 },
                  { name: 'B', value: 80 },
                ],
              },
            },
            'scatter-1': {
              type: 'scatterchart',
              props: {
                points: [
                  { x: 1, y: 2 },
                  { x: 2, y: 5 },
                ],
              },
            },
            'radar-1': {
              type: 'radarchart',
              props: {
                data: [
                  { label: 'Ops', score: 80 },
                  { label: 'UX', score: 65 },
                ],
                yKeys: ['score'],
              },
            },
            'composed-1': {
              type: 'composedchart',
              props: {
                data: [
                  { label: 'Jan', revenue: 100, margin: 24 },
                  { label: 'Feb', revenue: 140, margin: 28 },
                ],
                yKeys: ['revenue', 'margin'],
              },
            },
            'chart-1': {
              type: 'chart',
              props: {
                data: [
                  { label: 'Jan', value: 5 },
                  { label: 'Feb', value: 15 },
                ],
              },
            },
          },
        }}
      />
    );

    expect(screen.getAllByTestId('chart-linegraph').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId('chart-barchart')).toBeInTheDocument();
    expect(screen.getByTestId('chart-areachart')).toBeInTheDocument();
    expect(screen.getByTestId('chart-piechart')).toBeInTheDocument();
    expect(screen.getByTestId('chart-donutchart')).toBeInTheDocument();
    expect(screen.getByTestId('chart-scatterchart')).toBeInTheDocument();
    expect(screen.getByTestId('chart-radarchart')).toBeInTheDocument();
    expect(screen.getByTestId('chart-composedchart')).toBeInTheDocument();
  });

  it('renders table bodies dynamically for keyed and simple rows', () => {
    render(
      <JsonRenderer
        data={{
          root: 'root-1',
          elements: {
            'root-1': {
              type: 'root',
              props: {},
              children: ['products-table', 'simple-table'],
            },
            'products-table': {
              type: 'table',
              props: {
                columns: [
                  { key: 'name', label: 'Product' },
                  { key: 'sales', label: 'Sales' },
                  { key: 'revenue', label: 'Revenue' },
                  { key: 'status', label: 'Status' },
                ],
                rows: [
                  {
                    name: 'Pro Plan',
                    sales: 320,
                    revenue: '$16,000',
                    status: 'Active',
                  },
                  {
                    name: 'Starter Kit',
                    sales: 215,
                    revenue: '$4,300',
                    status: 'Active',
                  },
                ],
              },
            },
            'simple-table': {
              type: 'table',
              props: {
                rows: ['Alpha', 'Beta'],
              },
            },
          },
        }}
      />
    );

    expect(screen.getByText('Product')).toBeInTheDocument();
    expect(screen.getByText('Pro Plan')).toBeInTheDocument();
    expect(screen.getByText('$16,000')).toBeInTheDocument();
    expect(screen.getAllByText('Active').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('Beta')).toBeInTheDocument();
  });
});
