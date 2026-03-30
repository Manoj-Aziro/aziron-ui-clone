import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PulseIDE } from '@/components/pulse/PulseIDE';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Code2, Loader2 } from 'lucide-react';

/**
 * Workspace Page
 * Main page for managing and accessing Pulse IDE workspaces
 *
 * TODO: Add pod listing, provisioning, and management features
 * For now, this is a minimal implementation that embeds the IDE for a pulse ID
 */
export default function Workspace() {
  const { t } = useTranslation('workspace');
  const { pulseId } = useParams();
  const [activePulseId, setActivePulseId] = useState(pulseId || null);
  const [activeFile, setActiveFile] = useState(null);

  // Handle file opened in VS Code
  const handleFileOpened = (filePath) => {
    setActiveFile(filePath);
    console.log('[Workspace] File opened:', filePath);
  };

  // Handle VS Code error
  const handleError = (errorMessage) => {
    console.error('[Workspace] VS Code error:', errorMessage);
  };

  // For MVP: Use hardcoded pulse ID if none provided
  // TODO: Replace with dynamic pod selection from sidebar
  const displayPulseId = activePulseId || 'f1a8c99c-e024-4877-9375-0268ab025f22';

  return (
    <div className="flex h-screen w-full max-w-[1920px] mx-auto">
      {/* TODO: Add sidebar with pod list */}
      {/* <aside className="w-64 border-r bg-background p-4">
        <h2 className="text-lg font-semibold mb-4">Workspaces</h2>
        <div className="space-y-2">
          Pod list goes here
        </div>
      </aside> */}

      {/* Main IDE area */}
      <main className="flex-1 flex flex-col">
        {/* Header */}
        <header className="border-b bg-background px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Code2 className="h-5 w-5 text-primary" />
            <div>
              <h1 className="text-lg font-semibold">{t('title')}</h1>
              <p className="text-xs text-muted-foreground">
                {t('workspaceLabel')}: {displayPulseId.substring(0, 8)}...
              </p>
            </div>
          </div>

          {activeFile && (
            <div className="text-sm text-muted-foreground">
              <span className="font-medium">{t('activeFile')}:</span> {activeFile}
            </div>
          )}
        </header>

        {/* IDE iframe */}
        <div className="flex-1 overflow-hidden">
          {displayPulseId ? (
            <PulseIDE
              pulseId={displayPulseId}
              onFileOpened={handleFileOpened}
              onError={handleError}
            />
          ) : (
            <EmptyWorkspaceState
              onCreateWorkspace={() => {
                // TODO: Implement workspace provisioning
                console.log('Create workspace clicked');
              }}
            />
          )}
        </div>
      </main>
    </div>
  );
}

/**
 * Empty state when no workspace is selected
 */
function EmptyWorkspaceState({ onCreateWorkspace }) {
  const { t } = useTranslation('workspace');
  
  return (
    <div className="flex items-center justify-center h-full p-8">
      <Card className="max-w-md p-8 text-center">
        <Code2 className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
        <h2 className="text-xl font-semibold mb-2">{t('noWorkspaceTitle')}</h2>
        <p className="text-muted-foreground mb-6">
          {t('noWorkspaceDescription')}
        </p>
        <Button onClick={onCreateWorkspace} size="lg">
          <Loader2 className="mr-2 h-4 w-4" />
          {t('createWorkspace')}
        </Button>
      </Card>
    </div>
  );
}
