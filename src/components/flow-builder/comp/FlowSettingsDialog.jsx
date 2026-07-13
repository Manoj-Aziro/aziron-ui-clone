import PropTypes from 'prop-types';

export function FlowSettingsDialog({
  open,
  descriptionDraft,
  setDescriptionDraft,
  onClose,
  onSave,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center">
      <button
        type="button"
        aria-label="Close flow settings"
        className="absolute inset-0 bg-black/30 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className="relative w-[420px] overflow-hidden rounded-2xl bg-card dark:bg-[#111827]"
        style={{ boxShadow: '0 24px 60px rgba(0,0,0,0.18), 0 4px 16px rgba(0,0,0,0.08)' }}
      >
        <div className="h-1 w-full bg-gradient-to-r from-[#3b82f6] to-[#2563eb]" />
        <div className="px-6 pb-6 pt-6">
          <h2 className="mb-5 text-lg font-semibold text-foreground dark:text-[#f8fafc]">
            Flow Settings
          </h2>
          <div className="space-y-5">
            <div>
              <label
                htmlFor="flow-settings-description"
                className="mb-2 block text-sm font-medium text-foreground dark:text-[#f8fafc]"
              >
                Description
              </label>
              <textarea
                id="flow-settings-description"
                rows={3}
                value={descriptionDraft}
                onChange={(event) => setDescriptionDraft(event.target.value)}
                maxLength={500}
                placeholder="What this flow does (shown on the flow list and in the assistant overview)."
                className="w-full resize-none rounded-[6px] border border-border bg-card px-3 py-2 text-sm leading-snug text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary dark:border-border dark:bg-slate-950 dark:text-[#f8fafc]"
              />
              <p className="mt-1 text-[10px] text-muted-foreground">
                {descriptionDraft.length}/500
              </p>
            </div>
            <div>
              <label
                htmlFor="flow-settings-timeout"
                className="mb-2 block text-sm font-medium text-foreground dark:text-[#f8fafc]"
              >
                Execution Timeout
              </label>
              <input
                id="flow-settings-timeout"
                type="text"
                defaultValue="30 seconds"
                className="w-full rounded-[6px] border border-border px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary dark:border-border dark:bg-slate-950 dark:text-[#f8fafc]"
              />
            </div>
            <div>
              <label
                htmlFor="flow-settings-max-retries"
                className="mb-2 block text-sm font-medium text-foreground dark:text-[#f8fafc]"
              >
                Max Retries
              </label>
              <input
                id="flow-settings-max-retries"
                type="text"
                defaultValue="3"
                className="w-full rounded-[6px] border border-border px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary dark:border-border dark:bg-slate-950 dark:text-[#f8fafc]"
              />
            </div>
            <div>
              <label
                htmlFor="flow-settings-retry-delay"
                className="mb-2 block text-sm font-medium text-foreground dark:text-[#f8fafc]"
              >
                Retry Delay
              </label>
              <input
                id="flow-settings-retry-delay"
                type="text"
                defaultValue="1 second"
                className="w-full rounded-[6px] border border-border px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary dark:border-border dark:bg-slate-950 dark:text-[#f8fafc]"
              />
            </div>
          </div>
          <div className="mt-6 flex gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 flex-1 rounded-[8px] border border-border bg-card text-sm font-medium text-muted-foreground transition-colors hover:bg-background dark:border-border dark:bg-[#1e293b] dark:text-muted-foreground dark:hover:bg-slate-950"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onSave}
              className="h-10 flex-1 rounded-[8px] bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

FlowSettingsDialog.propTypes = {
  descriptionDraft: PropTypes.string.isRequired,
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  open: PropTypes.bool,
  setDescriptionDraft: PropTypes.func.isRequired,
};
