import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import PulseCrossRepoImpact from '../PulseCrossRepoImpact';
import crossRepo from '@/pages/Pulse/__tests__/fixtures/crossRepoReview.json';
import pr686 from '@/pages/Pulse/__tests__/fixtures/pr686Review.json';

describe('PulseCrossRepoImpact', () => {
  // ── (b) real 3-lane graph derived from findings.cross_repo ──
  it('renders the multi-lane graph with consumer repos + downstream call-site count from data', () => {
    const { container } = render(<PulseCrossRepoImpact output={crossRepo} sessionActive={false} />);

    // header + Pulse-only chip
    expect(screen.getByText('Cross-repo blast radius')).toBeInTheDocument();
    expect(screen.getByText('Pulse only')).toBeInTheDocument();

    // per-repo tab strip: All repos + one tab per real consumer_repo (short name)
    expect(screen.getByRole('button', { name: 'All repos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'aziron-server' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'aziron-mcp' })).toBeInTheDocument();

    // readout rail: repos = 1 + 2 impacts = 3 (big number)
    const repoBig = container.querySelector('.text-\\[40px\\]');
    expect(repoBig).toBeTruthy();
    expect(repoBig.textContent).toBe('3');
    // call-sites = sum of calling_files = 2 + 1 = 3 downstream rows
    const railList = container.querySelectorAll('ul li');
    expect(railList.length).toBe(3);

    // the multi-lane impact svg exists (wide viewBox, not a 24x24 lucide icon)
    const graphSvg = Array.from(container.querySelectorAll('svg')).find(
      (s) => s.getAttribute('viewBox') !== '0 0 24 24'
    );
    expect(graphSvg).toBeTruthy();

    // seed symbol from changed_symbols is drawn in the source lane
    expect(within(graphSvg).getByText('generateProjectCode')).toBeInTheDocument();
  });

  it('click-to-trace on the seed symbol updates the readout and Reset clears it', () => {
    const { container } = render(<PulseCrossRepoImpact output={crossRepo} sessionActive={false} />);
    const graphSvg = Array.from(container.querySelectorAll('svg')).find(
      (s) => s.getAttribute('viewBox') !== '0 0 24 24'
    );
    const seed = within(graphSvg).getByText('generateProjectCode');

    expect(screen.queryByText(/Blast radius traced/i)).not.toBeInTheDocument();
    fireEvent.click(seed.closest('g'));
    expect(screen.getByText(/Blast radius traced/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Reset trace/i }));
    expect(screen.queryByText(/Blast radius traced/i)).not.toBeInTheDocument();
  });

  // ── (c) honest single-repo degrade for a payload without cross_repo consumers ──
  it('degrades to the honest single-repo view with NO synthetic repo strings (pr686)', () => {
    const { container } = render(<PulseCrossRepoImpact output={pr686} sessionActive={false} />);

    // honest single-repo PulseImpactView renders; no lane tabs, no consumer repos
    expect(screen.getByText(/Single-repo change/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'All repos' })).not.toBeInTheDocument();

    // the only svgs are lucide icons — no wide multi-lane graph viewBox
    container.querySelectorAll('svg').forEach((svg) => {
      expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    });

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
    expect(screen.getByText(/Single-repo change/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'All repos' })).not.toBeInTheDocument();
    container.querySelectorAll('svg').forEach((svg) => {
      expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    });
  });

  // ── running state ──
  it('shows the computing state while running with no output', () => {
    render(<PulseCrossRepoImpact output={null} sessionActive />);
    expect(screen.getByText(/Computing cross-repo impact/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'All repos' })).not.toBeInTheDocument();
  });
});
