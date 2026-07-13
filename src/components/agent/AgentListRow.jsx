import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import PropTypes from 'prop-types';

import { AgentIcon } from '@/components/agent-icon';
import { AgentActions } from '@/components/agent/AgentActions';
import { AgentVisibilityBadge } from '@/components/agent/AgentVisibilityBadge';
import { ProviderIcon } from '@/components/icons/provider-icon';
import { cn } from '@/lib/utils';
import { getAgentAvatar } from '@/utils/agent-assets';
import { formatCreatedDate } from '@/utils/agent-util';

function AgentListRowComponent({ agent, isSelected = false, onSelect }) {
  const { t } = useTranslation('agents');
  const agentName = agent.name || t('untitledAgent');
  const hasDescription = Boolean(agent.description?.trim());
  const isActive = String(agent.status || '').toLowerCase() === 'active';
  const providerLabel = agent.provider;
  const modelLabel = agent.model?.replace(/-\d{8}$/, '');
  const avatar = getAgentAvatar(agent);
  const createdDate = formatCreatedDate(agent.created_at);

  const handleSelect = () => onSelect?.(agent);

  const rowClassName = cn(
    'group flex items-center gap-3 rounded-lg border border-border/70 bg-card p-3 shadow-sm transition-all',
    onSelect &&
      'cursor-pointer hover:border-border hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    isSelected && 'border-ring/40 bg-sidebar ring-1 ring-ring'
  );

  const rowContent = (
    <>
      <div className="relative shrink-0">
        <AgentIcon avatar={avatar} />
        <span
          aria-hidden
          title={isActive ? 'Active' : 'Disabled'}
          className={cn(
            'absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-card',
            isActive ? 'bg-emerald-500' : 'bg-muted-foreground'
          )}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold tracking-tight text-foreground">
            {agentName}
          </span>
          <AgentVisibilityBadge visibility={agent.visibility} />
        </div>
        <p
          className={cn(
            'mt-0.5 truncate text-sm text-muted-foreground',
            !hasDescription && 'italic text-muted-foreground/70'
          )}
        >
          {hasDescription ? agent.description : t('noDescription')}
        </p>
      </div>

      {(providerLabel || modelLabel) && (
        <span className="hidden shrink-0 items-center gap-1.5 text-xs text-muted-foreground md:flex">
          {providerLabel && (
            <ProviderIcon className="h-4 w-4" provider={providerLabel.toLowerCase()} />
          )}
          {modelLabel && <span>{modelLabel}</span>}
        </span>
      )}

      {createdDate && (
        <span className="hidden shrink-0 text-xs text-muted-foreground lg:block">
          {createdDate}
        </span>
      )}
    </>
  );

  if (onSelect) {
    return (
      <div className="relative">
        <button
          type="button"
          aria-pressed={isSelected}
          aria-label={agentName}
          onClick={handleSelect}
          data-testid={`agent-row-${agent.id}`}
          className={cn(rowClassName, 'w-full appearance-none pr-12 text-left font-[inherit]')}
        >
          {rowContent}
        </button>

        <div className="absolute right-3 top-1/2 -translate-y-1/2">
          <AgentActions agent={agent} isSelected={isSelected} />
        </div>
      </div>
    );
  }

  return (
    <div data-testid={`agent-row-${agent.id}`} className={rowClassName}>
      {rowContent}

      <AgentActions agent={agent} isSelected={isSelected} />
    </div>
  );
}

AgentListRowComponent.propTypes = {
  agent: PropTypes.object.isRequired,
  isSelected: PropTypes.bool,
  onSelect: PropTypes.func,
};

export const AgentListRow = memo(AgentListRowComponent);
