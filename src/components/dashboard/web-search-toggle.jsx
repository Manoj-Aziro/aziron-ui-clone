import PropTypes from 'prop-types';
import { Globe } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

function WebSearchToggle({ enabled, onToggle, className, disabled }) {
  const label = enabled ? 'Web search on' : 'Web search off';
  const tooltipLabel = disabled ? 'Managed by the selected agent' : label;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={label}
          aria-pressed={enabled}
          disabled={disabled}
          onClick={() => onToggle(!enabled)}
          className={cn(
            'h-10 w-10 flex-shrink-0 rounded-full text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground',
            enabled && 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary',
            className
          )}
        >
          <Globe className="h-4 w-4" strokeWidth={1.75} />
          <span className="sr-only">{label}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top">{tooltipLabel}</TooltipContent>
    </Tooltip>
  );
}

WebSearchToggle.propTypes = {
  enabled: PropTypes.bool,
  onToggle: PropTypes.func.isRequired,
  className: PropTypes.string,
  disabled: PropTypes.bool,
};

WebSearchToggle.defaultProps = {
  enabled: false,
  className: '',
  disabled: false,
};

export default WebSearchToggle;
