import { Lock } from 'lucide-react';

/**
 * Read-only banner shown at the top of the model / database / tool dropdowns when
 * an agent is attached. The agent brings its own model, tools and databases, so
 * these selectors are locked but still openable so the user can inspect them.
 */
export function AgentManagedSelectorNotice() {
  return (
    <div className="flex items-start gap-2 border-b border-border px-3 py-2 text-xs text-muted-foreground">
      <Lock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
      <span>Managed by the selected agent. Detach the agent to change this.</span>
    </div>
  );
}

export default AgentManagedSelectorNotice;
