import { jwtDecode } from 'jwt-decode';

const REQUIRED_STRING_CLAIMS = [
  'jti',
  'repo_full_name',
  'finding_id',
  'source_head_sha',
  'source_head_ref',
  'source_base_ref',
];

export const decodePulseFixToken = (token, now = Date.now()) => {
  if (!token?.trim()) {
    throw new Error('This fix link is missing its confirmation token. Open the finding again.');
  }

  let claims;
  try {
    claims = jwtDecode(token);
  } catch {
    throw new Error('This fix link is invalid. Open the finding again to get a new link.');
  }

  const missingClaim = REQUIRED_STRING_CLAIMS.find(
    (key) => typeof claims[key] !== 'string' || !claims[key].trim()
  );
  const validRepo = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(claims.repo_full_name || '');
  if (missingClaim || !Number.isInteger(claims.pr_number) || claims.pr_number <= 0 || !validRepo) {
    throw new Error('This fix link is incomplete. Open the finding again to get a new link.');
  }
  if (!Number.isFinite(claims.exp) || claims.exp * 1000 <= now) {
    throw new Error(
      'This fix link has expired. Open the latest review finding to create a new one.'
    );
  }

  return {
    tokenId: claims.jti,
    repository: claims.repo_full_name,
    pullRequest: claims.pr_number,
    findingId: claims.finding_id,
    sourceHeadSha: claims.source_head_sha,
    sourceHeadRef: claims.source_head_ref,
    sourceBaseRef: claims.source_base_ref,
    expiresAt: new Date(claims.exp * 1000),
  };
};

export const normalizePulseFixStatus = (status) => {
  switch ((status || '').toLowerCase()) {
    case 'queued':
    case 'running':
    case 'completed':
    case 'failed':
      return status.toLowerCase();
    case 'stale':
    case 'cancelled':
      return 'failed';
    default:
      return 'running';
  }
};

export const pulseFixErrorMessage = (error) => {
  const responseData = error?.response?.data;
  if (error?.response?.status === 401 && typeof responseData === 'string') {
    return 'Your Aziron session expired. Sign in again, then reopen this confirmation link.';
  }
  const detail = String(
    responseData?.error || responseData?.message || responseData || error?.message || ''
  ).trim();
  const lower = detail.toLowerCase();

  if (lower.includes('expired') || lower.includes('invalid') || lower.includes('tampered')) {
    return 'This fix link is invalid or expired. Open the latest review finding to create a new one.';
  }
  if (
    lower.includes('head changed') ||
    lower.includes('review was replaced') ||
    lower.includes('branch changed')
  ) {
    return 'The source pull request changed after this review. Rerun the Pulse review and use its latest finding link.';
  }
  if (
    lower.includes('finding') &&
    (lower.includes('missing') || lower.includes('no longer') || lower.includes('ambiguous'))
  ) {
    return 'The selected finding is missing or no longer unique. Rerun the Pulse review before requesting a fix.';
  }
  if (
    lower.includes('artifact') ||
    lower.includes('unrelated') ||
    lower.includes('unsafe') ||
    lower.includes('diff')
  ) {
    return 'Pulse rejected the generated diff because it included artifacts or changes outside this finding.';
  }
  if (lower.includes('fork') || lower.includes('unavailable') || lower.includes('unwritable')) {
    return 'Pulse cannot publish to this source branch because it is forked or not writable.';
  }
  if (
    lower.includes('timeout') ||
    lower.includes('stale') ||
    lower.includes('without progress') ||
    lower.includes('runtime')
  ) {
    return 'The fix timed out before publication. Rerun the review and start a fresh fix request.';
  }
  if (
    lower.includes('publish') ||
    lower.includes('publication') ||
    lower.includes('fix pr') ||
    lower.includes('pull request') ||
    lower.includes('pr url') ||
    lower.includes('push')
  ) {
    return 'Pulse could not publish the fix pull request. Check repository permissions and try again from a new review.';
  }
  return (
    detail || 'Pulse could not complete this fix request. Try again from the latest review finding.'
  );
};

export const publishedPulsePRURL = (value) => {
  try {
    const url = new globalThis.URL(value);
    if (
      url.protocol !== 'https:' ||
      url.hostname.toLowerCase() !== 'github.com' ||
      !/^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/\d+\/?$/.test(url.pathname)
    ) {
      return '';
    }
    return url.toString();
  } catch {
    return '';
  }
};

export const safeInternalRedirect = (from, fallback = '/dashboard') => {
  const pathname = typeof from === 'string' ? from : from?.pathname;
  if (typeof pathname !== 'string' || !pathname.startsWith('/') || pathname.startsWith('//')) {
    return fallback;
  }
  if (typeof from === 'string') {
    return pathname;
  }
  return `${pathname}${from?.search || ''}${from?.hash || ''}`;
};
