import { useMemo } from 'react';
import PropTypes from 'prop-types';

import { cn } from '@/lib/utils';
import {
  SignalReferenceContext,
  resolveSignalReference,
  useSignalReferenceIncident,
} from '@/components/signal/signalReferenceState';

export function SignalReferenceProvider({ incident, claimVerdict = 'unverified', children }) {
  const value = useMemo(
    () => ({ incident: incident || null, claimVerdict }),
    [incident, claimVerdict]
  );
  return (
    <SignalReferenceContext.Provider value={value}>{children}</SignalReferenceContext.Provider>
  );
}

SignalReferenceProvider.propTypes = {
  incident: PropTypes.object,
  claimVerdict: PropTypes.string,
  children: PropTypes.node,
};

export default function SignalReference({ reference, className }) {
  const incident = useSignalReferenceIncident();
  const resolved = resolveSignalReference(incident, reference);
  const sharedClass = cn('rounded border px-1.5 py-0.5 font-mono text-[8.5px]', className);

  if (!resolved.resolved) {
    return (
      <span
        aria-label={`${reference} unresolved citation`}
        title="Unresolved citation: this reference is not present on the loaded incident"
        data-signal-reference-resolved="false"
        className={cn(
          sharedClass,
          'border-amber-300/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
        )}
      >
        {reference} · unresolved
      </span>
    );
  }

  return (
    <a
      href={resolved.href}
      aria-label={`${resolved.kind} citation ${reference}`}
      data-signal-reference-resolved="true"
      className={cn(
        sharedClass,
        'underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
      )}
    >
      {reference}
    </a>
  );
}

SignalReference.propTypes = {
  reference: PropTypes.string.isRequired,
  className: PropTypes.string,
};
