import PropTypes from 'prop-types';
import { AlertTriangle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const STATUS_STYLES = {
  ok: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  fallback: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  error: 'bg-red-500/10 text-red-600 dark:text-red-400',
  blocked: 'bg-muted text-muted-foreground',
};

export function StatusChip({ status }) {
  const cls = STATUS_STYLES[status] ?? STATUS_STYLES.blocked;
  return (
    <span
      className={cn(
        'inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize',
        cls
      )}
    >
      {status || 'unknown'}
    </span>
  );
}

StatusChip.propTypes = {
  status: PropTypes.string,
};

// Provider identity colors (dot + name pairs, mirrored from the console's
// visual language). Unknown providers fall back to a neutral dot.
const PROVIDER_DOT_STYLES = {
  anthropic: 'bg-blue-500',
  openai: 'bg-emerald-500',
  cohere: 'bg-orange-500',
  ollama: 'bg-violet-500',
};

export function ProviderLabel({ provider, name }) {
  const key = String(provider || '').toLowerCase();
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span
        className={cn(
          'h-2 w-2 flex-none rounded-[3px]',
          PROVIDER_DOT_STYLES[key] ?? 'bg-muted-foreground/50'
        )}
        aria-hidden="true"
      />
      {name || provider || '—'}
    </span>
  );
}

ProviderLabel.propTypes = {
  provider: PropTypes.string,
  name: PropTypes.node,
};

export function HarnessLoading({ label = 'Loading…' }) {
  return <p className="p-6 text-sm text-muted-foreground">{label}</p>;
}

HarnessLoading.propTypes = {
  label: PropTypes.string,
};

export function HarnessError({ message, onRetry }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-6">
      <p className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
        <AlertTriangle className="h-4 w-4 text-amber-600" />
        {message || 'The Harness gateway is unreachable.'}
      </p>
      <p className="text-xs text-muted-foreground">
        In development, start the gateway with <span className="font-mono">cmd/harness-dev</span> on
        port 8090.
      </p>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

HarnessError.propTypes = {
  message: PropTypes.string,
  onRetry: PropTypes.func,
};

export function HarnessEmpty({ message }) {
  return <p className="p-6 text-sm text-muted-foreground">{message}</p>;
}

HarnessEmpty.propTypes = {
  message: PropTypes.string,
};
