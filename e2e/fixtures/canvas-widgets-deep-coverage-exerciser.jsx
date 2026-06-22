/* global DOMRect, Element, Event, HTMLInputElement, InputEvent, MouseEvent */
/* global ResizeObserver, document, requestAnimationFrame, window */

import React from 'react';
import { createRoot } from 'react-dom/client';

import DataTableWidget from '/src/components/canvas/widgets/DataTableWidget.jsx';
import GaugeWidget from '/src/components/canvas/widgets/GaugeWidget.jsx';
import HeatmapWidget from '/src/components/canvas/widgets/HeatmapWidget.jsx';
import KpiWidget from '/src/components/canvas/widgets/KpiWidget.jsx';
import RadarWidget from '/src/components/canvas/widgets/RadarWidget.jsx';
import SankeyWidget from '/src/components/canvas/widgets/SankeyWidget.jsx';
import ScatterWidget from '/src/components/canvas/widgets/ScatterWidget.jsx';
import SegmentedWidget from '/src/components/canvas/widgets/SegmentedWidget.jsx';
import TabsWidget from '/src/components/canvas/widgets/TabsWidget.jsx';
import TreemapWidget from '/src/components/canvas/widgets/TreemapWidget.jsx';
import { centroidFor } from '/src/components/canvas/regionCentroids.js';
import { applyRegionFilter } from '/src/components/canvas/regionFilter.js';

const waitForFrame = () =>
  new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });

const sampleTableRows = Array.from({ length: 9 }, (_, index) => ({
  name: `Account ${index}`,
  amount: index % 2 === 0 ? 1200 + index : String(index + 1),
  margin: index * 3.25,
  empty: index === 0 ? '' : null,
  active: index % 2 === 0,
  region: index % 2 === 0 ? 'NA' : 'EU',
}));

const heatmapRows = [
  ...Array.from({ length: 10 }, (_, index) => ({
    x: `week-${index}`,
    y: 'North',
    value: index * 4,
  })),
  ...Array.from({ length: 18 }, (_, index) => ({
    x: 'week-many-y',
    y: `team-${index}`,
    value: index,
  })),
  null,
  { x: null, y: 'South', value: 2 },
  { x: 'invalid', y: 'South', value: 'bad' },
];

const tinyTreemapRows = Array.from({ length: 80 }, (_, index) => ({
  name: `tiny-${index}`,
  value: 1,
}));

const noisyRadarRows = [
  null,
  'bad-row',
  { value: 5 },
  { axis: 'Speed', current: 42, target: 50 },
  { axis: 'Quality', current: 35, target: 45 },
  { axis: 'Coverage', current: 'bad', target: 40 },
  { axis: 'Speed', current: 48, target: 52 },
];

const widgetCases = [
  {
    id: 'kpi-rich',
    type: 'kpi',
    element: (
      <KpiWidget
        widget={{
          title: 'Coverage KPIs',
          config: { unit: '$', valueKey: 'amount' },
        }}
        rows={[
          { label: 'Revenue', amount: 1234567, delta: 12, spark: [1, 'x', 5, 9] },
          { label: 'Churn', amount: 42, delta: -3, spark: [4] },
          { amount: 'N/A', delta: 'oops', spark: 'bad' },
        ]}
      />
    ),
  },
  {
    id: 'kpi-items',
    type: 'kpi',
    element: (
      <KpiWidget
        widget={{
          config: {
            items: [
              { labelKey: 'metric', valueKey: 'usd', unit: '$' },
              { label: 'Rate', valueKey: 'rate', unit: '%' },
              { label: 'Weight', valueKey: 'weight', unit: 'kg' },
              { label: 'Missing', valueKey: 'missing' },
            ],
          },
        }}
        rows={[
          { metric: 'Bookings', usd: 100 },
          { rate: 91 },
          { weight: 12000 },
          {},
        ]}
      />
    ),
  },
  {
    id: 'kpi-empty',
    type: 'kpi',
    element: <KpiWidget widget={{ title: 'Empty KPIs' }} rows={[{ value: null }, { value: '' }]} />,
  },
  {
    id: 'gauge-threshold',
    type: 'gauge',
    element: (
      <GaugeWidget
        widget={{
          config: {
            valueKey: 'score',
            min: 0,
            max: 100,
            unit: '%',
            thresholds: [
              { value: 20, color: '#00ff00' },
              { value: 50, color: '#0000ff' },
              { value: 90, color: '#ff0000' },
              null,
              { value: 'bad', color: '#abcabc' },
              { value: 30 },
            ],
          },
        }}
        rows={[{ score: 65 }]}
      />
    ),
  },
  {
    id: 'gauge-min',
    type: 'gauge',
    element: <GaugeWidget widget={{ config: { min: 5, max: 5 } }} rows={[{ value: 5 }]} />,
  },
  {
    id: 'gauge-empty',
    type: 'gauge',
    element: <GaugeWidget widget={{ config: { valueKey: 'score' } }} rows={[{ value: 'bad' }]} />,
  },
  {
    id: 'segmented-config',
    type: 'segmented',
    element: (
      <SegmentedWidget
        widget={{ title: 'Region Filter', config: { options: ['East', 'West', 2] } }}
        rows={[]}
        selected="East"
        onSelectRegion={(value) => window.__canvasWidgetSelections.push(value)}
      />
    ),
  },
  {
    id: 'segmented-derived',
    type: 'segmented',
    element: (
      <SegmentedWidget
        widget={{ config: { filterKey: 'region' } }}
        rows={[
          { region: 'North' },
          { region: 'South' },
          { region: 'North' },
          { region: null },
          undefined,
        ]}
        selected=""
        onSelectRegion={(value) => window.__canvasWidgetSelections.push(value)}
      />
    ),
  },
  {
    id: 'segmented-empty',
    type: 'segmented',
    element: <SegmentedWidget widget={{ config: { options: [] } }} rows={[]} selected={null} />,
  },
  {
    id: 'table-rich',
    type: 'table',
    element: (
      <DataTableWidget
        widget={{
          config: {
            searchable: true,
            sortable: true,
            pageSize: 2,
            columns: [
              { key: 'name', label: 'Name' },
              { key: 'amount', label: 'Amount', format: '$' },
              { key: 'margin', label: 'Margin', format: '%' },
              { key: 'empty', label: 'Blank' },
              { key: 'active', label: 'Active' },
            ],
          },
        }}
        rows={sampleTableRows}
      />
    ),
  },
  {
    id: 'table-derived',
    type: 'table',
    element: <DataTableWidget widget={{ config: {} }} rows={[{ z: 10, name: 'Derived' }]} />,
  },
  {
    id: 'table-empty',
    type: 'table',
    element: <DataTableWidget widget={{ data: [] }} rows={null} />,
  },
  {
    id: 'tabs-rich',
    type: 'tabs',
    element: (
      <TabsWidget
        widget={{
          config: {
            tabs: [
              {
                label: 'Bars',
                type: 'bar',
                xKey: 'name',
                yKeys: ['sales', 'profit'],
                data: [
                  { name: 'Q1', sales: 10, profit: 3 },
                  { name: 'Q2', sales: 18, profit: 5 },
                ],
              },
              {
                label: 'Line',
                type: 'line',
                xKey: 'name',
                yKeys: ['sales'],
                data: [
                  { name: 'Q1', sales: 10 },
                  { name: 'Q2', sales: 18 },
                ],
              },
              {
                label: 'Area',
                type: 'area',
                xKey: 'name',
                yKeys: ['sales'],
                data: [
                  { name: 'Q1', sales: 10 },
                  { name: 'Q2', sales: 18 },
                ],
              },
              {
                label: 'Grid',
                type: 'table',
                columns: ['name', 'sales'],
                data: [{ name: 'tab-row', sales: 22 }],
              },
              { type: 'table', data: [{}] },
            ],
          },
        }}
        rows={[]}
      />
    ),
  },
  {
    id: 'tabs-empty',
    type: 'tabs',
    element: <TabsWidget widget={{ config: { tabs: [null, false, 0] } }} rows={[]} />,
  },
  {
    id: 'scatter-grouped',
    type: 'scatter',
    element: (
      <ScatterWidget
        widget={{ config: { xKey: 'x', yKey: 'y', sizeKey: 'magnitude', groupKey: 'segment' } }}
        rows={[
          { x: 1, y: 2, magnitude: 0, segment: 'A' },
          { x: 2, y: 4, magnitude: 80, segment: 'B' },
          { x: 3, y: 6, magnitude: 'bad', segment: 'A' },
          { x: 'bad', y: 9, magnitude: 10, segment: 'C' },
        ]}
      />
    ),
  },
  {
    id: 'scatter-default-radius',
    type: 'scatter',
    element: (
      <ScatterWidget
        widget={{ data: [{ x: 10, y: 20 }, { x: 30, y: 40 }] }}
        rows={undefined}
      />
    ),
  },
  {
    id: 'scatter-empty',
    type: 'scatter',
    element: <ScatterWidget widget={{ config: {} }} rows={[{ x: 'bad', y: 'also-bad' }]} />,
  },
  {
    id: 'heatmap-rich',
    type: 'heatmap',
    element: <HeatmapWidget widget={{ config: {} }} rows={heatmapRows} />,
  },
  {
    id: 'heatmap-equal',
    type: 'heatmap',
    element: (
      <HeatmapWidget
        widget={{ config: { xKey: 'day', yKey: 'metric', valueKey: 'amount' } }}
        rows={[
          { day: 'Mon', metric: 'CPU', amount: 7 },
          { day: 'Tue', metric: 'CPU', amount: 7 },
        ]}
      />
    ),
  },
  {
    id: 'heatmap-empty',
    type: 'heatmap',
    element: <HeatmapWidget widget={{}} rows={[null, { x: null, y: 'A', value: 1 }]} />,
  },
  {
    id: 'treemap-rich',
    type: 'treemap',
    element: (
      <TreemapWidget
        widget={{ config: { groupKey: 'group' } }}
        rows={[
          { name: 'Dominant', value: 5000, group: 'Enterprise' },
          { name: 'Mid', value: 250, group: 'Enterprise' },
          { name: 'NoGroup', value: 100 },
          { name: 'Drop', value: 0, group: 'Other' },
          { name: null, value: 20, group: 'Other' },
        ]}
      />
    ),
  },
  {
    id: 'treemap-tiny',
    type: 'treemap',
    element: <TreemapWidget widget={{ config: {} }} rows={tinyTreemapRows} />,
  },
  {
    id: 'treemap-empty',
    type: 'treemap',
    element: <TreemapWidget widget={{}} rows={[{ name: 'bad', value: -1 }, null]} />,
  },
  {
    id: 'radar-rich',
    type: 'radar',
    element: <RadarWidget widget={{ config: { seriesKeys: ['current', '', null, 'target'] } }} rows={noisyRadarRows} />,
  },
  {
    id: 'radar-auto',
    type: 'radar',
    element: (
      <RadarWidget
        widget={{ config: {} }}
        rows={[
          { axis: 'A', score: 0 },
          { axis: 'B', score: 0 },
          { axis: 'C', score: 0 },
        ]}
      />
    ),
  },
  {
    id: 'radar-empty',
    type: 'radar',
    element: (
      <RadarWidget
        widget={{ config: {} }}
        rows={[
          { axis: 'A', label: 'x' },
          { axis: 'B', label: 'y' },
          { axis: 'C', label: 'z' },
        ]}
      />
    ),
  },
  {
    id: 'sankey-rich',
    type: 'sankey',
    element: (
      <SankeyWidget
        widget={{ config: { sourceKey: 'from', targetKey: 'to', valueKey: 'amount' } }}
        rows={[
          { from: 'Lead', to: 'Qualified', amount: 10 },
          { from: 'Qualified', to: 'Won', amount: 4 },
          { from: 'Qualified', to: 'Lost', amount: 3 },
          { from: 1, to: 2, amount: 1 },
        ]}
      />
    ),
  },
  {
    id: 'sankey-empty',
    type: 'sankey',
    element: (
      <SankeyWidget
        widget={{}}
        rows={[
          null,
          { source: null, target: 'B', value: 4 },
          { source: 'A', target: null, value: 4 },
          { source: 'A', target: 'A', value: 4 },
          { source: 'A', target: 'B', value: 0 },
          { source: 'A', target: 'B', value: 'bad' },
        ]}
      />
    ),
  },
];

class CoverageBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    window.__canvasWidgetErrors.push(String(error?.message || error));
  }

  render() {
    if (this.state.error) {
      return <div data-widget-error>{String(this.state.error?.message || this.state.error)}</div>;
    }
    return this.props.children;
  }
}

function CanvasWidgetHarness() {
  return (
    <div
      data-canvas-widget-harness
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(2, minmax(420px, 1fr))',
        gap: 20,
        width: 980,
        padding: 16,
      }}
    >
      {widgetCases.map((testCase) => (
        <section
          key={testCase.id}
          data-widget-case={testCase.id}
          data-widget-type={testCase.type}
          style={{ minHeight: 180, minWidth: 420 }}
        >
          <CoverageBoundary>{testCase.element}</CoverageBoundary>
        </section>
      ))}
    </div>
  );
}

function installBrowserStubs() {
  window.__canvasWidgetErrors = [];
  window.__canvasWidgetSelections = [];

  const originalResizeObserver = window.ResizeObserver || ResizeObserver;
  window.__canvasWidgetOriginalResizeObserver ??= originalResizeObserver;
  window.ResizeObserver = class {
    constructor(callback) {
      this.callback = callback;
    }

    observe(target) {
      this.callback([
        {
          target,
          contentRect: { width: 640, height: 260 },
          contentBoxSize: [{ inlineSize: 640, blockSize: 260 }],
          borderBoxSize: [{ inlineSize: 640, blockSize: 260 }],
        },
      ]);
    }

    unobserve() {}

    disconnect() {}
  };

  if (!window.__canvasWidgetRectStubbed) {
    window.__canvasWidgetRectStubbed = true;
    const originalGetBoundingClientRect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function getCoverageRect() {
      const rect = originalGetBoundingClientRect.call(this);
      if (rect.width || rect.height) return rect;
      if (this.closest?.('[data-widget-case]')) {
        return new DOMRect(0, 0, 640, 260);
      }
      return rect;
    };
  }

  window.addEventListener('error', (event) => {
    window.__canvasWidgetErrors.push(String(event.error?.message || event.message || event));
  });
  window.addEventListener('unhandledrejection', (event) => {
    window.__canvasWidgetErrors.push(String(event.reason?.message || event.reason || event));
  });
}

function clickElement(element) {
  if (!element) return false;
  element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return true;
}

function setInputValue(input, value) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (setter) setter.call(input, value);
  else input.value = value;
  const InputEventCtor = window.InputEvent || InputEvent || Event;
  input.dispatchEvent(new InputEventCtor('input', { bubbles: true, inputType: 'insertText' }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

async function exerciseInteractions(summary) {
  const table = document.querySelector('[data-widget-case="table-rich"]');
  const search = table?.querySelector('input[type="search"]');
  if (search) {
    setInputValue(search, 'Account 1');
    summary.interactions += 1;
    await waitForFrame();
    setInputValue(search, '');
    summary.interactions += 1;
  }

  for (const label of ['Name', 'Name', 'Amount']) {
    const header = Array.from(table?.querySelectorAll('th') || []).find(
      (node) => node.textContent?.trim() === label
    );
    if (clickElement(header)) summary.interactions += 1;
    await waitForFrame();
  }

  for (const label of ['Next', 'Next', 'Prev']) {
    const button = Array.from(table?.querySelectorAll('button') || []).find(
      (node) => node.textContent?.trim() === label
    );
    if (clickElement(button)) summary.interactions += 1;
    await waitForFrame();
  }

  const segmented = document.querySelector('[data-widget-case="segmented-config"]');
  for (const label of ['West', 'All']) {
    const button = Array.from(segmented?.querySelectorAll('button') || []).find(
      (node) => node.textContent?.trim() === label
    );
    if (clickElement(button)) summary.interactions += 1;
    await waitForFrame();
  }

  const tabs = document.querySelector('[data-widget-case="tabs-rich"]');
  for (const label of ['Line', 'Area', 'Grid', 'Tab 5', 'Bars']) {
    const tab = Array.from(tabs?.querySelectorAll('[role="tab"]') || []).find(
      (node) => node.textContent?.trim() === label
    );
    if (clickElement(tab)) summary.interactions += 1;
    await waitForFrame();
  }
}

function exerciseUtilities() {
  const rows = [
    { region: 'NA', code: 1, value: 1 },
    { region: 'EU', code: 2, value: 2 },
    { region: 'NA', code: 3, value: 3 },
  ];
  const emptyRows = [];
  const numericRows = [
    { code: 1, value: 'one' },
    { code: 2, value: 'two' },
  ];
  const filters = [
    applyRegionFilter(rows, null, 'NA') === rows,
    applyRegionFilter(rows, '', 'NA') === rows,
    applyRegionFilter(rows, 'region', null) === rows,
    applyRegionFilter(emptyRows, 'region', 'NA') === emptyRows,
    applyRegionFilter(undefined, 'region', 'NA') === undefined,
    applyRegionFilter(rows, 'missing', 'NA') === rows,
    applyRegionFilter(rows, 'region', 'NA').length === 2,
    applyRegionFilter(numericRows, 'code', '1').length === 1,
    applyRegionFilter([null, { region: 'NA' }], 'region', 'NA').length === 2,
  ];

  const centroidInputs = [
    'North America',
    'north-america',
    'U.S.A.',
    'emea',
    'middle east',
    'apac',
    'japan',
    '---',
    null,
    123,
    'Atlantis',
  ];
  const centroids = centroidInputs.map((input) => centroidFor(input));

  return {
    regionFilters: filters.filter(Boolean).length,
    centroids: centroids.filter((point) => point === null || Array.isArray(point)).length,
    knownCentroids: centroids.filter(Array.isArray).length,
  };
}

function collectSummary(summary) {
  const cases = Array.from(document.querySelectorAll('[data-widget-case]'));
  const types = Array.from(new Set(cases.map((node) => node.getAttribute('data-widget-type'))));
  return {
    ...summary,
    widgets: {
      rendered: cases.length,
      types,
      svgCount: document.querySelectorAll('[data-widget-case] svg').length,
      tableCount: document.querySelectorAll('[data-widget-case] table').length,
      emptyStates: Array.from(document.querySelectorAll('[data-widget-case]')).filter((node) =>
        node.textContent?.includes('No data')
      ).length,
      buttons: document.querySelectorAll('[data-widget-case] button').length,
      titles: document.querySelectorAll('[data-widget-case] title').length,
    },
    selections: window.__canvasWidgetSelections.slice(),
    utilities: exerciseUtilities(),
    errors: window.__canvasWidgetErrors.slice(),
  };
}

export async function exerciseCanvasWidgetsDeepCoverage() {
  installBrowserStubs();

  const existing = document.getElementById('canvas-widget-coverage-root');
  if (existing) existing.remove();

  const host = document.createElement('div');
  host.id = 'canvas-widget-coverage-root';
  document.body.appendChild(host);

  const summary = {
    interactions: 0,
  };

  const root = createRoot(host);
  root.render(<CanvasWidgetHarness />);
  await waitForFrame();
  await exerciseInteractions(summary);
  await waitForFrame();

  return collectSummary(summary);
}
