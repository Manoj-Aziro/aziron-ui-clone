import PropTypes from 'prop-types';
import { AlertCircle, FileText, History, PanelLeft } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LoadingScreen } from '@/components/LoadingScreen';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { useSkillHotkeys } from '@/components/skills/hooks/useSkillHotkeys';
import { SkillCreateOverlay } from './SkillCreateOverlay';
import { SkillEditorHeader } from './SkillEditorHeader';
import { SkillFileEditor } from './SkillFileEditor';
import { SkillFileExplorer } from './SkillFileExplorer';
import { SkillOpenTabs } from './SkillOpenTabs';
import { SkillReleaseDialog } from './SkillReleaseDialog';
import { SkillReleasePanel } from './SkillReleasePanel';
import { SkillUnsavedChangesDialog } from './SkillUnsavedChangesDialog';

const MOBILE_PANES = [
  { key: 'files', icon: PanelLeft, labelKey: 'panes.files' },
  { key: 'editor', icon: FileText, labelKey: 'panes.editor' },
  { key: 'releases', icon: History, labelKey: 'panes.releases' },
];

export function SkillEditorShell({ editor }) {
  const { t } = useTranslation('skills');
  // The explorer (280px) and releases (320px) rails leave the editor unusably
  // narrow below lg, so under that width the three panes collapse into one
  // switchable pane instead of competing for the same row.
  const isMobile = useIsMobile(1024);
  const [mobilePane, setMobilePane] = useState('editor');

  useSkillHotkeys({
    enabled: !editor.showCreateOverlay,
    onSave: editor.saveSkill,
  });

  const showPane = (pane) => !isMobile || mobilePane === pane;

  const handleOpenFile = (path) => {
    editor.filesState.openFile(path);
    setMobilePane('editor');
  };

  if (editor.loading) {
    return <LoadingScreen className="min-h-96 bg-transparent" />;
  }

  if (editor.error) {
    return (
      <section className="px-4 py-6 lg:px-8">
        <Card className="border-destructive/40 bg-destructive/5 text-destructive">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="size-4" />
              {t('editor.editTitle')}
            </CardTitle>
            <CardDescription className="text-destructive/80">
              {editor.error?.message || t('list.loadFailed')}
            </CardDescription>
          </CardHeader>
        </Card>
      </section>
    );
  }

  return (
    <section className="relative flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <SkillEditorHeader
        metadata={editor.metadata}
        saving={editor.saving}
        saveCompletedAt={editor.saveCompletedAt}
        hasUnsavedChanges={editor.hasUnsavedChanges}
        canRelease={editor.canRelease}
        onMetadataChange={(patch) => editor.setMetadata((current) => ({ ...current, ...patch }))}
        onSave={editor.saveSkill}
        onCreateRelease={() => editor.setReleaseDialogOpen(true)}
        onBack={editor.goBack}
      />

      {isMobile && (
        <div
          role="tablist"
          aria-label={t('panes.label')}
          className="flex shrink-0 items-center gap-1 border-b border-border bg-card px-2 py-1.5"
        >
          {MOBILE_PANES.map(({ key, icon: Icon, labelKey }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mobilePane === key}
              onClick={() => setMobilePane(key)}
              className={cn(
                'flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors',
                mobilePane === key
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted/70'
              )}
            >
              <Icon className="size-3.5 shrink-0" />
              {t(labelKey)}
            </button>
          ))}
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <SkillFileExplorer
          className={cn(!showPane('files') && 'hidden')}
          rootName={editor.effectiveSlug}
          filesState={editor.filesState}
          onOpenFile={isMobile ? handleOpenFile : editor.filesState.openFile}
        />
        <main
          className={cn(
            'min-w-0 flex-1 flex-col overflow-hidden',
            showPane('editor') ? 'flex' : 'hidden'
          )}
        >
          <SkillOpenTabs
            openFiles={editor.filesState.openFiles}
            activePath={editor.filesState.activePath}
            dirtyPaths={editor.filesState.dirtyPaths}
            onSelectFile={editor.filesState.openFile}
            onCloseFile={editor.filesState.closeFile}
          />
          <SkillFileEditor
            file={editor.filesState.activeFile}
            dirty={Boolean(
              editor.filesState.activeFile &&
              editor.filesState.dirtyPaths.has(editor.filesState.activeFile.path)
            )}
            onChange={(content) => {
              if (editor.filesState.activeFile) {
                editor.filesState.updateFileContent(editor.filesState.activeFile.path, content);
              }
            }}
          />
        </main>
        <SkillReleasePanel
          className={cn(!showPane('releases') && 'hidden')}
          collapsible={!isMobile}
          open={isMobile || editor.releasePanelOpen}
          versions={editor.versions}
          loading={editor.versionsLoading}
          canRelease={!editor.isCreateMode}
          onOpenChange={editor.setReleasePanelOpen}
          onDownloadVersion={editor.downloadVersion}
        />
      </div>

      <SkillCreateOverlay
        open={editor.showCreateOverlay}
        onCancel={editor.goBack}
        onSubmit={editor.handleCreateOverlaySubmit}
      />
      <SkillUnsavedChangesDialog
        open={editor.unsavedChangesDialogOpen}
        busy={editor.saving}
        onSave={editor.saveUnsavedChanges}
        onDiscard={editor.discardUnsavedChanges}
        onStay={editor.stayOnEditor}
      />
      {editor.releaseDialogOpen && (
        <SkillReleaseDialog
          open={editor.releaseDialogOpen}
          busy={editor.releasing}
          onOpenChange={editor.setReleaseDialogOpen}
          onConfirm={editor.createRelease}
        />
      )}
    </section>
  );
}

SkillEditorShell.propTypes = {
  editor: PropTypes.object.isRequired,
};
