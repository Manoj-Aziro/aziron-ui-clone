import PropTypes from 'prop-types';
import { ChevronLeft, ChevronRight, Download, History, Tag } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function SkillReleasePanel({
  className,
  collapsible = true,
  open,
  versions,
  loading,
  canRelease,
  onOpenChange,
  onDownloadVersion,
}) {
  const { t } = useTranslation('skills');
  const latestVersion = versions[0]?.version;

  if (!open) {
    return (
      <aside
        className={cn(
          'flex h-full w-12 shrink-0 items-start justify-center border-l border-border bg-card py-3',
          className
        )}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('releases.expand')}
          onClick={() => onOpenChange(true)}
        >
          <ChevronLeft className="size-4" />
        </Button>
      </aside>
    );
  }

  return (
    <aside
      className={cn(
        'flex h-full min-h-0 w-full shrink-0 flex-col overflow-hidden border-l border-border bg-card lg:w-[320px]',
        className
      )}
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-3">
        <div className="flex items-center gap-2">
          <History className="size-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold text-foreground">{t('releases.title')}</h2>
        </div>
        {collapsible && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={t('releases.collapse')}
            onClick={() => onOpenChange(false)}
          >
            <ChevronRight className="size-4" />
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {!canRelease && versions.length === 0 && (
          <p className="rounded-lg border border-dashed border-border bg-background p-4 text-center text-xs leading-relaxed text-muted-foreground">
            {t('releases.saveFirst')}
          </p>
        )}

        {loading && (
          <div className="space-y-2">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="h-20 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        )}

        {!loading && canRelease && versions.length === 0 && (
          <p className="rounded-lg border border-dashed border-border bg-background p-4 text-center text-xs leading-relaxed text-muted-foreground">
            {t('releases.none')}
          </p>
        )}

        {!loading && versions.length > 0 && (
          <ul className="space-y-2">
            {versions.map((version) => {
              const isLatest = version.version === latestVersion;

              return (
                <li
                  key={version.id || version.version}
                  className={cn(
                    'rounded-lg border border-border bg-background p-3 text-sm',
                    isLatest && 'border-primary/30 ring-1 ring-primary/15'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Tag className="size-3.5 text-muted-foreground" />
                        <p className="font-semibold text-foreground">v{version.version}</p>
                        {isLatest && <Badge variant="outline">{t('releases.latest')}</Badge>}
                      </div>
                      {version.created_at && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {new Date(version.created_at).toLocaleString(undefined, {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={t('releases.download')}
                      onClick={() => onDownloadVersion(version.version)}
                    >
                      <Download className="size-4" />
                    </Button>
                  </div>
                  {version.sha256 && (
                    <div className="mt-3 rounded-md bg-muted px-2 py-1">
                      <p className="text-[10px] font-medium uppercase text-muted-foreground">
                        {t('releases.sha')}
                      </p>
                      <p className="mt-0.5 break-all font-mono text-[11px] text-foreground">
                        {version.sha256}
                      </p>
                    </div>
                  )}
                  {version.release_notes && (
                    <div className="mt-3 text-xs text-muted-foreground">
                      <p className="font-medium text-foreground">{t('releases.notes')}</p>
                      <p className="mt-1 leading-relaxed">{version.release_notes}</p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}

SkillReleasePanel.propTypes = {
  className: PropTypes.string,
  collapsible: PropTypes.bool,
  open: PropTypes.bool.isRequired,
  versions: PropTypes.arrayOf(PropTypes.object).isRequired,
  loading: PropTypes.bool.isRequired,
  canRelease: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  onDownloadVersion: PropTypes.func.isRequired,
};
