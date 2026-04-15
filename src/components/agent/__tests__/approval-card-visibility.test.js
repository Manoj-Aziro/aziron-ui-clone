import { describe, expect, it } from 'vitest';

import { shouldShowHumanApprovalCard } from '../approval-card-visibility';

describe('shouldShowHumanApprovalCard', () => {
  it('shows the card for a pending human approval when no action is in flight', () => {
    expect(
      shouldShowHumanApprovalCard({
        awaitingApproval: { executionId: 'exec-1', nodeId: 'approval-1' },
        awaitingApprovalNodeType: 'human_approval',
        isApprovalActionPending: false,
      })
    ).toBe(true);
  });

  it('hides the card immediately once the current approval action is being submitted', () => {
    expect(
      shouldShowHumanApprovalCard({
        awaitingApproval: { executionId: 'exec-1', nodeId: 'approval-1' },
        awaitingApprovalNodeType: 'human_approval',
        isApprovalActionPending: true,
      })
    ).toBe(false);
  });

  it('does not show the card for non-human approval prompts', () => {
    expect(
      shouldShowHumanApprovalCard({
        awaitingApproval: { executionId: 'exec-1', nodeId: 'input-1' },
        awaitingApprovalNodeType: 'text_input',
        isApprovalActionPending: false,
      })
    ).toBe(false);
  });
});
