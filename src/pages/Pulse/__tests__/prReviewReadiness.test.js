import { describe, expect, it } from 'vitest';

import { derivePrReviewReadiness } from '../prReviewReadiness';

describe('derivePrReviewReadiness', () => {
  it('keeps an incomplete review pending', () => {
    expect(derivePrReviewReadiness(null)).toMatchObject({
      status: 'pending',
      title: 'Readiness pending',
    });
  });

  it('blocks a changes-requested review with an error finding', () => {
    const readiness = derivePrReviewReadiness({
      verdict: 'request_changes',
      review_status: 'posted',
      changed_files: 2,
      findings: {
        comments: [{ severity: 'error', body: 'The authentication path is unsafe.' }],
      },
    });

    expect(readiness.status).toBe('blocked');
    expect(readiness.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'verdict', status: 'fail' }),
        expect.objectContaining({ id: 'findings', status: 'fail' }),
      ])
    );
  });

  it('normalizes changes_requested alias to request_changes', () => {
    const readiness = derivePrReviewReadiness({
      verdict: 'changes_requested',
      review_status: 'posted',
      changed_files: 2,
      findings: {
        comments: [{ severity: 'error', body: 'Security issue detected.' }],
      },
    });

    expect(readiness.status).toBe('blocked');
    expect(readiness.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'verdict', status: 'fail' }),
        expect.objectContaining({
          id: 'verdict',
          detail: 'Pulse requested changes before this revision can merge.',
        }),
      ])
    );
  });

  it('requires manual review when a dry-run approval reports missing tests', () => {
    const readiness = derivePrReviewReadiness({
      verdict: 'approve',
      review_status: 'dry_run',
      changed_files: 1,
      findings: { comments: [], missing_tests: 'Add coverage for the validation helper.' },
    });

    expect(readiness.status).toBe('review');
    expect(readiness.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'tests', status: 'warn' }),
        expect.objectContaining({ id: 'publication', status: 'warn' }),
      ])
    );
  });

  it('requires manual review when Pulse returns no recognized verdict', () => {
    expect(
      derivePrReviewReadiness({
        review_status: 'posted',
        changed_files: 1,
        findings: { comments: [] },
      }).status
    ).toBe('review');
  });

  it('marks a posted approval with scoped files and no gaps ready', () => {
    const readiness = derivePrReviewReadiness({
      verdict: 'approve',
      review_status: 'posted',
      changed_files: 4,
      findings: { comments: [] },
    });

    expect(readiness.status).toBe('ready');
    expect(readiness.checks.every((check) => check.status === 'pass')).toBe(true);
  });
});
