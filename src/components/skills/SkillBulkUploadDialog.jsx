import PropTypes from 'prop-types';
import { FolderOpen, Loader2, RotateCcw, UploadCloud } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { SkillBulkUploadRow } from '@/components/skills/SkillBulkUploadRow';
import { SKILL_BULK_INITIAL_RELEASE_VERSION } from '@/components/skills/utils/skillBulkImport';

export function SkillBulkUploadDialog({
  canUpload,
  closeDialog,
  completedCount,
  counts,
  handleFilesSelected,
  hasBlockedConflicts,
  inputRef,
  items,
  open,
  reading,
  reset,
  skipConflict,
  updateConflict,
  upload,
  uploading,
}) {
  const { t } = useTranslation('skills');
  const hasItems = items.length > 0;
  const actionBusy = uploading || counts.updating > 0;
  const progressValue = hasItems ? Math.round((completedCount / items.length) * 100) : 0;

  return (
    <Dialog open={open} onOpenChange={closeDialog}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t('bulk.title')}</DialogTitle>
          <DialogDescription>
            <span className="block">{t('bulk.description')}</span>
            <span className="mt-1 block">
              {t('bulk.initialReleaseHint', {
                version: SKILL_BULK_INITIAL_RELEASE_VERSION,
              })}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <button
            type="button"
            className="flex w-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border/80 bg-muted/20 px-4 py-8 text-center transition-colors hover:border-primary/60 hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-60"
            onClick={() => inputRef.current?.click()}
            disabled={reading || actionBusy || hasBlockedConflicts}
          >
            {reading ? (
              <Loader2 className="size-8 animate-spin text-primary" />
            ) : (
              <FolderOpen className="size-8 text-muted-foreground" />
            )}
            <span className="text-sm font-medium text-foreground">
              {reading
                ? t('bulk.reading')
                : hasItems
                  ? t('bulk.addFolder')
                  : t('bulk.chooseFolder')}
            </span>
            <span className="text-xs text-muted-foreground">
              {hasItems ? t('bulk.addHint') : t('bulk.chooseHint')}
            </span>
          </button>

          <input
            ref={inputRef}
            type="file"
            className="hidden"
            data-testid="skill-bulk-upload-input"
            multiple
            webkitdirectory=""
            onChange={(event) => {
              handleFilesSelected(event.target.files);
              event.target.value = '';
            }}
          />

          <div className="grid gap-2 text-sm sm:grid-cols-4">
            <div className="rounded-lg border border-border/70 bg-card/60 p-3">
              <p className="text-xs text-muted-foreground">{t('bulk.detected')}</p>
              <p className="mt-1 text-xl font-semibold">{counts.total}</p>
            </div>
            <div className="rounded-lg border border-border/70 bg-card/60 p-3">
              <p className="text-xs text-muted-foreground">{t('bulk.ready')}</p>
              <p className="mt-1 text-xl font-semibold">{counts.ready}</p>
            </div>
            <div className="rounded-lg border border-border/70 bg-card/60 p-3">
              <p className="text-xs text-muted-foreground">{t('bulk.releasedUpdated')}</p>
              <p className="mt-1 text-xl font-semibold">{counts.created + counts.updated}</p>
            </div>
            <div className="rounded-lg border border-border/70 bg-card/60 p-3">
              <p className="text-xs text-muted-foreground">{t('bulk.needsAttention')}</p>
              <p className="mt-1 text-xl font-semibold">
                {counts.blocked + counts.failed + counts.skipped}
              </p>
            </div>
          </div>

          {hasItems && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                <span>
                  {t('bulk.progress', {
                    completed: completedCount,
                    total: items.length,
                  })}
                </span>
                <span>{progressValue}%</span>
              </div>
              <Progress value={progressValue} status={counts.failed > 0 ? 'error' : 'default'} />
            </div>
          )}

          {hasItems ? (
            <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
              {items.map((item) => (
                <SkillBulkUploadRow
                  key={item.id}
                  item={item}
                  onSkipConflict={skipConflict}
                  onUpdateConflict={updateConflict}
                  actionsDisabled={actionBusy}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-border/80 bg-card/40 p-6 text-center">
              <UploadCloud className="mx-auto mb-2 size-8 text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">{t('bulk.emptyTitle')}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t('bulk.emptyDescription')}</p>
            </div>
          )}
        </div>

        <DialogFooter className="border-t pt-3">
          <Button
            variant="ghost"
            onClick={() => closeDialog(false)}
            disabled={actionBusy || hasBlockedConflicts}
          >
            {uploading
              ? t('bulk.keepOpen')
              : hasBlockedConflicts
                ? t('bulk.resolveConflicts')
                : t('bulk.close')}
          </Button>
          <Button
            variant="outline"
            onClick={reset}
            disabled={reading || actionBusy || hasBlockedConflicts || !hasItems}
          >
            <RotateCcw className="size-4" />
            {t('bulk.clear')}
          </Button>
          <Button variant="primary" onClick={upload} disabled={!canUpload}>
            {uploading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <UploadCloud className="size-4" />
            )}
            {uploading ? t('bulk.uploading') : t('bulk.upload')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

SkillBulkUploadDialog.propTypes = {
  canUpload: PropTypes.bool.isRequired,
  closeDialog: PropTypes.func.isRequired,
  completedCount: PropTypes.number.isRequired,
  counts: PropTypes.shape({
    blocked: PropTypes.number,
    created: PropTypes.number.isRequired,
    failed: PropTypes.number.isRequired,
    ready: PropTypes.number.isRequired,
    releasing: PropTypes.number,
    skipped: PropTypes.number.isRequired,
    total: PropTypes.number.isRequired,
    updated: PropTypes.number,
    updating: PropTypes.number,
  }).isRequired,
  handleFilesSelected: PropTypes.func.isRequired,
  hasBlockedConflicts: PropTypes.bool,
  inputRef: PropTypes.shape({ current: PropTypes.any }),
  items: PropTypes.arrayOf(PropTypes.object).isRequired,
  open: PropTypes.bool.isRequired,
  reading: PropTypes.bool.isRequired,
  reset: PropTypes.func.isRequired,
  skipConflict: PropTypes.func.isRequired,
  updateConflict: PropTypes.func.isRequired,
  upload: PropTypes.func.isRequired,
  uploading: PropTypes.bool.isRequired,
};
