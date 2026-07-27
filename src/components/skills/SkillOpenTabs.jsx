import PropTypes from 'prop-types';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { getFileName } from '@/components/skills/utils/skillPaths';
import { cn } from '@/lib/utils';

export function SkillOpenTabs({ openFiles, activePath, dirtyPaths, onSelectFile, onCloseFile }) {
  const { t } = useTranslation('skills');

  const handleWheel = (event) => {
    const tabsList = event.currentTarget;
    const hasHorizontalOverflow = tabsList.scrollWidth > tabsList.clientWidth;
    const isMostlyVerticalWheel = Math.abs(event.deltaY) > Math.abs(event.deltaX);

    if (!hasHorizontalOverflow || !isMostlyVerticalWheel) return;

    event.preventDefault();
    tabsList.scrollLeft += event.deltaY;
  };

  return (
    <div
      className="flex min-h-10 shrink-0 overflow-x-auto overflow-y-hidden border-b border-border bg-card"
      onWheel={handleWheel}
    >
      {openFiles.map((file) => {
        const isActive = file.path === activePath;
        const fileName = getFileName(file.path);

        return (
          <div
            key={file.path}
            role="button"
            tabIndex={0}
            onClick={() => onSelectFile(file.path)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelectFile(file.path);
              }
            }}
            className={cn(
              'group/tab flex h-10 min-w-[110px] max-w-[180px] shrink-0 items-center gap-2 border-r border-border px-3 text-left text-xs transition-colors sm:min-w-[120px] sm:max-w-[220px]',
              isActive ? 'bg-background text-foreground' : 'text-muted-foreground hover:bg-muted/60'
            )}
          >
            <span className="truncate">{fileName}</span>
            {dirtyPaths.has(file.path) && <span className="size-1.5 rounded-full bg-primary" />}
            <button
              type="button"
              aria-label={t('tabs.close', { name: fileName })}
              onClick={(event) => {
                event.stopPropagation();
                onCloseFile(file.path);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.stopPropagation();
                  onCloseFile(file.path);
                }
              }}
              className="ml-auto inline-flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted lg:opacity-0 lg:group-hover/tab:opacity-100"
            >
              <X className="size-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

SkillOpenTabs.propTypes = {
  openFiles: PropTypes.arrayOf(PropTypes.object).isRequired,
  activePath: PropTypes.string,
  dirtyPaths: PropTypes.instanceOf(Set).isRequired,
  onSelectFile: PropTypes.func.isRequired,
  onCloseFile: PropTypes.func.isRequired,
};
