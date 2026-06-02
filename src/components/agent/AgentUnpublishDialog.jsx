import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Globe, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function AgentUnpublishDialog({ open, onOpenChange, agentName, busy = false, onConfirm }) {
  const { t } = useTranslation('agents');
  const displayName = agentName || t('unpublishDialog.defaultName', 'this agent');

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !busy && onOpenChange(nextOpen)}>
      <DialogContent className="flex max-h-[min(90vh,420px)] w-[calc(100vw-2rem)] max-w-sm flex-col gap-0 overflow-hidden p-0 sm:w-full">
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-6 pb-4 pr-14">
          <div className="mx-auto mb-4 flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-warning/15 dark:bg-amber-950">
            <Globe className="h-6 w-6 text-warning dark:text-amber-400" aria-hidden />
          </div>
          <DialogHeader>
            <DialogTitle className="text-balance text-center text-lg font-semibold leading-snug">
              {t('unpublishDialog.title', 'Unpublish "{{name}}"?', { name: displayName })}
            </DialogTitle>
            <DialogDescription className="text-balance pt-2 text-center text-sm leading-relaxed text-muted-foreground">
              {t(
                'unpublishDialog.description',
                '{{name}} will be hidden from other users and no longer listed as public.',
                { name: displayName }
              )}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="flex shrink-0 gap-2 border-t border-border bg-muted/30 px-6 py-4 dark:bg-muted/20">
          <Button
            type="button"
            variant="outline"
            className="min-h-10 flex-1"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            {t('unpublishDialog.cancel', 'Keep published')}
          </Button>

          <Button
            type="button"
            variant="secondary"
            className="min-h-10 flex-1"
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
            {t('unpublishDialog.confirm', 'Unpublish')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

AgentUnpublishDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  agentName: PropTypes.string,
  busy: PropTypes.bool,
  onConfirm: PropTypes.func.isRequired,
};
