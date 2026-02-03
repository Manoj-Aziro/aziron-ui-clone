import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { NodePalette } from './NodePalette';

/**
 * AddNodeDialog Component
 * Modal dialog for selecting and adding nodes to the flow
 */
export function AddNodeDialog({
  isOpen,
  onClose,
  agents,
  toolCategories,
  vaults,
  knowledgeHub,
  isLoadingAgents,
  isLoadingTools,
  isLoadingVaults,
  isLoadingKnowledgeHub,
  agentError,
  toolError,
  vaultError,
  knowledgeHubError,
  searchQuery,
  onSearchChange,
  onNodeSelect,
}) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="bg-card text-foreground max-w-5xl">
        <DialogHeader>
          <DialogTitle>Node Palette</DialogTitle>
          <DialogDescription>
            Select a node to insert between the connected steps.
          </DialogDescription>
        </DialogHeader>

        {/* Search Input */}
        <div className="mb-2">
          <input
            type="text"
            className="w-1/3 px-3 py-2 border rounded focus:outline-none focus:ring-1 focus:ring-primary focus:ring-offset-1 bg-background text-foreground"
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            autoFocus
          />
        </div>

        {/* Node Palette with Scrollable Container */}
        <div className="h-[400px] overflow-y-auto p-1">
          <NodePalette
            agents={agents}
            toolCategories={toolCategories}
            vaults={vaults}
            knowledgeHub={knowledgeHub}
            isLoadingAgents={isLoadingAgents}
            isLoadingTools={isLoadingTools}
            isLoadingVaults={isLoadingVaults}
            isLoadingKnowledgeHub={isLoadingKnowledgeHub}
            agentError={agentError}
            toolError={toolError}
            vaultError={vaultError}
            knowledgeHubError={knowledgeHubError}
            searchQuery={searchQuery}
            onNodeSelect={onNodeSelect}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
