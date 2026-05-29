import KHubResources from '@/components/knowledge-hub/KHubResources';
import KnowledgeHubInitial from '@/components/knowledge-hub/KnowledgeHub';
import KHubDocViewer from '@/components/knowledge-hub/KHubDocViewer';
import AgentChatSidebar from '@/components/agent/AgentChatSidebar';
import { LoadingScreen } from '@/components/LoadingScreen';
import SuspenseWithErrBry from '@/components/suspense-with-err-bry';
import { Button } from '@/components/ui/button';
import StickToBottom from '@/components/stick-to-bottom';
import { cn } from '@/lib/utils';
import apiClient from '@/lib/apiClient';
import { MessageSquare, Plus } from 'lucide-react';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { toggleModal, setTabValue, setCloudConnections } from '@/redux/slices/kHubSlice';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import { useKnowledgeHub } from '@/hooks/useKnowledgeHub';

export default function KnowledgeHub() {
  const dispatch = useDispatch();
  const { isInitialPage, viewerFile } = useSelector((state) => state.kHub);
  const [chatVisible, setChatVisible] = useState(true);
  const [selectedHubId, setSelectedHubId] = useState(null);
  const { knowledgeHub: hubs } = useKnowledgeHub();
  const selectedHub = hubs?.find((h) => h.id === selectedHubId) ?? hubs?.[0] ?? null;
  const kbAgent = selectedHub
    ? {
        id: selectedHub.id,
        name: selectedHub.name,
        provider: 'anthropic',
        model: 'claude-sonnet-4-6',
        isFlow: false,
        isKnowledgeHub: true,
        quick_prompts: [],
        is_preview: false,
      }
    : null;

  // Handle return from Microsoft OAuth — open connection list tab
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('onedrive_auth') === 'success') {
      apiClient.get('/api/v1/app-connections').then((res) => {
        const msConns = (res.data?.connections || []).filter((c) => c.provider === 'microsoft');
        dispatch(setCloudConnections(msConns));
        dispatch(toggleModal(FILE_UPLOAD_MODE.ADD));
        dispatch(setTabValue('cloud-connections'));
        window.history.replaceState({}, '', window.location.pathname);
      }).catch(() => {});
    }
  }, [dispatch]);

  // Full-page document viewer — replaces hub list + chat panel entirely
  if (viewerFile) {
    return (
      <div className="flex flex-col h-full overflow-hidden">
        <KHubDocViewer />
      </div>
    );
  }

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left: Hub list */}
      <div className={cn('flex flex-col min-w-0 flex-1 overflow-hidden', chatVisible && 'lg:flex-[2]')}>
        {!isInitialPage && <KhubHeader />}

        <SuspenseWithErrBry
          fallback={<LoadingScreen className="min-h-96 max-h-full bg-transparent" />}
        >
          <main className={cn('overflow-auto flex-1', isInitialPage && 'h-full')}>
            {!isInitialPage && <KHubResources />}
            {isInitialPage && <KnowledgeHubInitial />}
          </main>
        </SuspenseWithErrBry>
      </div>

      {/* Right: Chat panel */}
      {!isInitialPage && chatVisible && (
        <div className="hidden lg:flex flex-col flex-[1] min-w-[300px] max-w-[400px] border-l overflow-hidden">
          {/* Hub selector */}
          <div className="flex items-center gap-2 px-3 py-2 border-b shrink-0">
            <select
              value={selectedHubId ?? selectedHub?.id ?? ''}
              onChange={(e) => setSelectedHubId(e.target.value)}
              className="flex-1 text-xs border rounded px-2 py-1 bg-background outline-none"
            >
              {hubs?.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setChatVisible(false)}
              className="text-muted-foreground hover:text-foreground text-lg leading-none px-1"
              title="Close chat"
            >
              ×
            </button>
          </div>
          {kbAgent && (
            <StickToBottom className="w-full flex-1 min-h-0">
              <AgentChatSidebar key={kbAgent.id} agent={kbAgent} onClose={() => setChatVisible(false)} />
            </StickToBottom>
          )}
        </div>
      )}

      {/* Floating chat button when panel is hidden */}
      {!isInitialPage && !chatVisible && (
        <Button
          variant="primary"
          size="icon"
          className="fixed bottom-6 right-6 rounded-full h-12 w-12 shadow-lg z-10"
          onClick={() => setChatVisible(true)}
          title="Open Knowledge Chat"
        >
          <MessageSquare className="h-5 w-5" />
        </Button>
      )}
    </div>
  );
}

function KhubHeader() {
  const { t } = useTranslation('knowledgeHub');
  const dispatch = useDispatch();

  const handleCreateClick = () => {
    dispatch(toggleModal(FILE_UPLOAD_MODE.ADD));
    dispatch(setTabValue('upload'));
  };

  return (
    <section className="space-y-6 px-4 pt-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold text-foreground" data-testid="knowledge-hub-heading">{t('title')}</h1>
          <p className="text-muted-foreground">{t('subtitle')}</p>
        </div>
        <div className="flex-shrink-0">
          <Button variant="primary" onClick={handleCreateClick} data-testid="add-knowledge-hub-button">
            <Plus className="h-4 w-4" />
            {t('table.actionBtns.addKnowlegeHub', 'Add Knowledge Hub')}
          </Button>
        </div>
      </header>
      <KnowledgeHubInitial modalOnly={true} />
    </section>
  );
}
