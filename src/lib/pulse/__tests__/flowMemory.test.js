import { describe, expect, it } from 'vitest';

import { extractLastSection, parseFlowMemory, sectionHeadline } from '../flowMemory';

// The UT fix flow's runner writes fuller headings than the role keys ('## QA Automation -
// Coverage Triage', '## QA - Coverage Verification (PASS/FAIL)'); resolution is prefix-anchored
// and keyed by NODE id since both stages share FusionX mode 'qa'.
const UT_DOC = [
  '## Coder',
  '- Patched src/lib/date.js off-by-one.',
  '',
  '## QA Automation - Coverage Triage',
  '- Triaged 3 failing suites; 2 change-induced.',
  '- Coverage gap: src/lib/date.js 41% lines.',
  '',
  '## QA - Coverage Verification (PASS/FAIL)',
  'Verdict: PASS',
  '- Reran the full selection; diff coverage 82.4% >= floor 70%.',
  '',
  '## Reviewer',
  'Verdict: APPROVE',
].join('\n');

describe('flowMemory UT-stage headings', () => {
  it('resolves qa_automation and coverage_verify sections by heading prefix', () => {
    const memory = parseFlowMemory(UT_DOC);
    expect(memory.qa_automation).toContain('Triaged 3 failing suites');
    expect(memory.qa_automation).not.toContain('Reran the full selection');
    expect(memory.coverage_verify).toContain('Verdict: PASS');
    expect(memory.coverage_verify).toContain('diff coverage 82.4%');
    // classic sections still parse alongside the UT ones
    expect(memory.coder).toContain('Patched src/lib/date.js');
    expect(memory.reviewer).toContain('Verdict: APPROVE');
  });

  it('keeps the classic five-role parse unchanged when no UT headings exist', () => {
    const doc = ['## QA', 'Verdict: FAIL', '', '## Reviewer', 'Verdict: APPROVE'].join('\n');
    const memory = parseFlowMemory(doc);
    expect(memory.qa).toBe('Verdict: FAIL');
    expect(memory.qa_automation).toBe('');
    expect(memory.coverage_verify).toBe('');
  });

  it('anchors on the LAST matching section after a qa_fail loopback repeat', () => {
    const doc = [
      '## QA - Coverage Verification (PASS/FAIL)',
      'Verdict: FAIL',
      '',
      '## Coder',
      '- second attempt',
      '',
      '## QA - Coverage Verification (PASS/FAIL)',
      'Verdict: PASS',
    ].join('\n');
    expect(extractLastSection(doc, '## QA - Coverage Verification')).toBe('Verdict: PASS');
    expect(parseFlowMemory(doc).coverage_verify).toBe('Verdict: PASS');
  });

  it('sectionHeadline lifts the first content line of a UT section', () => {
    const memory = parseFlowMemory(UT_DOC);
    expect(sectionHeadline(memory.qa_automation)).toBe(
      'Triaged 3 failing suites; 2 change-induced.'
    );
  });
});
