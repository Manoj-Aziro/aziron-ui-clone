import { startTransition, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import PropTypes from 'prop-types';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useSuspenseQuery } from '@tanstack/react-query';

import AgentChatSidebar from '@/components/agent/AgentChatSidebar';
import { SourcesDrawer } from '@/components/chat/source-citations/SourcesDrawer';
import { SourcesPanelContext } from '@/components/chat/source-citations/SourcesPanelContext';
import { AgentsListView } from '@/components/agent/AgentsListView';
import { AgentsLoadingSkeleton } from '@/components/agent/AgentsSkeleton';
import { revokeBlobUrls } from '@/components/agent/utils';
import { useAgentListFilters } from '@/components/agent/useAgentListFilters';
import { useAgentSidebar } from '@/components/app-layout/useAgentSidebar';
import DocumentPreviewPanel from '@/components/document/DocumentPreviewPanel';
import StickToBottom from '@/components/stick-to-bottom';
import SuspenseWithErrBry from '@/components/suspense-with-err-bry';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';
import { ResizableLayout } from '@/layouts/resize-layout';
import { resolveHistorySelection } from '@/lib/conv-hist-utils';
import { setAgentConversationHistory } from '@/redux/slices/chatSlice';
import {
  closeDocumentPreview,
  clearSelectedFiles,
  selectPreviewData,
  selectPreviewSelectedFiles,
} from '@/redux/slices/documentPreviewSlice';
import { getAgents } from '@/services/apiService';
import { AGNTS_KEY } from '@/constants/agents-constants';

const VIEW_STORAGE_KEY = 'agents:view';

function getInitialView() {
  if (typeof window === 'undefined') {
    return 'grid';
  }
  return window.localStorage?.getItem(VIEW_STORAGE_KEY) === 'list' ? 'list' : 'grid';
}

function ErrorFallback({ error }) {
  const { t } = useTranslation('agents');
  return (
    <section className="px-4 py-6 lg:px-8">
      <Card className="text-destructive">
        <CardHeader className="pb-2">
          <CardTitle>{t('listTitle')}</CardTitle>
          <CardDescription className="text-destructive">
            {error?.message ?? error ?? t('createError')}
          </CardDescription>
        </CardHeader>
      </Card>
    </section>
  );
}

ErrorFallback.propTypes = {
  error: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
};

function AgentsContent() {
  const { selectedAgent, openCreateAgentDialog, selectAgent } = useAgentSidebar();
  const [view, setView] = useState(getInitialView);

  const { data: agents } = useSuspenseQuery({
    queryKey: [AGNTS_KEY],
    queryFn: async ({ signal }) => {
      const { data } = await getAgents(signal);

      return Array.isArray(data) ? data : [];
    },
    staleTime: 10 * 60 * 1000, // 10 minutes
  });

  const nonFlowAgents = agents.filter((agent) => agent.isFlow === false);

  const {
    searchQuery,
    setSearchQuery,
    statFilter,
    statChipClass,
    toggleStatFilter,
    total,
    activeN,
    disabledN,
    publicN,
    privateN,
    filteredAgents,
  } = useAgentListFilters(nonFlowAgents);

  const handleViewChange = (next) => {
    setView(next);
    window.localStorage?.setItem(VIEW_STORAGE_KEY, next);
  };

  return (
    <AgentsListView
      hasAgents={nonFlowAgents.length > 0}
      searchQuery={searchQuery}
      setSearchQuery={setSearchQuery}
      statFilter={statFilter}
      statChipClass={statChipClass}
      toggleStatFilter={toggleStatFilter}
      total={total}
      activeN={activeN}
      disabledN={disabledN}
      publicN={publicN}
      privateN={privateN}
      filteredAgents={filteredAgents}
      view={view}
      onViewChange={handleViewChange}
      selectedAgentId={selectedAgent?.id}
      onSelectAgent={(agent) => startTransition(() => selectAgent(agent))}
      onCreateAgent={() => openCreateAgentDialog()}
    />
  );
}

export default function Agents() {
  const { t } = useTranslation('agents');
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { selectedAgent, clearAgentSelection, selectAgent } = useAgentSidebar();
  const pendingHistorySelection = location.state?.pendingHistorySelection;

  const isSidebarOpen = Boolean(selectedAgent);

  // The left panel shows either the agents list or, when a chat message opens a
  // document preview, the DocumentViewer. Owning this here keeps AgentChatSidebar
  // a pure sidebar (single responsibility).
  const previewData = useAppSelector(selectPreviewData);
  const selectedFiles = useAppSelector(selectPreviewSelectedFiles);

  // Sources shown in the left preview panel (opened from a message's "N sources"
  // pill via SourcesPanelContext).
  const [sourcesPanelData, setSourcesPanelData] = useState(null);

  // Reset the preview whenever the active agent changes (or is cleared).
  useEffect(() => {
    dispatch(closeDocumentPreview());
    dispatch(clearSelectedFiles());
    setSourcesPanelData(null);
  }, [selectedAgent?.id, dispatch]);

  // Cleanup any preview blob URLs on unmount.
  useEffect(() => {
    return () => {
      revokeBlobUrls(selectedFiles);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!pendingHistorySelection?.id) {
      return;
    }

    let isCancelled = false;

    navigate(
      {
        pathname: location.pathname,
        search: location.search,
      },
      {
        replace: true,
        state: null,
      }
    );

    const openPendingConversation = async () => {
      try {
        const selection = await resolveHistorySelection(pendingHistorySelection);

        if (!selection || isCancelled) {
          return;
        }

        selectAgent(selection.agent);
        dispatch(
          setAgentConversationHistory({
            agentId: selection.agent.id,
            messages: selection.normalizedMessages,
            conversationId: selection.conversationData.id,
          })
        );
      } catch (error) {
        console.error('Failed to open pending conversation history', error);
        toast.error(error?.message || t('agent-chat:errorLoadConversation'));
      }
    };

    openPendingConversation();

    return () => {
      isCancelled = true;
    };
  }, [
    dispatch,
    location.pathname,
    location.search,
    navigate,
    pendingHistorySelection,
    selectAgent,
    t,
  ]);

  return (
    <SourcesPanelContext.Provider value={setSourcesPanelData}>
      {/* Flat flex row: the resizable [list | chat] layout, then a sources drawer
          docked to the RIGHT of the chat. The chat panel holds its pixel width
          (keepPixelWidth), so opening the drawer shrinks the LEFT column (agents
          list / document preview) while the chat keeps its width, and an open
          document preview reflows to fit its narrower column. */}
      <div className="relative flex h-full w-full overflow-hidden">
        <ResizableLayout className="min-w-0 flex-1">
          <ResizableLayout.LeftPanel>
            {previewData ? (
              <DocumentPreviewPanel
                previewData={previewData}
                onClose={() => dispatch(closeDocumentPreview())}
              />
            ) : (
              <SuspenseWithErrBry
                fallback={<AgentsLoadingSkeleton />}
                errorFallback={({ error }) => <ErrorFallback error={error} />}
              >
                <AgentsContent />
              </SuspenseWithErrBry>
            )}
          </ResizableLayout.LeftPanel>

          {isSidebarOpen && (
            <ResizableLayout.RightPanel
              isSelectedAgent={isSidebarOpen}
              className="flex"
              keepPixelWidth
            >
              <StickToBottom className="w-full">
                <AgentChatSidebar
                  key={selectedAgent.id}
                  agent={selectedAgent}
                  onClose={clearAgentSelection}
                  className="flex"
                />
              </StickToBottom>
            </ResizableLayout.RightPanel>
          )}
        </ResizableLayout>

        <SourcesDrawer
          sources={sourcesPanelData}
          onClose={() => setSourcesPanelData(null)}
          desktopWidthClass="md:w-[22rem]"
        />
      </div>
    </SourcesPanelContext.Provider>
  );
}
