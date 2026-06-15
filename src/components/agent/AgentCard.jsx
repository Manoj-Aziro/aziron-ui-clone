import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import PropTypes from 'prop-types';

import { AgentIcon } from '@/components/agent-icon';
import { AgentActions } from '@/components/agent/AgentActions';
import { AgentStatusDot, AgentVisibilityBadge } from '@/components/agent/AgentVisibilityBadge';
import { ProviderIcon } from '@/components/icons/provider-icon';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { getAgentAvatar } from '@/utils/agent-assets';
import { formatCreatedDate } from '@/utils/agent-util';

function AgentCardComponent({ agent, isSelected = false, onSelect }) {
  const { t } = useTranslation('agents');
  const agentName = agent.name || t('untitledAgent');
  const hasDescription = Boolean(agent.description);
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
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-pressed={onSelect ? isSelected : undefined}
      onClick={onSelect ? handleSelect : undefined}
      onKeyDown={onSelect ? handleKeyDown : undefined}
      data-testid={`agent-card-${agent.id}`}
      className={cn(
        'group relative flex h-full w-full flex-col overflow-hidden rounded-lg border border-border/70 bg-card p-4 shadow-sm transition-all',
        onSelect &&
          'cursor-pointer hover:border-border hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        isSelected && 'border-ring/40 bg-sidebar shadow-md ring-1 ring-ring'
      )}
    >
      <div
        aria-hidden
        className={cn(
          'absolute inset-x-0 top-0 h-[3px] rounded-t-lg bg-primary/70 transition-opacity duration-200',
          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        )}
      />

      <CardHeader className="flex flex-1 flex-col gap-2 p-0">
        <div className="flex items-start gap-3">
          <AgentIcon avatar={avatar} />

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <AgentStatusDot status={agent.status} />
              <CardTitle className="truncate text-base font-semibold tracking-tight">
                {agentName}
              </CardTitle>
            </div>
            <AgentVisibilityBadge visibility={agent.visibility} />
          </div>

          <AgentActions
            agent={agent}
            isSelected={isSelected}
            triggerClassName="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 data-[state=open]:opacity-100"
          />
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <CardDescription
              tabIndex={0}
              className={cn(
                'line-clamp-2 break-words text-sm leading-5',
                !hasDescription && 'italic text-muted-foreground/70'
              )}
            >
              {hasDescription ? agent.description : t('noDescription')}
            </CardDescription>
          </TooltipTrigger>
        </Tooltip>
      </CardHeader>

      <Separator className="my-3" />

      <CardFooter className="flex min-w-0 items-center justify-between gap-2 p-0 text-xs text-muted-foreground">
        <span className="truncate">{createdDate || ''}</span>
        {(providerLabel || modelLabel) && (
          <span className="flex shrink-0 items-center gap-1.5">
            {providerLabel && (
              <ProviderIcon className="h-4 w-4" provider={providerLabel.toLowerCase()} />
            )}
            {modelLabel && <span className="truncate">{modelLabel}</span>}
          </span>
        )}
      </CardFooter>
    </Card>
  );
}

AgentCardComponent.propTypes = {
  agent: PropTypes.object.isRequired,
  isSelected: PropTypes.bool,
  onSelect: PropTypes.func,
};

export const AgentCard = memo(AgentCardComponent);
