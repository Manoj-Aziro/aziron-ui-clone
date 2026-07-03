import { describe, expect, it } from 'vitest';
import { Code2, FlaskConical, Gauge } from 'lucide-react';

import { FLOW_MODE, UT_NODE, visualFor } from '../PulseFlowTimeline';

describe('visualFor', () => {
  it('gives the UT stages first-class visuals keyed by node_id (both run as mode qa)', () => {
    const triage = visualFor('qa_automation', 'qa');
    expect(triage.label).toBe('QA Automation');
    expect(triage.role).toBe('coverage triage · read tests');
    expect(triage.Icon).toBe(FlaskConical);

    const verify = visualFor('coverage_verify', 'qa');
    expect(verify.label).toBe('Coverage Verify');
    expect(verify.role).toBe('independent rerun · PASS/FAIL');
    expect(verify.Icon).toBe(Gauge);

    // the two qa-mode stages must NOT collapse into the same presentation
    expect(triage).not.toBe(verify);
    expect(triage).toBe(UT_NODE.qa_automation);
  });

  it('keeps the builtin five-stage visuals byte-identical', () => {
    for (const mode of ['architect', 'rca', 'coder', 'qa', 'reviewer']) {
      expect(visualFor(mode, mode)).toBe(FLOW_MODE[mode]);
    }
    // and a builtin resolved by mode only (custom node id sharing a builtin mode label path)
    expect(visualFor(undefined, 'coder')).toBe(FLOW_MODE.coder);
  });

  it('falls back to the backend graph node label (titleized) for unknown nodes', () => {
    const v = visualFor('lint_gate', 'custom_mode', 'lint gate');
    expect(v.label).toBe('Lint Gate');
    expect(v.Icon).toBe(Code2); // unknown mode → generic icon
  });

  it('gives a labeled unknown node a mode-derived icon (label beats the bare mode map)', () => {
    const v = visualFor('security_scan', 'qa', 'security scan');
    expect(v.label).toBe('Security Scan');
    expect(v.Icon).toBe(FLOW_MODE.qa.Icon); // mode-derived icon, not the literal Stage glyph
  });

  it('resolves an unlabeled unknown node by its mode (existing behavior preserved)', () => {
    expect(visualFor('security_scan', 'qa')).toBe(FLOW_MODE.qa);
  });

  it('still returns the generic fallback when nothing at all is known', () => {
    const v = visualFor(undefined, undefined);
    expect(v.label).toBe('Stage');
    expect(v.Icon).toBe(Code2);
  });
});
