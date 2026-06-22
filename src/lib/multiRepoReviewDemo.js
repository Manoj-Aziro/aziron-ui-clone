export const MULTI_REPO_REVIEW_DEMO_TRACE = 'pulse-multi-repo-review-demo-20260622';

export const multiRepoReviewDemoTargets = [
  {
    repository: 'MsysTechnologiesllc/Aziron',
    surface: 'server',
    signal: 'shared API contract for multi-repo review demos',
  },
  {
    repository: 'MsysTechnologiesllc/aziron-ui',
    surface: 'frontend',
    signal: 'review session presentation',
  },
  {
    repository: 'MsysTechnologiesllc/aziron-pulse',
    surface: 'pulse engine',
    signal: 'code-intelligence orchestration',
  },
  {
    repository: 'MsysTechnologiesllc/aziron-canvas',
    surface: 'canvas runtime',
    signal: 'generated app shell',
  },
];

export function buildMultiRepoReviewDemoSummary(targets = multiRepoReviewDemoTargets) {
  return {
    traceId: MULTI_REPO_REVIEW_DEMO_TRACE,
    repositories: targets.length,
    surfaces: targets.map((target) => target.surface),
  };
}
