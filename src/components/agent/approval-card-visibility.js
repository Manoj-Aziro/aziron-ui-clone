export function shouldShowHumanApprovalCard({
  awaitingApproval,
  awaitingApprovalNodeType,
  isApprovalActionPending,
}) {
  return Boolean(
    awaitingApproval && awaitingApprovalNodeType === 'human_approval' && !isApprovalActionPending
  );
}
