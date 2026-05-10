import { Globe, Loader2, Save, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';

export function PublishDialogs({
  flow,
  versionLabel,
  publishOpen,
  setPublishOpen,
  unpublishOpen,
  setUnpublishOpen,
  publishBusy,
  setPublishBusy,
  onPublishFlow,
  onUnpublishFlow,
  showToast,
}) {
  return (
    <>
      <Dialog open={publishOpen} onOpenChange={setPublishOpen}>
        <DialogContent
          showCloseButton
          className="flex max-h-[min(90vh,620px)] w-[calc(100vw-2rem)] max-w-md flex-col gap-0 overflow-hidden p-0 sm:w-full"
        >
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <DialogHeader className="relative px-6 pb-2 pt-6 pr-14 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#e1e3fe]">
                <Globe className="h-6 w-6 text-primary" aria-hidden />
              </div>
              <DialogTitle className="text-balance text-center text-xl font-semibold leading-snug text-foreground tracking-wide">
                Publish this flow?
              </DialogTitle>
              <DialogDescription className="text-balance px-1 pt-2 text-center text-sm leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground">{flow.name || 'This flow'}</span> will
                become visible to all logged-in users in the Flows list.
              </DialogDescription>
            </DialogHeader>

            <div className="mx-6 mb-4 mt-4 rounded-lg border border-border/60 bg-muted/30 p-4 text-sm">
              <div className="flex gap-3">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1 text-left">
                  <p className="font-medium text-foreground">Visible to all users</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Anyone logged in can find and run this flow from the Flows page.
                  </p>
                </div>
              </div>
              <Separator className="my-4" />
              <div className="flex gap-3">
                <Save className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1 text-left">
                  <p className="font-medium text-foreground">Publishing version {versionLabel}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    The current saved version will be the one users see and run.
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
              onClick={() => setPublishOpen(false)}
              disabled={publishBusy}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="min-h-10 flex-1 gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
              disabled={publishBusy}
              onClick={() => {
                setPublishBusy(true);
                try {
                  onPublishFlow?.();
                  showToast?.('Flow published — now visible in the Flows list.');
                  setPublishOpen(false);
                } finally {
                  setPublishBusy(false);
                }
              }}
            >
              {publishBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Globe className="h-3.5 w-3.5" />
              )}
              Publish
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={unpublishOpen} onOpenChange={setUnpublishOpen}>
        <DialogContent
          showCloseButton
          className="flex max-h-[min(90vh,420px)] w-[calc(100vw-2rem)] max-w-sm flex-col gap-0 overflow-hidden p-0 sm:w-full"
        >
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-6 pr-14">
            <div className="mx-auto mb-4 flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-950">
              <Globe className="h-6 w-6 text-amber-600 dark:text-amber-400" aria-hidden />
            </div>
            <DialogTitle className="text-balance text-center text-lg font-semibold leading-snug">
              Unpublish flow?
            </DialogTitle>
            <DialogDescription className="text-balance pt-2 text-center text-sm leading-relaxed text-muted-foreground">
              This flow will be hidden from other users and no longer listed as public.
            </DialogDescription>
          </div>
          <div className="flex shrink-0 gap-2 border-t border-border bg-muted/30 px-6 py-4 dark:bg-muted/20">
            <Button
              type="button"
              variant="outline"
              className="min-h-10 flex-1"
              onClick={() => setUnpublishOpen(false)}
              disabled={publishBusy}
            >
              Keep published
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="min-h-10 flex-1"
              disabled={publishBusy}
              onClick={() => {
                setPublishBusy(true);
                try {
                  onUnpublishFlow?.();
                  showToast?.('Flow unpublished — hidden from the public list.');
                  setUnpublishOpen(false);
                } finally {
                  setPublishBusy(false);
                }
              }}
            >
              {publishBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Unpublish'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
