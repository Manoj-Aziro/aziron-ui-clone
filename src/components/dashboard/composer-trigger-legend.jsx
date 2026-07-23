import PropTypes from 'prop-types';

import { cn } from '@/lib/utils';

function LegendKey({ children }) {
  return (
    <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs leading-5 text-foreground">
      {children}
    </kbd>
  );
}

LegendKey.propTypes = { children: PropTypes.node };

/**
 * Hint shown below the chat input describing the composer trigger characters
 * (agents/skills via `/`, skills-only via `$`, teammates via `@`) plus the basic
 * keyboard shortcuts — mirrors the legend in the "design 3" prototype.
 */
export function ComposerTriggerLegend({ className }) {
  return (
    <div
      className={cn(
        'mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground',
        className
      )}
    >
      <span className="flex items-center gap-1.5">
        <LegendKey>/</LegendKey> agents &amp; skills
      </span>
      <span className="flex items-center gap-1.5">
        <LegendKey>$</LegendKey> skills only
      </span>
      <span className="flex items-center gap-1.5">
        <LegendKey>@</LegendKey> mention
      </span>
      <span className="flex items-center gap-1">
        <LegendKey>↑</LegendKey>
        <LegendKey>↓</LegendKey> navigate
      </span>
      <span className="flex items-center gap-1.5">
        <LegendKey>↵</LegendKey> select
      </span>
    </div>
  );
}

ComposerTriggerLegend.propTypes = { className: PropTypes.string };

export default ComposerTriggerLegend;
