export const SECURITY_SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];

const SEVERITY_WEIGHTS = {
  critical: 25,
  high: 12,
  medium: 5,
  low: 2,
  info: 0.5,
};

export const BUG_TYPE_DEFINITIONS = [
  {
    key: 'secret_exposure',
    label: 'Secret exposure',
    shortLabel: 'Secrets',
    description: 'Credentials, tokens, or keys that must stay private.',
    tone: 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300',
  },
  {
    key: 'dependency_vulnerability',
    label: 'Dependency vulnerability',
    shortLabel: 'Dependencies',
    description: 'Known CVEs or vulnerable packages in the repo.',
    tone: 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/15 dark:text-orange-300',
  },
  {
    key: 'infrastructure_misconfiguration',
    label: 'Infrastructure/config',
    shortLabel: 'Config',
    description: 'IaC, container, or deployment settings that weaken security.',
    tone: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
  },
  {
    key: 'code_security',
    label: 'Code security',
    shortLabel: 'Code',
    description: 'Source-code patterns that need review or remediation.',
    tone: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300',
  },
  {
    key: 'runtime_exposure',
    label: 'Runtime exposure',
    shortLabel: 'Runtime',
    description: 'Live endpoint or application probing findings.',
    tone: 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700 dark:border-fuchsia-500/30 dark:bg-fuchsia-500/15 dark:text-fuchsia-300',
  },
  {
    key: 'other',
    label: 'Other defect',
    shortLabel: 'Other',
    description: 'Security defects that do not match a primary bucket yet.',
    tone: 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-300',
  },
];

const BUG_TYPE_BY_KEY = Object.fromEntries(BUG_TYPE_DEFINITIONS.map((type) => [type.key, type]));
const SECURITY_SCAN_REPO_PATH = /\/tmp\/aziron\/security-scans\/[^/]+\/repo\/?/i;

export function countSecuritySeverity(map, key) {
  const value = map?.[key];
  return Number.isFinite(Number(value)) ? Number(value) : 0;
}

function pluralizeFinding(count, severity) {
  return `${count} ${severity} ${count === 1 ? 'finding' : 'findings'}`;
}

function criticalRiskHelper(counts, score) {
  const criticalCount = countSecuritySeverity(counts, 'critical');
  const highCount = countSecuritySeverity(counts, 'high');
  const riskDrivers = [
    criticalCount > 0 ? pluralizeFinding(criticalCount, 'critical') : null,
    highCount > 0 ? pluralizeFinding(highCount, 'high') : null,
  ].filter(Boolean);

  if (riskDrivers.length > 0) {
    const summary = riskDrivers.join(' and ');
    return score === 0
      ? `Open ${summary} drive this health score to zero.`
      : `Open ${summary} are driving this health score down.`;
  }

  return 'Critical remediation is needed before this is healthy.';
}

export function cleanSecurityPath(value) {
  const path = String(value || '')
    .trim()
    .replaceAll('\\', '/');
  if (!path) return '';

  const match = path.match(SECURITY_SCAN_REPO_PATH);
  if (!match) return path;

  return path.slice(match.index + match[0].length);
}

export function formatSecurityLocation(finding = {}, fallback = 'Repository-level finding') {
  const path = cleanSecurityPath(finding.file_path);
  const location = path || String(finding.package_name || fallback).trim();
  const line = Number(finding.start_line);

  if (!location || !Number.isFinite(line) || line <= 0 || /:\d+$/.test(location)) {
    return location || fallback;
  }

  return `${location}:${line}`;
}

export function getSecurityScore(counts = {}) {
  const riskPoints = SECURITY_SEVERITIES.reduce(
    (sum, severity) => sum + countSecuritySeverity(counts, severity) * SEVERITY_WEIGHTS[severity],
    0
  );
  const score = Math.max(0, Math.round(100 - Math.min(100, riskPoints)));
  if (score >= 95) {
    return {
      score,
      label: 'Excellent',
      helper: 'No meaningful open risk in the current view.',
      valueClass: 'text-emerald-600 dark:text-emerald-300',
      barClass: 'bg-emerald-500',
    };
  }
  if (score >= 85) {
    return {
      score,
      label: 'Good',
      helper: 'A few issues exist, but immediate risk is controlled.',
      valueClass: 'text-lime-600 dark:text-lime-300',
      barClass: 'bg-lime-500',
    };
  }
  if (score >= 70) {
    return {
      score,
      label: 'Watch',
      helper: 'Risk is visible and should be scheduled for cleanup.',
      valueClass: 'text-amber-600 dark:text-amber-300',
      barClass: 'bg-amber-500',
    };
  }
  if (score >= 50) {
    return {
      score,
      label: 'At risk',
      helper: 'High-priority remediation is recommended.',
      valueClass: 'text-orange-600 dark:text-orange-300',
      barClass: 'bg-orange-500',
    };
  }
  return {
    score,
    label: 'Critical risk',
    helper: criticalRiskHelper(counts, score),
    valueClass: 'text-red-600 dark:text-red-300',
    barClass: 'bg-red-500',
  };
}

function textFromFinding(finding = {}) {
  return [
    finding.title,
    finding.description,
    finding.rule_id,
    finding.cwe,
    finding.cve,
    finding.owasp,
    finding.file_path,
    finding.package_name,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function classifySecurityFinding(finding = {}) {
  const source = String(finding.source || '').toLowerCase();
  const text = textFromFinding(finding);

  if (
    source === 'gitleaks' ||
    source === 'trufflehog' ||
    /\b(secret|credential|token|api[_ -]?key|private key|password|access key)\b/.test(text)
  ) {
    return BUG_TYPE_BY_KEY.secret_exposure;
  }

  if (
    source === 'zap' ||
    source === 'nuclei' ||
    /\b(dast|runtime|live endpoint|xss|sqli|sql injection|csrf|open redirect|clickjack|missing header|csp|hsts)\b/.test(
      text
    )
  ) {
    return BUG_TYPE_BY_KEY.runtime_exposure;
  }

  if (
    finding.cve ||
    finding.package_name ||
    /\b(cve-|vulnerab|dependency|package|library|installed version|fixed version|image)\b/.test(
      text
    )
  ) {
    return BUG_TYPE_BY_KEY.dependency_vulnerability;
  }

  if (
    /\b(misconfig|iac|terraform|helm|kubernetes|k8s|dockerfile|container|privileged|securitycontext|network policy|rbac|ingress|deployment|pod|namespace|yaml|yml)\b/.test(
      text
    )
  ) {
    return BUG_TYPE_BY_KEY.infrastructure_misconfiguration;
  }

  if (
    source === 'opengrep' ||
    source === 'semgrep' ||
    finding.cwe ||
    finding.owasp ||
    finding.rule_id ||
    finding.file_path
  ) {
    return BUG_TYPE_BY_KEY.code_security;
  }

  return BUG_TYPE_BY_KEY.other;
}

export function getBugTypeRollups(findings = []) {
  const rollups = BUG_TYPE_DEFINITIONS.map((type) => ({
    ...type,
    count: 0,
    severityCounts: Object.fromEntries(SECURITY_SEVERITIES.map((severity) => [severity, 0])),
  }));
  const byKey = Object.fromEntries(rollups.map((type) => [type.key, type]));

  findings.forEach((finding) => {
    const type = classifySecurityFinding(finding);
    const rollup = byKey[type.key] || byKey.other;
    const severity = String(finding?.severity || 'info').toLowerCase();
    rollup.count += 1;
    if (Object.prototype.hasOwnProperty.call(rollup.severityCounts, severity)) {
      rollup.severityCounts[severity] += 1;
    } else {
      rollup.severityCounts.info += 1;
    }
  });

  return rollups;
}
