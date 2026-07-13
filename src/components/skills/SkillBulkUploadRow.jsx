import PropTypes from 'prop-types';
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Loader2,
  RefreshCw,
  SkipForward,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SKILL_BULK_IMPORT_STATUS } from '@/components/skills/utils/skillBulkImport';
import { cn } from '@/lib/utils';

const STATUS_META = {
  [SKILL_BULK_IMPORT_STATUS.CREATED]: {
    icon: CheckCircle2,
    className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700',
  },
  [SKILL_BULK_IMPORT_STATUS.UPDATED]: {
    icon: CheckCircle2,
    className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700',
  },
  [SKILL_BULK_IMPORT_STATUS.BLOCKED]: {
    icon: AlertTriangle,
    className: 'border-amber-500/30 bg-amber-500/10 text-amber-700',
  },
  [SKILL_BULK_IMPORT_STATUS.FAILED]: {
    icon: XCircle,
    className: 'border-destructive/30 bg-destructive/10 text-destructive',
  },
  [SKILL_BULK_IMPORT_STATUS.READY]: {
    icon: Circle,
    className: 'border-sky-500/30 bg-sky-500/10 text-sky-700',
  },
  [SKILL_BULK_IMPORT_STATUS.RELEASING]: {
    icon: Loader2,
    className: 'border-primary/30 bg-primary/10 text-primary',
  },
  [SKILL_BULK_IMPORT_STATUS.SKIPPED]: {
    icon: AlertTriangle,
    className: 'border-amber-500/30 bg-amber-500/10 text-amber-700',
  },
  [SKILL_BULK_IMPORT_STATUS.UPLOADING]: {
    icon: Loader2,
    className: 'border-primary/30 bg-primary/10 text-primary',
  },
  [SKILL_BULK_IMPORT_STATUS.UPDATING]: {
    icon: Loader2,
    className: 'border-primary/30 bg-primary/10 text-primary',
  },
};

export function SkillBulkUploadRow({
  actionsDisabled = false,
  item,
  onSkipConflict,
  onUpdateConflict,
}) {
  const { t } = useTranslation('skills');
  const meta = STATUS_META[item.status] || STATUS_META[SKILL_BULK_IMPORT_STATUS.READY];
  const StatusIcon = meta.icon;
  const isConflictBlocked = item.status === SKILL_BULK_IMPORT_STATUS.BLOCKED;
  const warningText =
    item.errorMessage ||
    (item.reason
      ? t(`bulk.reasons.${item.reason}`, {
          path: item.problemPath || item.folderName,
        })
      : '');

  return (
    <article className="rounded-lg border border-border/70 bg-card/70 p-3">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            'mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-md border',
            meta.className
          )}
        >
          <StatusIcon
            className={cn(
              'size-4',
              (item.status === SKILL_BULK_IMPORT_STATUS.UPLOADING ||
                item.status === SKILL_BULK_IMPORT_STATUS.RELEASING ||
                item.status === SKILL_BULK_IMPORT_STATUS.UPDATING) &&
                'animate-spin'
            )}
          />
        </span>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-medium text-foreground">
              {item.name || item.folderName}
            </h3>
            <Badge variant="outline" className="rounded-md text-[11px]">
              {t(`bulk.status.${item.status}`)}
            </Badge>
          </div>

          {item.description && (
            <p className="line-clamp-2 text-xs text-muted-foreground">{item.description}</p>
          )}

          <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
            <span>{item.folderName}</span>
            {item.slug && <span>{t('bulk.slug', { slug: item.slug })}</span>}
            {item.releaseVersion && (
              <span>{t('bulk.releaseVersion', { version: item.releaseVersion })}</span>
            )}
            <span>{t('bulk.files', { count: item.fileCount })}</span>
          </div>

          {warningText && <p className="text-xs text-amber-700">{warningText}</p>}

          {isConflictBlocked && (
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onSkipConflict(item)}
                disabled={actionsDisabled}
              >
                <SkipForward className="size-3.5" />
                {t('bulk.skipExisting')}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => onUpdateConflict(item)}
                disabled={actionsDisabled}
              >
                <RefreshCw className="size-3.5" />
                {t('bulk.updateExisting')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

SkillBulkUploadRow.propTypes = {
  actionsDisabled: PropTypes.bool,
  item: PropTypes.shape({
    description: PropTypes.string,
    errorMessage: PropTypes.string,
    existingSkillId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    fileCount: PropTypes.number.isRequired,
    folderName: PropTypes.string.isRequired,
    name: PropTypes.string,
    problemPath: PropTypes.string,
    releaseVersion: PropTypes.string,
    reason: PropTypes.string,
    slug: PropTypes.string,
    status: PropTypes.string.isRequired,
  }).isRequired,
  onSkipConflict: PropTypes.func.isRequired,
  onUpdateConflict: PropTypes.func.isRequired,
};
