import { AlertCircle } from 'lucide-react';
import PropTypes from 'prop-types';

export function NotificationFetchErrorState({ title, message, retryLabel, onRetry }) {
  return (
    <div className="flex h-48 flex-col items-center justify-center gap-3 px-6 text-center">
      <AlertCircle className="size-8 text-[#ef4444]" />
      <div>
        <p className="text-sm font-medium text-[#475569] dark:text-[#94a3b8]">{title}</p>
        <p className="mt-1 text-xs text-[#94a3b8] dark:text-[#64748b]">{message}</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex h-8 items-center rounded-[6px] border border-[#e2e8f0] px-3 text-sm font-medium text-[#374151] transition-colors hover:bg-[#f8fafc] dark:border-[#334155] dark:text-[#cbd5e1] dark:hover:bg-[#334155]"
      >
        {retryLabel}
      </button>
    </div>
  );
}

export function NotificationFetchErrorBanner({ message, retryLabel, onRetry }) {
  return (
    <div className="mx-4 my-3 flex items-center justify-between gap-3 rounded-[8px] border border-[#fecaca] bg-[#fef2f2] px-3 py-2 dark:border-[#7f1d1d] dark:bg-[#3b0a0a]">
      <p className="text-xs text-[#991b1b] dark:text-[#fca5a5]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="shrink-0 text-xs font-semibold text-[#b91c1c] transition-colors hover:text-[#991b1b] dark:text-[#fca5a5] dark:hover:text-[#fecaca]"
      >
        {retryLabel}
      </button>
    </div>
  );
}

NotificationFetchErrorState.propTypes = {
  title: PropTypes.string,
  message: PropTypes.string,
  retryLabel: PropTypes.string,
  onRetry: PropTypes.func,
};

NotificationFetchErrorBanner.propTypes = {
  message: PropTypes.string,
  retryLabel: PropTypes.string,
  onRetry: PropTypes.func,
};
