import { Globe, Lock } from 'lucide-react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function AgentVisibilityBadge({ visibility }) {
  const { t } = useTranslation('agents');
  const isPublic = visibility === 'public';
  const Icon = isPublic ? Globe : Lock;

  return (
    <Badge
      variant="outline"
      data-testid="agent-visibility-badge"
      className={cn(
        'h-6 w-fit gap-1 rounded-full px-2 py-0 text-xs font-semibold',
        isPublic
          ? 'border-primary/35 bg-primary/10 text-primary dark:bg-primary/15'
          : 'border-border bg-muted/80 text-muted-foreground'
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      {isPublic ? t('visibilityPublic') : t('visibilityPrivate')}
    </Badge>
  );
}

AgentVisibilityBadge.propTypes = {
  visibility: PropTypes.string,
};
