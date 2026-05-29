import PropTypes from 'prop-types';
import { Globe2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

function WebSearchToggle({ enabled, onToggle }) {
  const label = enabled ? 'Web search on' : 'Web search off';

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={label}
          aria-pressed={enabled}
          onClick={() => onToggle(!enabled)}
          className={cn(
            'relative flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-background text-foreground shadow-none transition-colors hover:bg-muted/40 sm:w-auto sm:justify-start sm:gap-2 sm:rounded-lg sm:px-3 sm:py-1 sm:text-sm sm:hover:bg-background ring-0 focus-visible:ring-0 focus-visible:ring-offset-0 focus:ring-0 focus:ring-offset-0 outline-none',
            enabled
              ? 'border-transparent bg-[#4468AE] text-white shadow-sm sm:border-transparent'
              : null
          )}
        >
          <Globe2 className="h-4 w-4" />
          <span className="sr-only">{label}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

WebSearchToggle.propTypes = {
  enabled: PropTypes.bool,
  onToggle: PropTypes.func.isRequired,
};

WebSearchToggle.defaultProps = {
  enabled: false,
};

export default WebSearchToggle;
