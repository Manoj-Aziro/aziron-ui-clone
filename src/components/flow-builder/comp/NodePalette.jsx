import { useState } from 'react';
import { IconChevronDown } from '@tabler/icons-react';
import { AgentIcon } from '@/components/agent-icon';
import { getAgentAvatar } from '@/utils/agent-assets';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import downloadIcon from '@/assets/png/download.png';
import uploadIcon from '@/assets/png/upload.png';

/**
 * NodePalette Component
 * Displays agents and tools in a collapsible accordion UI
 * Only one section can be open at a time
 */
export function NodePalette({
  agents = [],
  toolCategories = [],
  vaults = [],
  knowledgeHub = [],
  isLoadingAgents = false,
  isLoadingTools = false,
  isLoadingVaults = false,
  isLoadingKnowledgeHub = false,
  agentError = null,
  toolError = null,
  vaultError = null,
  knowledgeHubError = null,
  searchQuery = '',
  onNodeSelect,
}) {
  const [openSection, setOpenSection] = useState('agents');

  const handleSectionToggle = (section) => {
    setOpenSection((prev) => (prev === section ? null : section));
  };

  // Filter agents based on search
  const filteredAgents = agents.filter((agent) =>
    searchQuery.trim() === ''
      ? true
      : (agent.name || '').toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  // Filter vaults based on search
  const filteredVaults = vaults.filter((vault) =>
    searchQuery.trim() === ''
      ? true
      : (vault.key || '').toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
        (vault.description || '').toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  // Filter knowledgeHub based on search
  const filteredKnowledgeHub = knowledgeHub.filter((db) =>
    searchQuery.trim() === ''
      ? true
      : (db.name || '').toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
        (db.description || '').toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  // Check if there are any results
  const hasResults =
    filteredAgents.length > 0 ||
    filteredVaults.length > 0 ||
    filteredKnowledgeHub.length > 0 ||
    toolCategories.some((category) =>
      category.tools.some(
        (tool) =>
          searchQuery.trim() === '' ||
          (tool.label || '').toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
          (tool.description || '').toLowerCase().includes(searchQuery.trim().toLowerCase())
      )
    );

  if (isLoadingAgents || isLoadingTools || isLoadingVaults || isLoadingKnowledgeHub) {
    return <div className="text-center py-8 text-muted-foreground">Loading nodes...</div>;
  }

  if (agentError || toolError || vaultError || knowledgeHubError) {
    return (
      <div className="text-center py-8 text-destructive">
        {agentError || toolError || vaultError || knowledgeHubError}
      </div>
    );
  }

  return (
    <>
      {/* Agents Section */}
      {filteredAgents.length > 0 && (
        <Collapsible
          open={openSection === 'agents'}
          onOpenChange={() => handleSectionToggle('agents')}
          className="mb-4"
        >
          <CollapsibleTrigger className="flex items-center justify-between w-full px-2 py-2 text-sm font-semibold text-foreground hover:bg-accent rounded-md transition-colors">
            <span>Agents ({filteredAgents.length})</span>
            <IconChevronDown
              className={cn(
                'h-4 w-4 transition-transform duration-200',
                openSection === 'agents' && 'rotate-180'
              )}
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2">
            <div className="grid grid-cols-3 gap-3 px-1">
              {filteredAgents.map((agent) => (
                <AgentNodeCard
                  key={agent.id}
                  agent={agent}
                  onSelect={() => onNodeSelect('agent', agent)}
                />
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}

      {/* Tool Categories */}
      {toolCategories.map((category) => {
        const filteredTools = category.tools.filter(
          (tool) =>
            searchQuery.trim() === '' ||
            (tool.label || '').toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
            (tool.description || '').toLowerCase().includes(searchQuery.trim().toLowerCase())
        );

        if (filteredTools.length === 0) return null;

        return (
          <Collapsible
            key={category.category}
            open={openSection === category.category}
            onOpenChange={() => handleSectionToggle(category.category)}
            className="mb-4"
          >
            <CollapsibleTrigger className="flex items-center justify-between w-full px-2 py-2 text-sm font-semibold text-foreground hover:bg-accent rounded-md transition-colors">
              <span>
                {category.categoryLabel} ({filteredTools.length})
              </span>
              <IconChevronDown
                className={cn(
                  'h-4 w-4 transition-transform duration-200',
                  openSection === category.category && 'rotate-180'
                )}
              />
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-2">
              <div className="grid grid-cols-3 gap-3 px-1">
                {filteredTools.map((tool) => (
                  <ToolNodeCard
                    key={tool.value}
                    tool={tool}
                    onSelect={() => onNodeSelect('tool', tool)}
                  />
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>
        );
      })}

      {/* Vaults Section */}
      {filteredVaults.length > 0 && (
        <Collapsible
          open={openSection === 'vaults'}
          onOpenChange={() => handleSectionToggle('vaults')}
          className="mb-4"
        >
          <CollapsibleTrigger className="flex items-center justify-between w-full px-2 py-2 text-sm font-semibold text-foreground hover:bg-accent rounded-md transition-colors">
            <span>Vaults ({filteredVaults.length})</span>
            <IconChevronDown
              className={cn(
                'h-4 w-4 transition-transform duration-200',
                openSection === 'vaults' && 'rotate-180'
              )}
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2">
            <div className="grid grid-cols-3 gap-3 px-1">
              {filteredVaults.map((vault) => (
                <VaultNodeCard
                  key={vault.key}
                  vault={vault}
                  onSelect={() => onNodeSelect('vault', vault)}
                />
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}

      {/* Knowledge Hub Section */}
      {filteredKnowledgeHub.length > 0 && (
        <Collapsible
          open={openSection === 'knowledgeHub'}
          onOpenChange={() => handleSectionToggle('knowledgeHub')}
          className="mb-4"
        >
          <CollapsibleTrigger className="flex items-center justify-between w-full px-2 py-2 text-sm font-semibold text-foreground hover:bg-accent rounded-md transition-colors">
            <span>Knowledge Hub ({filteredKnowledgeHub.length})</span>
            <IconChevronDown
              className={cn(
                'h-4 w-4 transition-transform duration-200',
                openSection === 'knowledgeHub' && 'rotate-180'
              )}
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2">
            <div className="grid grid-cols-3 gap-3 px-1">
              {filteredKnowledgeHub.map((db) => (
                <KnowledgeHubNodeCard
                  key={db.id}
                  database={db}
                  onSelect={() => onNodeSelect('knowledgeHub', db)}
                />
              ))}
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}

      {/* No results message */}
      {searchQuery.trim() !== '' && !hasResults && (
        <div className="text-center py-8 text-muted-foreground">
          No nodes or tools found matching &quot;{searchQuery}&quot;
        </div>
      )}
    </>
  );
}

/**
 * AgentNodeCard Component
 * Renders a single agent node card
 */
function AgentNodeCard({ agent, onSelect }) {
  let avatarNode;

  // Handle mock/special node types
  if (agent.avatar === 'input-icon') {
    avatarNode = <AgentIcon avatar={{ type: 'icon', icon: downloadIcon, alt: 'Input' }} />;
  } else if (agent.avatar === 'output-icon') {
    avatarNode = <AgentIcon avatar={{ type: 'icon', icon: uploadIcon, alt: 'Output' }} />;
  }
  // Handle agent with existing agentAvatar object
  else if (agent.agentAvatar) {
    avatarNode = <AgentIcon avatar={agent.agentAvatar} />;
  }
  // Fallback: generate avatar from agent data
  else {
    const avatar = getAgentAvatar(agent);
    avatarNode = <AgentIcon avatar={avatar} />;
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex items-center gap-2 p-2 border rounded-lg transition-colors hover:bg-accent hover:border-accent-foreground text-left h-[56px]'
      )}
    >
      <div className="flex items-center justify-center w-8 h-8 rounded-md flex-shrink-0">
        {avatarNode}
      </div>
      <div className="flex-1 min-w-0">
        <span className="text-xs font-medium block truncate">{agent.name || 'Untitled agent'}</span>
      </div>
    </button>
  );
}

/**
 * ToolNodeCard Component
 * Renders a single tool node card
 */
function ToolNodeCard({ tool, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex items-center gap-2 p-2 border rounded-lg transition-colors hover:bg-accent hover:border-accent-foreground text-left h-[56px]'
      )}
      title={tool.description}
    >
      <div className="flex items-center justify-center w-8 h-8 rounded-md flex-shrink-0 bg-primary/10">
        <span className="text-base">🔧</span>
      </div>
      <div className="flex-1 min-w-0">
        <span className="text-xs font-medium block truncate">{tool.label}</span>
      </div>
    </button>
  );
}

/**
 * VaultNodeCard Component
 * Renders a single vault node card
 */
function VaultNodeCard({ vault, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex items-center gap-2 p-2 border rounded-lg transition-colors hover:bg-accent hover:border-accent-foreground text-left h-[56px]'
      )}
      title={vault.description || vault.key}
    >
      <div className="flex items-center justify-center w-8 h-8 rounded-md flex-shrink-0 bg-primary/10">
        <span className="text-base">🔐</span>
      </div>
      <div className="flex-1 min-w-0">
        <span className="text-xs font-medium block truncate">{vault.key}</span>
      </div>
    </button>
  );
}

/**
 * KnowledgeHubNodeCard Component
 * Renders a single knowledge hub/vector database node card
 */
function KnowledgeHubNodeCard({ database, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex items-center gap-2 p-2 border rounded-lg transition-colors hover:bg-accent hover:border-accent-foreground text-left h-[56px]'
      )}
      title={database.description || database.name}
    >
      <div className="flex items-center justify-center w-8 h-8 rounded-md flex-shrink-0 bg-primary/10">
        <span className="text-base">🗄️</span>
      </div>
      <div className="flex-1 min-w-0">
        <span className="text-xs font-medium block truncate">{database.name}</span>
      </div>
    </button>
  );
}
