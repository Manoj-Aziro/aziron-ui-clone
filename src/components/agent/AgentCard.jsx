import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import PropTypes from 'prop-types';

import { AgentIcon } from '@/components/agent-icon';
import { AgentActions } from '@/components/agent/AgentActions';
import { AgentVisibilityBadge } from '@/components/agent/AgentVisibilityBadge';
import { ProviderIcon } from '@/components/icons/provider-icon';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { getAgentAvatar } from '@/utils/agent-assets';
import { formatCreatedDate } from '@/utils/agent-util';

function AgentCardComponent({ agent, isSelected = false, onSelect }) {
  const { t } = useTranslation('agents');
  const agentName = agent.name || t('untitledAgent');
  const hasDescription = Boolean(agent.description?.trim());
  const isActive = String(agent.status || '').toLowerCase() === 'active';
  const providerLabel = agent.provider;
  const modelLabel = agent.model?.replace(/-\d{8}$/, '');
  const avatar = getAgentAvatar(agent);
  const createdDate = formatCreatedDate(agent.created_at);

  const handleSelect = () => onSelect?.(agent);

  const handleKeyDown = (event) => {
    if (!onSelect) return;
    if (event.currentTarget !== event.target) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(agent);
    }
  };

  return (
    <Card
      hoverable={false}
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-pressed={onSelect ? isSelected : undefined}
      onClick={onSelect ? handleSelect : undefined}
      onKeyDown={onSelect ? handleKeyDown : undefined}
      data-testid={`agent-card-${agent.id}`}
      className={cn(
        'group relative flex h-full min-h-[10.25rem] flex-col gap-2 overflow-hidden rounded-xl border-border bg-card p-4 shadow-sm transition-all duration-200',
        onSelect &&
          'cursor-pointer hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        isSelected && 'shadow-md ring-2 ring-primary/20',
        isSelected && onSelect && 'hover:scale-[1.02]'
      )}
    >
      {!isSelected && (
        <span
          aria-hidden
          className={cn(
            'absolute inset-x-0 top-0 h-[2.5px] rounded-t-xl opacity-0 transition-opacity duration-200 group-hover:opacity-100',
            isActive
              ? 'bg-gradient-to-r from-emerald-500 to-emerald-500/50'
              : 'bg-gradient-to-r from-muted-foreground to-muted-foreground/50'
          )}
        />
      )}

      <div className="flex items-start gap-2">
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

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <p className="flex-1 truncate text-sm font-semibold leading-5 text-foreground">
              {agentName}
            </p>
            <AgentActions
              agent={agent}
              isSelected={isSelected}
              triggerClassName="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100"
            />
          </div>

          <AgentVisibilityBadge visibility={agent.visibility} />

          <p
            className={cn(
              'line-clamp-3 text-xs leading-4 text-muted-foreground',
              !hasDescription && 'italic'
            )}
          >
            {hasDescription ? agent.description : t('noDescription')}
          </p>
        </div>
      </div>

      <Separator className="mt-auto" />

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="whitespace-nowrap font-medium">{createdDate || ''}</span>
        {(providerLabel || modelLabel) && (
          <div className="flex items-center gap-1">
            {providerLabel && (
              <ProviderIcon className="size-3" provider={providerLabel.toLowerCase()} />
            )}
            {modelLabel && <span className="whitespace-nowrap font-medium">{modelLabel}</span>}
          </div>
        )}
      </div>
    </Card>
  );
}

AgentCardComponent.propTypes = {
  agent: PropTypes.object.isRequired,
  isSelected: PropTypes.bool,
  onSelect: PropTypes.func,
};

export const AgentCard = memo(AgentCardComponent);
