const BLOCKING_SEVERITIES = new Set(['critical', 'error', 'major']);
const REVIEW_SEVERITIES = new Set(['warning', 'minor']);

function normalizeSeverity(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeVerdict(value) {
  const normalized = String(value || '')
    .trim()
    .toLowerCase();
  if (normalized === 'changes_requested') return 'request_changes';
  return normalized;
}

function hasTestGap(findings, comments) {
  if (isNonEmptyString(findings?.missing_tests)) return true;

  return comments.some((finding) =>
    /\b(missing|add|lack(s|ing)?|no)\s+(test|spec|coverage|unit\s+test)\b|\b(test|spec|coverage)\s+(gap|missing|needed|required)\b/i.test(
      finding?.body || ''
    )
  );
}

function reviewPublicationState(output) {
  const refs = output?.evidence_refs || {};
  const reviewStatus = String(output?.review_status || '').toLowerCase();
  const postingMode = String(refs.github_posting_mode || '').toLowerCase();

  if (reviewStatus === 'posted' || output?.posted_at || refs.github_review_url) return 'posted';
  if (
    reviewStatus === 'dry_run' ||
    refs.github_posting_disabled === true ||
    postingMode === 'dry_run'
  ) {
    return 'dry_run';
  }

  return 'pending';
}

export function derivePrReviewReadiness(output) {
  if (!output) {
    return {
      status: 'pending',
      title: 'Readiness pending',
      summary: 'Pulse has not produced a completed review yet.',
      checks: [
        {
          id: 'review',
          label: 'Review verdict',
          status: 'pending',
          detail: 'Waiting for analysis to complete.',
        },
      ],
    };
  }

  const findings = output.findings || {};
  const comments = Array.isArray(findings.comments) ? findings.comments : [];
  const verdict = normalizeVerdict(output.verdict);
  const blockingFindings = comments.filter((finding) =>
    BLOCKING_SEVERITIES.has(normalizeSeverity(finding?.severity))
  );
  const reviewFindings = comments.filter((finding) =>
    REVIEW_SEVERITIES.has(normalizeSeverity(finding?.severity))
  );
  const testGap = hasTestGap(findings, comments);
  const publication = reviewPublicationState(output);
  const changedFileCount =
    Number(output?.evidence_refs?.changed_files ?? output?.changed_files) || 0;
  const isBlocked = verdict === 'request_changes' || blockingFindings.length > 0;
  const needsReview =
    verdict !== 'approve' ||
    reviewFindings.length > 0 ||
    testGap ||
    publication !== 'posted' ||
    !changedFileCount;

  const verdictDetail =
    verdict === 'approve'
      ? 'Pulse approved the current revision.'
      : verdict === 'request_changes'
        ? 'Pulse requested changes before this revision can merge.'
        : verdict === 'comment'
          ? 'Pulse left comments without an approval decision.'
          : 'Pulse did not return a merge verdict.';

  const checks = [
    {
      id: 'verdict',
      label: 'Review verdict',
      status: verdict === 'approve' ? 'pass' : verdict === 'request_changes' ? 'fail' : 'warn',
      detail: verdictDetail,
    },
    {
      id: 'findings',
      label: 'Actionable findings',
      status: blockingFindings.length ? 'fail' : reviewFindings.length ? 'warn' : 'pass',
      detail: blockingFindings.length
        ? `${blockingFindings.length} blocking finding${blockingFindings.length === 1 ? '' : 's'} require action.`
        : reviewFindings.length
          ? `${reviewFindings.length} non-blocking finding${reviewFindings.length === 1 ? '' : 's'} should be reviewed.`
          : 'No actionable findings were reported.',
    },
    {
      id: 'tests',
      label: 'Test signal',
      status: testGap ? 'warn' : 'pass',
      detail: testGap
        ? 'The review identified missing or incomplete test coverage.'
        : 'The review did not identify a test coverage gap.',
    },
    {
      id: 'publication',
      label: 'GitHub publication',
      status: publication === 'posted' ? 'pass' : 'warn',
      detail:
        publication === 'posted'
          ? 'The review has been posted to GitHub.'
          : publication === 'dry_run'
            ? 'This is a stored dry-run review and was not posted to GitHub.'
            : 'The review has not been posted to GitHub yet.',
    },
    {
      id: 'scope',
      label: 'Reviewed scope',
      status: changedFileCount ? 'pass' : 'warn',
      detail: changedFileCount
        ? `${changedFileCount} changed file${changedFileCount === 1 ? '' : 's'} included in the review.`
        : 'The review did not report changed-file scope.',
    },
  ];

  if (isBlocked) {
    return {
      status: 'blocked',
      title: 'Merge blocked',
      summary: 'Resolve the blocking findings and rerun the review before merging.',
      checks,
    };
  }

  if (needsReview) {
    return {
      status: 'review',
      title: 'Manual review needed',
      summary:
        'No blocking finding was reported, but the remaining signals need reviewer attention.',
      checks,
    };
  }

  return {
    status: 'ready',
    title: 'Ready to merge',
    summary: 'Pulse approved the reviewed revision with no remaining readiness concerns.',
    checks,
  };
}
