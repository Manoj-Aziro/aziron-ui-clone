import PropTypes from 'prop-types';

import { ProviderIcon } from '@/components/icons/provider-icon';
import { cn } from '@/lib/utils';

const ALL_TARGETS = ['claude', 'codex', 'copilot', 'cursor', 'aziron'];
const TARGET_LABELS = {
  claude: 'Claude',
  codex: 'Codex',
  copilot: 'GitHub Copilot',
  cursor: 'Cursor',
  aziron: 'Aziron',
};

/**
 * TargetIconStack renders a stacked set of provider/agent avatars showing which
 * AI tools a skill supports. An empty `targets` list means "all targets" (the
 * product default), so legacy skills show the full set.
 */
export function TargetIconStack({ targets, max = 5, className }) {
  const requested = Array.isArray(targets) && targets.length > 0 ? targets : ALL_TARGETS;
  const known = requested
    .map((t) => String(t || '').toLowerCase())
    .filter((t) => ALL_TARGETS.includes(t));

  if (known.length === 0) {
    return null;
  }

  const shown = known.slice(0, max);
  const overflow = known.length - shown.length;
  const label = `Supports ${known.map((t) => TARGET_LABELS[t] || t).join(', ')}`;

  return (
    <div className={cn('flex items-center', className)} role="img" aria-label={label} title={label}>
      {shown.map((target, index) => (
        <span
          key={target}
          className={cn(
            'flex size-5 items-center justify-center rounded-full bg-background ring-2 ring-card',
            index > 0 && '-ml-1.5'
          )}
        >
          <ProviderIcon provider={target} className="size-3.5" />
        </span>
      ))}
      {overflow > 0 ? (
        <span className="-ml-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1 text-[9px] font-semibold text-muted-foreground ring-2 ring-card">
          +{overflow}
        </span>
      ) : null}
    </div>
  );
}

TargetIconStack.propTypes = {
  targets: PropTypes.arrayOf(PropTypes.string),
  max: PropTypes.number,
  className: PropTypes.string,
};
