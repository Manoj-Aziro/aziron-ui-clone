import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  CoverageDistribution,
  CoverageRiskBanner,
  CoverageSymbolMap,
  normalizeAreas,
} from '../CoverageViews';

const RETAINED_ONLY_DATA = {
  diff_coverage: 0,
  diff_coverage_source: 'none',
  changed_files: 25,
  changed_files_measured: 0,
  changed_files_covered: 0,
  coverage_rows: 0,
  has_retained: true,
  retained_files: 1,
  areas: [
    {
      area: 'src/services/invoiceApiService.js',
      lines_pct: 32.5,
      branch_pct: 56.0,
      changed: true,
      retained: true,
      retained_from_run: '2e952c20-1111-2222-3333-444444444444',
      retained_at: '2026-06-22T09:01:00Z',
    },
  ],
};

describe('CoverageViews', () => {
  it('does not present retained coverage as this-run coverage before pod execution posts rows', () => {
    const changedAreas = normalizeAreas(RETAINED_ONLY_DATA.areas);
    const { container } = render(
      <CoverageRiskBanner data={RETAINED_ONLY_DATA} changedAreas={changedAreas} />
    );

    expect(container).toHaveTextContent('Coverage pending');
    expect(container).toHaveTextContent('diff coverage n/a this run');
    expect(container).toHaveTextContent('0 measured this run');
    expect(container).toHaveTextContent('1 retained historical');
    expect(container).toHaveTextContent('n/a');
    expect(container).not.toHaveTextContent('32.5%');
  });

  it('excludes retained rows from the measured distribution', () => {
    const rows = normalizeAreas(RETAINED_ONLY_DATA.areas);
    const { container } = render(
      <CoverageDistribution rows={rows} coverageRows={0} distribution={null} />
    );

    expect(container).toHaveTextContent('0 measured files');
    expect(container).toHaveTextContent('No measured files in this run yet.');
    expect(container).not.toHaveTextContent('Top:');
    expect(container).not.toHaveTextContent('32.5%');
  });
});

describe('CoverageSymbolMap — covering tests deduped by file', () => {
  // A symbol covered through many it() blocks of the SAME file (run b19bc26a: fenceLanguage.js →
  // 25× AgentChatSidebar.render.test.jsx). The expanded list must show the file ONCE with a case
  // count, not the path repeated per case.
  const SYMBOL_DATA = {
    symbols_total: 1,
    symbol_test_cap: 25,
    symbols: [
      {
        symbol_ref: 'src/components/chat/renderers/utils/fenceLanguage.js',
        changed: true,
        test_count: 4976,
        tests: Array.from({ length: 25 }, (_, i) => ({
          test_id: `src/components/agent/__tests__/AgentChatSidebar.render.test.jsx::case ${i}`,
          test_file: 'src/components/agent/__tests__/AgentChatSidebar.render.test.jsx',
          confidence: 'high',
          coverage_type: 'ut',
        })),
      },
    ],
  };

  it('collapses 25 same-file cases into one row with a case count', () => {
    const { container, getByText, getAllByText } = render(<CoverageSymbolMap data={SYMBOL_DATA} />);
    fireEvent.click(container.querySelector('button[aria-expanded]'));
    // The test file path appears exactly once in the expanded list (not 25 times).
    expect(getAllByText('AgentChatSidebar.render.test.jsx')).toHaveLength(1);
    // Its case count is surfaced, and the remainder is described in cases (not "tests").
    expect(getByText('25 cases')).toBeTruthy();
    expect(container).toHaveTextContent('1 file shown');
    expect(container).toHaveTextContent('more linked cases');
  });

  it('shows distinct files separately when a symbol is covered by several', () => {
    const data = {
      symbols_total: 1,
      symbol_test_cap: 25,
      symbols: [
        {
          symbol_ref: 'src/x.js',
          changed: true,
          test_count: 3,
          tests: [
            {
              test_id: 'a/Foo.test.jsx::one',
              test_file: 'a/Foo.test.jsx',
              confidence: 'high',
              coverage_type: 'ut',
            },
            {
              test_id: 'a/Foo.test.jsx::two',
              test_file: 'a/Foo.test.jsx',
              confidence: 'medium',
              coverage_type: 'ut',
            },
            {
              test_id: 'b/Bar.test.jsx::three',
              test_file: 'b/Bar.test.jsx',
              confidence: 'low',
              coverage_type: 'e2e',
            },
          ],
        },
      ],
    };
    const { container, getAllByText, getByText } = render(<CoverageSymbolMap data={data} />);
    fireEvent.click(container.querySelector('button[aria-expanded]'));
    expect(getAllByText('Foo.test.jsx')).toHaveLength(1);
    expect(getAllByText('Bar.test.jsx')).toHaveLength(1);
    expect(getByText('2 cases')).toBeTruthy(); // Foo has 2; Bar has 1 (no badge)
    // not truncated (3 ≤ cap) → no remainder line
    expect(container).not.toHaveTextContent('more linked cases');
  });
});
