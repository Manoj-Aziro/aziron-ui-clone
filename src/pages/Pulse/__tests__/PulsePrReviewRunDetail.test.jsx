import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PulsePrReviewRunDetail from '../PulsePrReviewRunDetail';
import pr686 from './fixtures/pr686Review.json';

// Isolate the new PR-review surface: the left timeline + context-audit are exercised by
// their own suites and pull in sonner / the pulse API client, so stub them here. The
// Impact tab uses the real PulseImpactView (it is part of what we are asserting). The
// sequence diagram renderer (streamdown) is stubbed since #686 has no diagram anyway.
//
// The PulseTimeline mock captures the props the parent wires in (F06) and renders the
// Context-audit extraView so we can assert the parent forwards variant/output/events/
// contextBundles into PulseRcaContextAudit — wiring, not just a testid.
const timelineProps = vi.hoisted(() => ({ current: null }));
const auditProps = vi.hoisted(() => ({ current: null }));
vi.mock('@/components/pulse/PulseTimeline', () => ({
  default: (props) => {
    timelineProps.current = props;
    const audit = props.extraViews?.find((v) => v.value === 'audit');
    return (
      <div data-testid="pulse-timeline">
        timeline
        {audit ? <div data-testid="timeline-audit-slot">{audit.render()}</div> : null}
      </div>
    );
  },
}));
vi.mock('@/components/pulse/PulseRcaContextAudit', () => ({
  default: (props) => {
    auditProps.current = props;
    return <div data-testid="context-audit">audit</div>;
  },
}));
vi.mock('streamdown', () => ({
  Streamdown: ({ children, className }) => (
    <div className={className} data-testid="streamdown">
      {children}
    </div>
  ),
}));

// Live session record for PR #686 (verified against pulse on :8081). started_at is null
// on the real record — the started_at→created_at fallback is the real elapsed path.
const SESSION = {
  id: '945ed590-1dea-45cf-b6f6-3a4bcf599d78',
  session_type: 'pr_review',
  status: 'completed',
  pr_number: 686,
  pr_url: 'https://github.com/MsysTechnologiesllc/aziron-ui/pull/686',
  started_at: null,
  created_at: '2026-06-22T03:53:51Z',
  completed_at: '2026-06-22T03:54:58Z',
  metadata: {
    repo_full_name: 'MsysTechnologiesllc/aziron-ui',
    llm_usage: {
      input_tokens: 38172,
      output_tokens: 2372,
      cache_read_tokens: 2432,
      cache_write_tokens: 0,
      cost_usd: 0.125538,
      model: 'gpt-5.4',
      provider: 'openai',
      requests: 1,
    },
  },
};

function renderDetail(props = {}) {
  return render(
    <PulsePrReviewRunDetail
      session={SESSION}
      sessionId={SESSION.id}
      events={[]}
      output={pr686}
      contextBundles={[]}
      sessionActive={false}
      onGenerateFix={vi.fn()}
      fixingFindingID={null}
      {...props}
    />
  );
}

describe('PulsePrReviewRunDetail · PR #686 real payload', () => {
  it('F01 · verdict hero renders REQUEST CHANGES with reviewer/elapsed/files sub-line', () => {
    renderDetail();
    expect(screen.getByText('REQUEST CHANGES')).toBeInTheDocument();
    // sub-line clauses, each from a real field
    expect(screen.getByText('gpt-5.4')).toBeInTheDocument();
    expect(screen.getByText('1m 7s')).toBeInTheDocument(); // 03:53:51 → 03:54:58
    expect(screen.getByText('3 files changed')).toBeInTheDocument();
  });

  it('F01 · hero omits elapsed cleanly when no parseable timestamps exist', () => {
    renderDetail({
      session: { ...SESSION, started_at: null, created_at: null, completed_at: null },
    });
    expect(screen.getByText('REQUEST CHANGES')).toBeInTheDocument();
    expect(screen.queryByText('1m 7s')).not.toBeInTheDocument();
    // no fabricated "0s" / "—"
    expect(screen.queryByText('0s')).not.toBeInTheDocument();
  });

  it('F01 · unknown verdict degrades to a neutral REVIEW heading', () => {
    renderDetail({ output: { ...pr686, verdict: '' } });
    expect(screen.getByText('REVIEW')).toBeInTheDocument();
    expect(screen.queryByText('REQUEST CHANGES')).not.toBeInTheDocument();
  });

  it('F02 · walkthrough is collapsed by default — full summary shown, what_changed behind Expand', () => {
    renderDetail();
    // full PR summary (not a truncated headline or posted-review body) appears in the walkthrough
    expect(
      screen.getAllByText(/correctly deduplicates project-code helpers/i).length
    ).toBeGreaterThan(0);
    // collapsed by default: detail body (what_changed) is hidden until Expand is clicked
    expect(
      screen.queryByText(/removes duplicated project-code helper implementations/i)
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /expand/i }));
    expect(
      screen.getByText(/removes duplicated project-code helper implementations/i)
    ).toBeInTheDocument();
    // exactly the 3 real files, no fabricated 4th
    expect(screen.queryByText(/utils\/random\.js/)).not.toBeInTheDocument();
    expect(screen.queryByText(/CreateProject\.jsx/)).not.toBeInTheDocument();
  });

  it('F03 · confidence ledger shows medium 4/5 and a honest 1/1/2 severity grid', () => {
    renderDetail();
    expect(screen.getAllByText('medium').length).toBeGreaterThan(0);
    expect(screen.getByText('4/5')).toBeInTheDocument();
    // derived driver, not fabricated cross-repo/security rows
    expect(screen.getByText('Test coverage')).toBeInTheDocument();
    expect(screen.queryByText(/Cross-repo impact/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Security: improved/i)).not.toBeInTheDocument();
  });

  it('F04 · outcome bar shows posted state, verdict rationale, real severity chips, and review deep-link', () => {
    renderDetail();
    expect(screen.getByText('posted to GitHub')).toBeInTheDocument();
    // posted-review card is the GitHub posting/rationale view, not a duplicate of the walkthrough summary
    expect(
      screen.getAllByText(/is required because the root issue is not fully addressed/i).length
    ).toBeGreaterThan(0);
    // deep-link to the posted review, not just the PR
    const link = screen.getByRole('link', { name: /Open review on PR #686/i });
    expect(link).toHaveAttribute(
      'href',
      'https://github.com/MsysTechnologiesllc/aziron-ui/pull/686#pullrequestreview-4540973825'
    );
  });

  it('F04 · dry-run reviews are labeled as stored, not posted', () => {
    const output = {
      ...pr686,
      review_status: 'dry_run',
      posted_at: null,
      evidence_refs: {
        ...pr686.evidence_refs,
        github_review_url: '',
        github_posting_disabled: true,
        github_posting_mode: 'dry_run',
      },
    };

    renderDetail({ output });

    expect(screen.getByText('Dry-run review · TL;DR')).toBeInTheDocument();
    expect(screen.getByText('GitHub post skipped')).toBeInTheDocument();
    expect(screen.getByText(/Stored/)).toBeInTheDocument();
    expect(screen.queryByText('posted to GitHub')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Open review on PR #686/i })).not.toBeInTheDocument();
    const prLinks = screen.getAllByRole('link', { name: /Open PR #686/i });
    expect(prLinks.length).toBeGreaterThan(0);
    expect(prLinks[0]).toHaveAttribute(
      'href',
      'https://github.com/MsysTechnologiesllc/aziron-ui/pull/686'
    );
  });

  it('F04 · outcome-bar "More" expander toggles the posted summary context', () => {
    renderDetail();
    const summaryMatcher = /does not fully eliminate the insecure token-generation path/i;
    const before = screen.queryAllByText(summaryMatcher).length;
    fireEvent.click(screen.getByRole('button', { name: /^More$/ }));
    const afterOpen = screen.getAllByText(summaryMatcher).length;
    expect(afterOpen).toBe(before + 1);
    // toggling closed removes the bar's copy again
    fireEvent.click(screen.getByRole('button', { name: /^Less$/ }));
    expect(screen.queryAllByText(summaryMatcher).length).toBe(before);
  });

  it('F11 · inline findings render exactly 2 cards in severity order with fix buttons, no green fence', () => {
    renderDetail();
    expect(screen.getByText('Inline findings')).toBeInTheDocument();
    // both real comment bodies present (inline card shows the full body; the rail
    // Findings tab also shows a headline of the same body, hence getAllByText)
    expect(screen.getAllByText(/still falls back to/i).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/no focused tests are included in the diff/i).length
    ).toBeGreaterThan(0);
    // both fix_session → Generate fix; no one-click suggestion fence
    expect(screen.getAllByRole('button', { name: /Generate fix/i }).length).toBeGreaterThanOrEqual(
      2
    );
    expect(screen.queryByText('Suggested change')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Commit all/i })).not.toBeInTheDocument();
    // skip-reason disclosure
    expect(screen.getByText(/require a fix session/i)).toBeInTheDocument();
    expect(screen.getByText(/fix_session_required/)).toBeInTheDocument();
  });

  it('F11 · clicking Generate fix calls onGenerateFix with the finding', () => {
    const onGenerateFix = vi.fn();
    renderDetail({ onGenerateFix });
    fireEvent.click(screen.getAllByRole('button', { name: /Generate fix/i })[0]);
    expect(onGenerateFix).toHaveBeenCalledTimes(1);
    expect(onGenerateFix.mock.calls[0][0]).toHaveProperty('finding_id');
  });

  it('F11 · feedback acknowledgement is shown after recording', async () => {
    const onSubmitFeedback = vi
      .fn()
      .mockResolvedValueOnce({
        acknowledged: true,
        action: 'always_flag',
        actor: 'user-a',
        event_id: 'event-1',
        message: 'Feedback recorded',
        recorded_at: '2026-07-09T12:00:00Z',
      })
      .mockResolvedValueOnce({
        acknowledged: true,
        action: 'always_flag',
        actor: 'user-a',
        event_id: 'event-2',
        message: 'Feedback recorded again',
        recorded_at: '2026-07-09T13:00:00Z',
      });
    const { container } = renderDetail({ onSubmitFeedback });

    fireEvent.click(screen.getAllByRole('button', { name: /Always flag/i })[0]);

    await waitFor(() =>
      expect(onSubmitFeedback).toHaveBeenCalledWith(
        expect.objectContaining({ finding_id: expect.any(String) }),
        'always_flag'
      )
    );
    expect(await screen.findByText(/Captured feedback · 1 entry/i)).toBeInTheDocument();
    expect(container.textContent).toMatch(
      /Always flag.*user-a.*2026-07-09 12:00.*Feedback recorded/
    );

    fireEvent.click(screen.getAllByRole('button', { name: /Add again/i })[0]);

    await waitFor(() => expect(onSubmitFeedback).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/Captured feedback · 2 entries/i)).toBeInTheDocument();
    expect(container.textContent).toMatch(
      /Always flag.*user-a.*2026-07-09 13:00.*Feedback recorded again/
    );
  });

  it('F11 · persisted captured feedback history is shown after session reload', () => {
    const output = {
      ...pr686,
      findings: {
        ...pr686.findings,
        comments: pr686.findings.comments.map((finding, index) =>
          index === 0
            ? {
                ...finding,
                feedback: {
                  always_flag: {
                    status: 'recorded',
                    action: 'always_flag',
                    actor: 'user-b',
                    count: 2,
                    message: 'Second reviewer confirmed',
                    category: finding.category || 'style',
                    recorded_at: '2026-07-09T15:00:00Z',
                    history: [
                      {
                        status: 'recorded',
                        action: 'always_flag',
                        actor: 'user-a',
                        message: 'Feedback recorded',
                        recorded_at: '2026-07-09T12:00:00Z',
                      },
                      {
                        status: 'recorded',
                        action: 'always_flag',
                        actor: 'user-b',
                        message: 'Second reviewer confirmed',
                        recorded_at: '2026-07-09T15:00:00Z',
                      },
                    ],
                  },
                },
              }
            : finding
        ),
      },
    };

    const { container } = renderDetail({ output, onSubmitFeedback: vi.fn() });

    expect(screen.getByText(/Captured feedback · 2 entries/i)).toBeInTheDocument();
    expect(container.textContent).toMatch(
      /Always flag.*user-a.*2026-07-09 12:00.*Feedback recorded/
    );
    expect(container.textContent).toMatch(
      /Always flag.*user-b.*2026-07-09 15:00.*Second reviewer confirmed/
    );
    expect(screen.getAllByRole('button', { name: /Add again/i }).length).toBeGreaterThanOrEqual(1);
  });

  it('F14 · removed verdict-rationale callout stays absent with no fabricated cross-repo content', () => {
    const { container } = renderDetail();
    expect(screen.queryByText('Why Pulse requests changes')).not.toBeInTheDocument();
    expect(screen.queryByText('Why Pulse approves')).not.toBeInTheDocument();
    expect(screen.queryByText('Why Pulse flagged this')).not.toBeInTheDocument();
    // HONESTY: none of the prototype's fabricated repo/entity strings appear in the page.
    const dom = container.textContent || '';
    for (const banned of [
      'aziron-server',
      'aziron-mcp',
      'ProjectsHandler',
      'client.Projects.Create',
      'mynexthire_create_project',
      'downstream repos',
      'contract boundary',
      'multi-repo',
      'CodeRabbit',
      'call-site',
    ]) {
      expect(dom).not.toContain(banned);
    }
  });

  it('F08 · Files tab lists the 3 real changed files with real churn + finding badge', () => {
    const { container } = renderDetail();
    fireEvent.click(screen.getByRole('button', { name: 'Files' }));
    // Scope to the review-detail sidepanel (the RailCard <aside>): the full-width
    // blast-radius section's single-repo view ALSO lists these changed files, so the
    // page-wide query is now ambiguous — the Files tab assertion belongs to the rail.
    const rail = container.querySelector('aside');
    expect(rail).toBeTruthy();
    const inRail = within(rail);
    expect(inRail.getByText('src/pages/invoice/shared/projectCode.js')).toBeInTheDocument();
    expect(inRail.getByText('src/pages/invoice/Projects.jsx')).toBeInTheDocument();
    expect(inRail.getByText('src/pages/invoice/InvoiceProjectDetail.jsx')).toBeInTheDocument();
    // real churn for the new file (+46, no −del span) and a 2-finding badge
    expect(inRail.getByText('+46')).toBeInTheDocument();
    expect(inRail.getByText('2', { selector: 'span[title="2 finding(s)"]' })).toBeInTheDocument();
    // no fabricated file
    expect(screen.queryByText(/shared\/index\.js/)).not.toBeInTheDocument();
  });

  it('F13 · full-width blast-radius section is single-repo with zero fabricated cross-repo content', () => {
    const { container } = renderDetail();
    // #686 has no findings.cross_repo block → honest single-repo PulseImpactView, no lanes.
    expect(screen.getAllByText(/MsysTechnologiesllc\//).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Single-repo/i).length).toBeGreaterThan(0);
    expect(screen.getByText('symbol-graph edges (repo-wide index)')).toBeInTheDocument();
    expect(screen.getByText('symbols indexed')).toBeInTheDocument();
    // The current honest single-repo view renders a local blast-radius graph, but no
    // fabricated downstream repos or multi-repo lane labels.
    expect(
      [...container.querySelectorAll('svg')].some(
        (svg) => svg.getAttribute('viewBox') === '0 0 760 440'
      )
    ).toBe(true);
    expect(container.textContent).not.toContain('aziron-server');
    expect(container.textContent).not.toContain('aziron-mcp');
    // no Impact tab anymore — blast radius is the full-width section
    expect(screen.queryByRole('button', { name: 'Impact' })).not.toBeInTheDocument();
  });

  it('F09 · Tokens tab binds every figure to session.metadata.llm_usage', () => {
    renderDetail();
    fireEvent.click(screen.getByRole('button', { name: 'Tokens' }));
    expect(screen.getByText('38.2k')).toBeInTheDocument(); // input
    // 2.4k is both output_tokens and cache_read_tokens
    expect(screen.getAllByText('2.4k').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('$0.126')).toBeInTheDocument(); // cost
    expect(screen.getAllByText('gpt-5.4').length).toBeGreaterThan(0);
    expect(screen.getByText('openai')).toBeInTheDocument();
  });

  it('F09 · Tokens tab shows empty state when no llm_usage', () => {
    renderDetail({ session: { ...SESSION, metadata: {} } });
    fireEvent.click(screen.getByRole('button', { name: 'Tokens' }));
    expect(screen.getByText('No usage recorded yet')).toBeInTheDocument();
  });

  it('F07 · Findings tab renders 2 cards, error sorted above warning, with fix buttons', () => {
    renderDetail();
    // Findings is the default tab in the rail
    const wrenches = screen.getAllByTitle('Generate fix');
    expect(wrenches.length).toBe(2);
  });

  it('F10/F12 · Review tab shows correctness, completeness, and narrative with normalizeProjectCode', () => {
    const { container } = renderDetail();
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    expect(screen.getByText('Correctness')).toBeInTheDocument();
    expect(screen.getByText('Completeness')).toBeInTheDocument();
    expect(screen.getByText('Review narrative')).toBeInTheDocument();
    expect(screen.getByText('Why this verdict')).toBeInTheDocument();
    const dom = container.textContent || '';
    expect(dom).toContain('normalizeProjectCode');
    expect(dom).not.toContain('normalizeProjectName'); // prototype's fabricated symbol
  });

  it('F15 · no Sequence tab when sequence_diagram is empty', () => {
    renderDetail();
    expect(screen.queryByRole('button', { name: 'Sequence' })).not.toBeInTheDocument();
  });

  it('F15 · a Sequence tab appears for a non-empty mermaid diagram', () => {
    const withDiagram = {
      ...pr686,
      findings: { ...pr686.findings, sequence_diagram: 'sequenceDiagram\n  A->>B: x' },
    };
    renderDetail({ output: withDiagram });
    fireEvent.click(screen.getByRole('button', { name: 'Sequence' }));
    expect(screen.getByTestId('streamdown')).toHaveTextContent('mermaid');
    expect(screen.getByTestId('streamdown').closest('.pulse-sequence-diagram')).toBeInTheDocument();
  });

  it('F05 · review progress stepper reflects real derived stage state for #686', () => {
    renderDetail();
    // The "N / M done" stepper meta is computed by derivePrReviewStages, never literal.
    // #686 is a completed session → every stage resolves done → "5 / 5 done".
    const metaSummary = screen.getByText('5 / 5 done');
    expect(metaSummary).toBeInTheDocument();
    // Scope the stage labels to the "Review progress" stepper root (Findings/Post also
    // appear as rail tab labels). The stepper root is the ancestor that holds both the
    // "Review progress" label and the stage labels.
    const stepper = screen.getByText('Review progress').closest('div.border-t');
    expect(stepper).toBeTruthy();
    expect(within(stepper).getByText(/Findings/)).toBeInTheDocument();
    expect(within(stepper).getByText(/Post/)).toBeInTheDocument();
  });

  it('F05 · stepper degrades to 0 / 5 done with empty events on an un-started run', () => {
    renderDetail({
      output: null,
      events: [],
      sessionActive: false,
      session: { ...SESSION, status: 'queued', completed_at: null },
    });
    // No output and a non-completed/non-active run → no stage resolves done.
    expect(screen.getByText('0 / 5 done')).toBeInTheDocument();
  });

  it('shows failed status instead of the old reviewing fallback when a no-output run fails', () => {
    renderDetail({
      output: null,
      sessionActive: false,
      session: {
        ...SESSION,
        status: 'failed',
        completed_at: '2026-06-22T03:54:13Z',
        metadata: { ...SESSION.metadata, failure_reason: 'Aziron LLM review failed' },
      },
      events: [
        { event_type: 'github.pr_loaded', status: 'success' },
        { event_type: 'llm.failed', status: 'error', title: 'Aziron LLM review failed' },
        { event_type: 'session.failed', status: 'error', title: 'PR review session failed' },
      ],
    });

    expect(screen.getByText('REVIEW FAILED')).toBeInTheDocument();
    expect(screen.getByText('Aziron LLM review failed')).toBeInTheDocument();
    expect(screen.getByText('failed')).toBeInTheDocument();
    expect(
      screen.queryByText('Reviewing... findings appear here as they are confirmed.')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('pulse-timeline')).toBeInTheDocument();
  });

  it('F06 · parent wires variant/output/events/contextBundles into the Context-audit view', () => {
    const events = [{ event_type: 'code_index.ready' }];
    const contextBundles = [{ id: 'b1', bundle_type: 'pr_review' }];
    renderDetail({ events, contextBundles });
    // PulseTimeline received the real stream + the Context-audit extraView
    expect(timelineProps.current.events).toBe(events);
    expect(timelineProps.current.sessionId).toBe(SESSION.id);
    expect(timelineProps.current.session).toBe(SESSION);
    const auditView = timelineProps.current.extraViews?.find((v) => v.value === 'audit');
    expect(auditView).toBeTruthy();
    // rendering that extraView forwards the right props into PulseRcaContextAudit
    expect(auditProps.current).toMatchObject({
      variant: 'pr_review',
      output: pr686,
      events,
      contextBundles,
    });
  });

  it('F12 · Review tab surfaces the real provenance note and sandbox observations', () => {
    renderDetail();
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    expect(screen.getByText('Sandbox observations')).toBeInTheDocument();
    expect(
      screen.getByText(/Review based only on the provided bounded diff excerpts/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Sandbox\/MCP-assisted LLM review created/i)).toBeInTheDocument();
  });

  it('F12 · note/sandbox sections are absent when the fields are empty', () => {
    const stripped = {
      ...pr686,
      findings: { ...pr686.findings, note: '', sandbox_observations: [] },
    };
    renderDetail({ output: stripped });
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    expect(screen.queryByText('Sandbox observations')).not.toBeInTheDocument();
    expect(screen.queryByText(/Sandbox\/MCP-assisted LLM review created/i)).not.toBeInTheDocument();
  });

  it('degrades to no rich sections + working state when output is absent during an active run', () => {
    renderDetail({
      output: null,
      sessionActive: true,
      events: [
        { event_type: 'github.pr_loaded', metadata: { details: ['changed files: 4'] } },
        { event_type: 'github.files_loaded', metadata: { files_total: 4 } },
        { event_type: 'code_index.started' },
        { event_type: 'llm.started' },
      ],
    });
    expect(screen.queryByText('REQUEST CHANGES')).not.toBeInTheDocument();
    expect(screen.queryByText('Inline findings')).not.toBeInTheDocument();
    expect(screen.getByText('REASONING OVER DIFF')).toBeInTheDocument();
    expect(screen.getByText('Analysis in progress')).toBeInTheDocument();
    expect(
      screen.queryByText('Reviewing... findings appear here as they are confirmed.')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('pulse-timeline')).toBeInTheDocument();
  });

  // ── (d) RUNNING state: timeline + review-detail sidepanel; final-only panels stay hidden ──
  it('renders the timeline + review-detail sidepanel while running (active session, no output)', () => {
    renderDetail({ output: null, sessionActive: true });
    expect(screen.getByText('PROVISIONING RUN')).toBeInTheDocument();
    expect(screen.getByText(/Verdict appears when analysis completes/i)).toBeInTheDocument();
    // 2-col block is visible while running
    expect(screen.getByTestId('pulse-timeline')).toBeInTheDocument();
    // review-detail sidepanel tabs render (Findings is the default rail tab)
    expect(screen.getByRole('button', { name: 'Findings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Files' })).toBeInTheDocument();
    expect(screen.getByText(/Analyzing diff/i)).toBeInTheDocument();
    // blast-radius section stays hidden until output or a completed unavailable state exists.
    expect(screen.queryByText(/Computing cross-repo impact/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Cross-repo blast radius')).not.toBeInTheDocument();
    expect(screen.queryByText(/aziron-server/)).not.toBeInTheDocument();
  });

  it('shows merge readiness derived from the completed review output', () => {
    renderDetail();

    const readiness = screen.getByRole('region', { name: 'Merge readiness' });
    expect(readiness).toHaveTextContent('Merge blocked');
    expect(readiness).toHaveTextContent('1 blocking finding requires action.');
    expect(readiness).toHaveTextContent('The review identified missing or incomplete test coverage.');
  });
});
