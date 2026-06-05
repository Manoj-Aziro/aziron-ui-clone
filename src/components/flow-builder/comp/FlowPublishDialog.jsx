import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Globe, Loader2, Save, Users, Zap } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';

export function FlowPublishDialog({
  open,
  onOpenChange,
  flowName,
  busy = false,
  onConfirm,
  versionLabel,
}) {
  const { t } = useTranslation('flows');
  const displayName = flowName || t('publishDialog.defaultName', 'This flow');

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !busy && onOpenChange(nextOpen)}>
      <DialogContent className="flex w-[calc(100vw-2rem)] max-w-md flex-col gap-0 overflow-hidden p-0 sm:w-full">
        <div>
          <DialogHeader className="relative px-6 pt-6 pb-2 pr-14 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/15 dark:bg-primary/25">
              <Globe className="h-6 w-6 text-primary" aria-hidden />
            </div>
            <DialogTitle className="text-balance text-center text-lg font-semibold leading-snug text-foreground">
              {t('publishDialog.title', 'Publish this flow?')}
            </DialogTitle>
            <DialogDescription className="text-balance px-1 pt-2 text-center text-sm leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">{displayName}</span>{' '}
              {t(
                'publishDialog.description',
                'will become visible to all logged-in users in the Flows list.'
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="mx-6 mb-4 mt-4 space-y-0 rounded-lg border border-border/60 bg-muted/30 p-4 text-sm">
            <div className="flex gap-3">
              <Users className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1 text-left">
                <p className="font-medium text-foreground">
                  {t('publishDialog.visibilityTitle', 'Visible to all users')}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {t(
                    'publishDialog.visibilityDescription',
                    'Anyone logged in can find and run this flow from the Flows page.'
                  )}
                </p>
              </div>
            </div>

            <Separator className="my-3" />

            <div className="flex gap-3">
              {versionLabel ? (
                <Save className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              ) : (
                <Zap className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              )}
              <div className="min-w-0 flex-1 text-left">
                <p className="font-medium text-foreground">
                  {versionLabel
                    ? t('publishDialog.versionTitle', 'Publishing version {{version}}', {
                        version: versionLabel,
                      })
                    : t('publishDialog.configTitle', 'Latest flow configuration will be shared')}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {versionLabel
                    ? t(
                        'publishDialog.versionDescription',
                        'The current saved version will be the one users see and run.'
                      )
                    : t(
                        'publishDialog.configDescription',
                        'Users will access this flow with its current saved setup.'
                      )}
                </p>
              </div>
            </div>

            <Separator className="my-3" />

            <div className="flex gap-3">
              <Globe className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1 text-left">
                <p className="font-medium text-foreground">
                  {t(
                    'publishDialog.secretsTitle',
                    'Secrets and variables will not be shared publicly'
                  )}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {t(
                    'publishDialog.secretsDescription',
                    'Only the public flow surface is shared — your stored secrets and variables remain private.'
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 gap-2 border-t border-border bg-muted/30 px-6 py-4 dark:bg-muted/20">
          <Button
            type="button"
            variant="outline"
            className="min-h-10 flex-1"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            {t('publishDialog.cancel', 'Cancel')}
          </Button>

          <Button
            type="button"
            className="min-h-10 flex-1 gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <Globe className="h-3.5 w-3.5" aria-hidden />
            )}
            {t('publishDialog.confirm', 'Publish')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

FlowPublishDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  flowName: PropTypes.string,
  busy: PropTypes.bool,
  onConfirm: PropTypes.func.isRequired,
  versionLabel: PropTypes.string,
};
