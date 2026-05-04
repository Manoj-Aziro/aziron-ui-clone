import { Check, Loader2, PanelRight, X as XIcon } from 'lucide-react';
import { IconDotsVertical } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';

export function FlowBuilderHeaderActions({
  flowHeaderConfig,
  isBuilderChatSidebarOpen,
  onToggleBuilderSidebar,
  versionMenuOpen,
  setVersionMenuOpen,
  executeMenuOpen,
  setExecuteMenuOpen,
}) {
  const shouldShowVersionLoading =
    flowHeaderConfig.isVersionLoading ||
    (flowHeaderConfig.isEditMode && flowHeaderConfig.isFlowHydrationLoading);
  const hasVersionOptions =
    Array.isArray(flowHeaderConfig.versions) &&
    flowHeaderConfig.versions.length > 0 &&
    typeof flowHeaderConfig.onVersionChange === 'function';

  return (
    <div className="flex items-center gap-6">
      {shouldShowVersionLoading ? (
        <Button
          variant="outline"
          size="sm"
          className="h-9 min-w-[4.75rem] rounded-xl border-border/70 bg-background px-3 text-left text-xs font-medium leading-tight"
          type="button"
          aria-label="Loading version"
          disabled
        >
          <span className="flex w-full items-center justify-center gap-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
          </span>
        </Button>
      ) : hasVersionOptions ? (
        <Popover open={versionMenuOpen} onOpenChange={setVersionMenuOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-9 min-w-[4.75rem] rounded-xl border-border/70 bg-background px-3 text-left text-xs font-medium leading-tight hover:bg-accent/60"
              type="button"
              aria-label="Select version"
            >
              <span className="block truncate">
                {flowHeaderConfig.versions.find(
                  (version) => String(version.value) === String(flowHeaderConfig.selectedVersion)
                )?.shortLabel ?? flowHeaderConfig.flowVersionLabel}
              </span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="p-0 w-[160px] max-h-60 overflow-y-auto">
            <div>
              {flowHeaderConfig.versions.map((version) => {
                const isActive = String(flowHeaderConfig.selectedVersion) === String(version.value);

                return (
                  <Button
                    variant={isActive ? 'secondary' : 'ghost'}
                    key={String(version.value)}
                    className={`h-auto w-full justify-start rounded px-3 py-2 text-left text-xs leading-tight ${isActive ? 'bg-accent font-semibold text-accent-foreground' : 'text-foreground hover:bg-accent hover:text-accent-foreground'}`}
                    onClick={() => {
                      flowHeaderConfig.onVersionChange(String(version.value));
                      setVersionMenuOpen(false);
                    }}
                  >
                    <span className="flex w-full items-center justify-between gap-3">
                      <span className="truncate">{version.shortLabel || version.label}</span>
                      {version.createdAtLabel ? (
                        <span
                          className={`shrink-0 text-[10px] ${isActive ? 'text-accent-foreground/70' : 'text-muted-foreground'}`}
                        >
                          {version.createdAtLabel}
                        </span>
                      ) : null}
                    </span>
                  </Button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
      ) : (
        <span className="rounded-xl border border-border/70 bg-background px-3 py-2 text-xs font-medium text-muted-foreground">
          {flowHeaderConfig.flowVersionLabel}
        </span>
      )}
      {flowHeaderConfig.isEditMode && (
        <Popover open={executeMenuOpen} onOpenChange={setExecuteMenuOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              type="button"
              className="h-9 w-9 rounded-xl border-border/70 bg-background hover:bg-accent/60"
            >
              <IconDotsVertical className="h-4 w-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-32 p-1" style={{ zIndex: 200 }}>
            <button
              type="button"
              className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm flex items-center gap-2"
              onClick={flowHeaderConfig.onSaveVersion}
              disabled={flowHeaderConfig.isSaveVersionDisabled}
            >
              Save
            </button>
          </PopoverContent>
        </Popover>
      )}

      <Button
        variant="outline"
        size="icon"
        type="button"
        className={`h-9 w-9 rounded-xl border-border/70 bg-background hover:bg-accent/60 ${isBuilderChatSidebarOpen ? 'border-primary bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground' : ''}`}
        onClick={onToggleBuilderSidebar}
      >
        <PanelRight className="h-4 w-4" />
      </Button>
    </div>
  );
}

export function FlowBuilderBreadcrumbNode({ flowHeaderConfig }) {
  const shouldHideFlowTitle =
    flowHeaderConfig.isEditMode && Boolean(flowHeaderConfig.isFlowHydrationLoading);
  const flowTitle = shouldHideFlowTitle ? '' : flowHeaderConfig.flowName || 'Untitled Flow';

  if (shouldHideFlowTitle) {
    return <Skeleton className="h-2 w-[140px] rounded bg-secondary" />;
  }

  if (flowHeaderConfig.isEditingFlowName) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <Input
          value={flowHeaderConfig.editingFlowName}
          onChange={(event) => flowHeaderConfig.onEditingFlowNameChange(event.target.value)}
          onKeyDown={flowHeaderConfig.onFlowNameKeyDown}
          onBlur={flowHeaderConfig.onFlowNameSave}
          className="h-7 w-[160px] text-xs"
          autoFocus
          placeholder="Untitled Flow"
        />
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 text-green-600"
          type="button"
          onClick={flowHeaderConfig.onFlowNameSave}
        >
          <Check className="h-3 w-3" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 text-red-600"
          type="button"
          onClick={flowHeaderConfig.onFlowNameCancel}
        >
          <XIcon className="h-3 w-3" />
        </Button>
      </span>
    );
  }

  return (
    <button
      type="button"
      className="text-sm font-medium cursor-pointer transition-colors text-foreground"
      onClick={flowHeaderConfig.onFlowNameEdit}
      title="Click to edit flow name"
    >
      {flowTitle}
    </button>
  );
}
