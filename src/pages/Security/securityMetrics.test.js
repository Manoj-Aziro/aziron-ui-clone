import { describe, expect, it } from 'vitest';

import {
  classifySecurityFinding,
  cleanSecurityPath,
  formatSecurityLocation,
  getBugTypeRollups,
  getSecurityScore,
} from '@/pages/Security/securityMetrics';

describe('securityMetrics', () => {
  it('calculates a 100 score when there are no open findings', () => {
    expect(getSecurityScore({ critical: 0, high: 0, medium: 0, low: 0, info: 0 })).toMatchObject({
      score: 100,
      label: 'Excellent',
    });
  });

  it('penalizes severe findings more than informational findings', () => {
    const criticalScore = getSecurityScore({ critical: 1 }).score;
    const infoScore = getSecurityScore({ info: 1 }).score;

    expect(criticalScore).toBeLessThan(infoScore);
  });

  it('explains when critical and high findings drive the health score to zero', () => {
    const score = getSecurityScore({ critical: 9, high: 15, medium: 14, low: 1, info: 9 });

    expect(score).toMatchObject({
      score: 0,
      label: 'Critical risk',
    });
    expect(score.helper).toContain('9 critical findings');
    expect(score.helper).toContain('15 high findings');
    expect(score.helper).toContain('score to zero');
  });

  it('classifies findings by user-facing bug type', () => {
    expect(
      classifySecurityFinding({
        source: 'trufflehog',
        title: 'AWS access key detected',
      }).key
    ).toBe('secret_exposure');

    expect(
      classifySecurityFinding({
        cve: 'CVE-2026-1234',
        package_name: 'openssl',
        title: 'Vulnerable dependency',
      }).key
    ).toBe('dependency_vulnerability');

    expect(
      classifySecurityFinding({
        rule_id: 'AVD-KSV-0012',
        title: 'Kubernetes container runs as privileged',
        file_path: 'deploy/pod.yaml',
      }).key
    ).toBe('infrastructure_misconfiguration');

    expect(
      classifySecurityFinding({
        source: 'nuclei',
        title: 'Missing HSTS header',
      }).key
    ).toBe('runtime_exposure');

    expect(
      classifySecurityFinding({
        source: 'semgrep',
        cwe: 'CWE-79',
        title: 'Unsanitized user input reaches HTML sink',
        file_path: 'src/App.jsx',
      }).key
    ).toBe('code_security');
  });

  it('rolls findings up by bug type and severity', () => {
    const rollups = getBugTypeRollups([
      { source: 'gitleaks', severity: 'critical', title: 'Secret detected' },
      { cve: 'CVE-2026-2222', package_name: 'lodash', severity: 'high' },
      { cwe: 'CWE-89', rule_id: 'sql-injection', severity: 'medium' },
    ]);
    const byKey = Object.fromEntries(rollups.map((type) => [type.key, type]));

    expect(byKey.secret_exposure.count).toBe(1);
    expect(byKey.secret_exposure.severityCounts.critical).toBe(1);
    expect(byKey.dependency_vulnerability.count).toBe(1);
    expect(byKey.code_security.severityCounts.medium).toBe(1);
  });

  it('hides temporary scanner workspace paths from display locations', () => {
    const rawPath =
      '/tmp/aziron/security-scans/5f40bf36-7253-4af6-a688-c73178036c4e/repo/invoice-service/postman/Aziron_Invoice_Customers.postman_collection.json';

    expect(cleanSecurityPath(rawPath)).toBe(
      'invoice-service/postman/Aziron_Invoice_Customers.postman_collection.json'
    );
    expect(
      formatSecurityLocation({
        file_path: rawPath,
        start_line: 26,
      })
    ).toBe('invoice-service/postman/Aziron_Invoice_Customers.postman_collection.json:26');
  });
});
