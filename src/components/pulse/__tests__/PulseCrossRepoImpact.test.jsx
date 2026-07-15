import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import PulseCrossRepoImpact from '../PulseCrossRepoImpact';
import crossRepo from '@/pages/Pulse/__tests__/fixtures/crossRepoReview.json';
import pr686 from '@/pages/Pulse/__tests__/fixtures/pr686Review.json';

describe('PulseCrossRepoImpact', () => {
  // ── (b) graph + list layout derived from findings.cross_repo (issue #815) ──
  it('renders the graph+list layout with one connected repo per consumer, sorted by risk', () => {
    const { container } = render(<PulseCrossRepoImpact output={crossRepo} sessionActive={false} />);

    // header: title + real repo-dep count pill, no legacy tab strip
    expect(screen.getByText('Cross-repo blast radius')).toBeInTheDocument();
    expect(screen.getByText('2 repo deps')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'All repos' })).not.toBeInTheDocument();

    // list rail: risk-sorted rows with real payload facts
    expect(screen.getByText(/connected repos/)).toBeInTheDocument();
    const rows = screen.getAllByTestId('cross-repo-repo-row');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('aziron-server');
    expect(rows[0].textContent).toContain('high');
    expect(rows[0].textContent).toContain('7 tests');
    expect(rows[0].textContent).toContain('2 call-sites');
    expect(rows[1].textContent).toContain('aziron-mcp');
    expect(rows[1].textContent).toContain('med');
    expect(rows[1].textContent).toContain('3 tests');

    // fan graph: one typed edge per connected repo
    const edges = container.querySelectorAll('[data-testid="cross-repo-flow-edge"]');
    expect(edges).toHaveLength(2);
    expect(edges[0].getAttribute('data-via')).toBe('sdk');
    expect(edges[1].getAttribute('data-via')).toBe('sdk');

    // source node carries the real changed repo + PR number from the payload
    const graphSvg = screen.getByRole('img', { name: /cross-repo blast radius graph/i });
    expect(graphSvg.textContent).toContain('aziron-ui');
    expect(graphSvg.textContent).toContain('#692');

    // legend only shows dependency types actually present
    expect(screen.getAllByText('SDK call').length).toBeGreaterThan(0);
    expect(screen.queryByText('shared trace')).not.toBeInTheDocument();
  });

  it('syncs hover and click between the list rows and the graph nodes/edges', () => {
    const { container } = render(<PulseCrossRepoImpact output={crossRepo} sessionActive={false} />);
    const rows = screen.getAllByTestId('cross-repo-repo-row');
    const nodes = container.querySelectorAll('[data-testid="cross-repo-repo-node"]');
    expect(nodes).toHaveLength(2);
    expect(
      container.querySelector('[data-testid="cross-repo-repo-node"][data-active="true"]')
    ).toBeNull();

    // row hover → node + edge light up
    fireEvent.mouseEnter(rows[0]);
    const activeNode = container.querySelector(
      '[data-testid="cross-repo-repo-node"][data-active="true"]'
    );
    expect(activeNode).toBeTruthy();
    expect(activeNode.textContent).toContain('aziron-server');
    expect(
      container.querySelector('[data-testid="cross-repo-flow-edge"][stroke-width="3.2"]')
    ).toBeTruthy();
    fireEvent.mouseLeave(rows[0]);
    expect(
      container.querySelector('[data-testid="cross-repo-repo-node"][data-active="true"]')
    ).toBeNull();

    // node hover → its list row highlights (reverse sync)
    fireEvent.mouseEnter(nodes[1]);
    expect(rows[1].className).toContain('bg-violet-500/5');
    fireEvent.mouseLeave(nodes[1]);

    // click pins the selection
    fireEvent.click(rows[1]);
    expect(rows[1]).toHaveAttribute('aria-pressed', 'true');
    expect(
      container.querySelector('[data-testid="cross-repo-repo-node"][data-active="true"]')
        .textContent
    ).toContain('aziron-mcp');
    fireEvent.click(rows[1]);
    expect(rows[1]).toHaveAttribute('aria-pressed', 'false');
  });

  // ── (c) honest single-repo degrade for a payload without cross_repo consumers ──
  it('degrades to the honest single-repo view with NO synthetic repo strings (pr686)', () => {
    const { container } = render(<PulseCrossRepoImpact output={pr686} sessionActive={false} />);

    // honest single-repo radius renders; no lane tabs, no consumer repos
    expect(
      screen.getByRole('img', { name: /single-repo blast radius graph/i })
    ).toBeInTheDocument();
    expect(screen.getByText('Blast radius')).toBeInTheDocument();
    expect(screen.getByText(/in-repo impact graph/i)).toBeInTheDocument();
    expect(screen.getByText(/Single-repo change/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'All repos' })).not.toBeInTheDocument();

    const graphSvg = screen.getByRole('img', { name: /single-repo blast radius graph/i });
    expect(graphSvg.getAttribute('viewBox')).toBe('0 -32 760 472');
    expect(within(graphSvg).getByText('AZ')).toBeInTheDocument();
    expect(within(graphSvg).getByText('projectCode.js')).toBeInTheDocument();

    // FABRICATION BLOCKLIST: synthetic consumer repos never appear
    const dom = container.textContent || '';
    for (const banned of [
      'aziron-server',
      'aziron-mcp',
      'ProjectsHandler',
      'downstream call-sites',
    ]) {
      expect(dom).not.toContain(banned);
    }
  });

  it('keeps a visible selected treatment on the focused single-repo node', () => {
    render(<PulseCrossRepoImpact output={pr686} sessionActive={false} />);

    const graphSvg = screen.getByRole('img', { name: /single-repo blast radius graph/i });
    const firstNode = within(graphSvg).getByText('projectCode.js').closest('g');
    const nextNode = within(graphSvg).getByText('Projects.jsx').closest('g');

    expect(firstNode).toHaveAttribute('data-selected', 'true');
    expect(firstNode.querySelector('circle[stroke-width="3.5"]')).toBeTruthy();

    fireEvent.focus(nextNode);

    expect(firstNode).not.toHaveAttribute('data-selected');
    expect(nextNode).toHaveAttribute('data-selected', 'true');
    expect(nextNode.querySelector('circle[stroke-width="3.5"]')).toBeTruthy();
  });

  it('adds headroom above the top blast-radius label', () => {
    render(
      <PulseCrossRepoImpact
        output={{
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          findings: {
            comments: [
              {
                path: 'src/components/pulse/dashboard/PulseDashboardHeader.jsx',
                severity: 'high',
                body: 'Refresh coverage finding',
              },
            ],
          },
        }}
        sessionActive={false}
      />
    );

    const graphSvg = screen.getByRole('img', { name: /single-repo blast radius graph/i });
    const label = within(graphSvg).getByText('PulseDashboardHeader.jsx');
    const findingCount = within(graphSvg).getByText('1');

    expect(
      Number(findingCount.getAttribute('y')) - Number(label.getAttribute('y'))
    ).toBeGreaterThanOrEqual(20);
    expect(graphSvg.getAttribute('viewBox')).toBe('0 -32 760 472');
  });

  it('also degrades to single-repo when cross_repo_impacts is an empty array', () => {
    const emptyImpacts = {
      ...pr686,
      findings: {
        ...pr686.findings,
        cross_repo: {
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          index_status: 'indexed',
          max_depth: 3,
          changed_symbols: [
            {
              name: 'generateProjectCode',
              file: 'src/pages/invoice/shared/projectCode.js',
              kind: 'function',
            },
          ],
          served_routes: [],
          cross_repo_impacts: [],
          unlinked_dependencies: [],
        },
      },
    };
    const { container } = render(
      <PulseCrossRepoImpact output={emptyImpacts} sessionActive={false} />
    );
    expect(
      screen.getByRole('img', { name: /single-repo blast radius graph/i })
    ).toBeInTheDocument();
    expect(screen.getByText('Blast radius')).toBeInTheDocument();
    expect(screen.getByText('Pulse only')).toBeInTheDocument();
    expect(screen.getByText(/Single-repo change/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'All repos' })).not.toBeInTheDocument();
    const graphSvg = screen.getByRole('img', { name: /single-repo blast radius graph/i });
    expect(graphSvg.getAttribute('viewBox')).toBe('0 -32 760 472');
    expect(within(graphSvg).getByText('generateProjectCode')).toBeInTheDocument();
    expect(container.textContent || '').not.toContain('downstream call-sites');
  });

  it('renders an explicit correlated PR-set graph when shared-trace related PRs are present', () => {
    const correlated = {
      ...pr686,
      findings: {
        ...pr686.findings,
        cross_repo: {
          repo_full_name: 'MsysTechnologiesllc/aziron-canvas',
          index_status: 'correlated_pr_set',
          max_depth: 0,
          changed_symbols: [],
          served_routes: [],
          cross_repo_impacts: [],
          unlinked_dependencies: [],
          correlation: {
            kind: 'shared_trace',
            trace_id: 'pulse-multi-repo-review-demo-20260622',
            source: 'github_open_prs',
          },
          related_prs: [
            {
              repo_full_name: 'MsysTechnologiesllc/aziron-canvas',
              pr_number: 1,
              title: '[codex] Add multi-repo review demo manifest',
              current: true,
            },
            {
              repo_full_name: 'MsysTechnologiesllc/Aziron',
              pr_number: 375,
              pr_url: 'https://github.com/MsysTechnologiesllc/Aziron/pull/375',
              title: '[codex] Add multi-repo review demo manifest',
            },
            {
              repo_full_name: 'MsysTechnologiesllc/aziron-ui',
              pr_number: 694,
              title: '[codex] Add multi-repo review demo manifest',
            },
            {
              repo_full_name: 'MsysTechnologiesllc/aziron-pulse',
              pr_number: 14,
              title: '[codex] Add multi-repo review demo manifest',
            },
          ],
        },
      },
    };

    const { container } = render(
      <PulseCrossRepoImpact output={correlated} sessionActive={false} />
    );

    expect(screen.getByText('Cross-repo blast radius')).toBeInTheDocument();
    expect(screen.getByText('PR set')).toBeInTheDocument();
    expect(screen.getByText(/pulse-multi-repo-review-demo-20260622/)).toBeInTheDocument();
    expect(screen.getByText('3 repo deps')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'All repos' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Single-repo change/i)).not.toBeInTheDocument();

    // one row + one shared-trace edge per sibling PR, with real PR numbers
    const rows = screen.getAllByTestId('cross-repo-repo-row');
    expect(rows).toHaveLength(3);
    expect(screen.getAllByText('#375').length).toBeGreaterThan(0);
    expect(screen.getAllByText('#694').length).toBeGreaterThan(0);
    expect(screen.getAllByText('#14').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('[data-testid="cross-repo-flow-edge"] animate')).toHaveLength(
      3
    );
    container
      .querySelectorAll('[data-testid="cross-repo-flow-edge"]')
      .forEach((edge) => expect(edge.getAttribute('data-via')).toBe('trace'));

    // only siblings with an explicit payload URL link out — no constructed/guessed URLs
    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(hrefs).toEqual(['https://github.com/MsysTechnologiesllc/Aziron/pull/375']);

    // shared-trace rows carry no fabricated risk badge
    rows.forEach((row) => {
      expect(row.textContent).toContain('shared trace');
      expect(within(row).queryByText(/^(high|med|low)$/)).toBeNull();
    });
  });

  it('truncates long PR-set titles in SVG nodes but keeps the full title accessible', () => {
    const correlated = {
      ...pr686,
      findings: {
        ...pr686.findings,
        cross_repo: {
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          index_status: 'correlated_pr_set',
          max_depth: 0,
          changed_symbols: [],
          served_routes: [],
          cross_repo_impacts: [],
          unlinked_dependencies: [],
          related_prs: [
            {
              repo_full_name: 'MsysTechnologiesllc/aziron-ui',
              pr_number: 694,
              title: '[codex] Add multi-repo review demo manifest with a very long UI title',
              current: true,
            },
            {
              repo_full_name: 'MsysTechnologiesllc/Aziron',
              pr_number: 375,
              title: '[codex] Add multi-repo review demo manifest with a very long API title',
            },
          ],
        },
      },
    };

    render(<PulseCrossRepoImpact output={correlated} sessionActive={false} />);
    const graphSvg = screen.getByRole('img', { name: /cross-repo blast radius graph/i });

    const textNodes = Array.from(graphSvg.querySelectorAll('text')).map(
      (node) => node.textContent || ''
    );
    expect(textNodes.length).toBeGreaterThan(0);
    expect(textNodes.every((text) => text.length <= 48)).toBe(true);

    // the untruncated title stays available as an SVG <title> tooltip
    const tooltips = Array.from(graphSvg.querySelectorAll('g title')).map(
      (node) => node.textContent || ''
    );
    expect(tooltips.some((tip) => tip.includes('with a very long API title'))).toBe(true);
  });

  it('renders provider API contract impacts for UI REST calls to Aziron backend routes', () => {
    const apiContract = {
      ...pr686,
      findings: {
        ...pr686.findings,
        cross_repo: {
          repo_full_name: 'MsysTechnologiesllc/aziron-ui',
          index_status: 'file_dependency_graph_changed_symbol_identity',
          max_depth: 2,
          changed_symbols: [
            {
              name: 'loadPulseSession',
              file: 'src/services/pulseApiService.js',
              kind: 'function',
            },
          ],
          served_routes: [],
          cross_repo_impacts: [],
          api_contract_impacts: [
            {
              provider_repo: 'MsysTechnologiesllc/Aziron',
              service_name: 'aziron-server',
              dependency_type: 'rest-http',
              via_routes: ['GET /api/v1/pulse/sessions/{id}'],
              calling_files: ['src/services/pulseApiService.js'],
              handler_files: ['internal/handlers/pulse_sessions.go'],
              risk_level: 'high',
              confidence: 'high',
              linked: true,
              indexed: true,
            },
          ],
          unlinked_dependencies: [],
        },
      },
    };

    const { container } = render(
      <PulseCrossRepoImpact output={apiContract} sessionActive={false} />
    );

    expect(screen.getByText('Cross-repo blast radius')).toBeInTheDocument();
    expect(screen.getByText('1 repo dep')).toBeInTheDocument();
    expect(screen.queryByText(/Single-repo change/i)).not.toBeInTheDocument();

    const rows = screen.getAllByTestId('cross-repo-repo-row');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Aziron');
    expect(rows[0].textContent).toContain('API route');
    expect(rows[0].textContent).toContain('high');

    const graphSvg = screen.getByRole('img', { name: /cross-repo blast radius graph/i });
    expect(graphSvg.textContent).toContain('GET /api/v1/pulse/sessions');
    const edge = container.querySelector('[data-testid="cross-repo-flow-edge"]');
    expect(edge.getAttribute('data-via')).toBe('route');
  });

  it('shows unavailable instead of claiming single-repo when the cross-repo step failed', () => {
    render(
      <PulseCrossRepoImpact
        output={pr686}
        sessionActive={false}
        events={[
          {
            event_type: 'cross_repo_impact.failed',
            title: 'Cross-repo blast radius unavailable',
            message: 'failed to list code symbols: context deadline exceeded',
          },
        ]}
      />
    );

    expect(screen.getByText('Cross-repo blast radius unavailable')).toBeInTheDocument();
    expect(screen.getByText(/context deadline exceeded/i)).toBeInTheDocument();
    expect(screen.getByText(/Single-repo change/i)).toBeInTheDocument();
  });

  // ── running state ──
  it('stays hidden while running with no output', () => {
    const { container } = render(<PulseCrossRepoImpact output={null} sessionActive />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the animated PR-set graph while running once correlation event metadata arrives', () => {
    const { container } = render(
      <PulseCrossRepoImpact
        output={null}
        sessionActive
        events={[
          {
            event_type: 'cross_repo_impact.correlated',
            status: 'success',
            title: 'Multi-repo PR set detected',
            message: '4 open PR(s) share trace pulse-multi-repo-review-demo-20260622',
            metadata: {
              trace_id: 'pulse-multi-repo-review-demo-20260622',
              source: 'explicit_pr_reference+github_open_prs',
              related_prs: [
                {
                  repo_full_name: 'MsysTechnologiesllc/aziron-ui',
                  pr_number: 694,
                  title: '[codex] Add multi-repo review demo manifest',
                  current: true,
                },
                {
                  repo_full_name: 'MsysTechnologiesllc/Aziron',
                  pr_number: 375,
                  title: '[codex] Add multi-repo review demo manifest',
                },
                {
                  repo_full_name: 'MsysTechnologiesllc/aziron-canvas',
                  pr_number: 1,
                  title: '[codex] Add multi-repo review demo manifest',
                },
                {
                  repo_full_name: 'MsysTechnologiesllc/aziron-pulse',
                  pr_number: 14,
                  title: '[codex] Add multi-repo review demo manifest',
                },
              ],
            },
          },
        ]}
      />
    );

    expect(screen.getByText('Cross-repo blast radius')).toBeInTheDocument();
    expect(screen.getByText('PR set')).toBeInTheDocument();
    expect(screen.getAllByText('aziron-pulse').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('[data-testid="cross-repo-flow-edge"] animate')).toHaveLength(
      3
    );
  });
});
