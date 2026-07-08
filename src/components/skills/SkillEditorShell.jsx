import PropTypes from 'prop-types';
import { AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { LoadingScreen } from '@/components/LoadingScreen';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useSkillHotkeys } from '@/components/skills/hooks/useSkillHotkeys';
import { SkillCreateOverlay } from './SkillCreateOverlay';
import { SkillEditorHeader } from './SkillEditorHeader';
import { SkillFileEditor } from './SkillFileEditor';
import { SkillFileExplorer } from './SkillFileExplorer';
import { SkillOpenTabs } from './SkillOpenTabs';
import { SkillReleaseDialog } from './SkillReleaseDialog';
import { SkillReleasePanel } from './SkillReleasePanel';
import { SkillUnsavedChangesDialog } from './SkillUnsavedChangesDialog';

export function SkillEditorShell({ editor }) {
  const { t } = useTranslation('skills');

  useSkillHotkeys({
    enabled: !editor.showCreateOverlay,
    onSave: editor.saveSkill,
  });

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

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <SkillFileExplorer rootName={editor.effectiveSlug} filesState={editor.filesState} />
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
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
          open={editor.releasePanelOpen}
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
