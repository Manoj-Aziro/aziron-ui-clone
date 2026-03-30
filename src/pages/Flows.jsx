import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import AgentChatSidebar from '@/components/agent/AgentChatSidebar';
import { useAgentSidebar, useHeaderActions } from '@/components/app-layout';
import FlowBuilder from '@/components/flow-builder/FlowBuilder';
import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/EmptyState';
import noDataFound from '@/assets/svg/noDataFound.svg';
import { Check, PanelRight, Plus, X as XIcon } from 'lucide-react';
import { IconDotsVertical } from '@tabler/icons-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { getFlows, createFlow, updateFlow } from '@/services/apiService';
import { toast } from 'sonner';
import { ResizableLayout } from '@/layouts/resize-layout';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const unwrapFlowPayload = (payload) => {
  if (!payload || typeof payload !== 'object') {
    return payload;
  }

  if (payload.data && typeof payload.data === 'object') {
    return payload.data;
  }

  return payload;
};

function FlowsSkeleton() {
  return (
    <div className="grid items-stretch gap-3 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
      {Array.from({ length: 10 }).map((_, index) => (
        <Card
          key={index}
          className="min-w-[20rem] w-full flex h-full flex-col justify-between border border-secondary"
        >
          <CardHeader className="flex flex-row items-start gap-3 p-2">
            <div className="flex-1 space-y-2 min-w-0">
              <Skeleton className="h-5 w-2/3 bg-secondary" />
              <Skeleton className="h-4 w-full bg-secondary" />
              <Skeleton className="h-4 w-4/5 bg-secondary" />
            </div>
            <Skeleton className="h-6 w-6 rounded-md bg-secondary" />
          </CardHeader>

          <CardFooter className="flex items-center justify-between border-t border-border p-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-16" />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

function Flows() {
  const { t } = useTranslation('flows');
  const navigate = useNavigate();
  const { flowId } = useParams();
  const location = useLocation();
  const {
    selectedAgent,
    selectAgent,
    clearAgentSelection,
    isAgentSidebarOpen,
    rightSidebarContainerRef,
    setLeftSidebarOpen,
  } = useAgentSidebar();
  const [flows, setFlows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedFlowVersion, setSelectedFlowVersion] = useState(null);
  const [flowHeaderConfig, setFlowHeaderConfig] = useState(null);
  const [executeMenuOpen, setExecuteMenuOpen] = useState(false);
  const { setHeaderRightContent, setBreadcrumbOverride } = useHeaderActions();
  const autoOpenedFlowChatRef = useRef(null);

  const isCreatePage = location.pathname === '/create-flow';
  const isEditPage = !isCreatePage && flowId;
  const isBuilderView = isCreatePage || isEditPage;
  const preloadedFlowData = isEditPage ? location.state?.flowData : null;
  const flowChatAgent = useMemo(() => {
    if (!flowId) {
      return null;
    }

    return {
      id: String(flowId),
      name: preloadedFlowData?.name || t('execution.defaultName'),
      description: preloadedFlowData?.description || t('execution.defaultDescription'),
      provider: 'flow',
      model: 'flow-stream',
      quick_prompts: [],
      isFlow: true,
      flowVersion: selectedFlowVersion,
    };
  }, [flowId, preloadedFlowData?.name, preloadedFlowData?.description, selectedFlowVersion, t]);

  useEffect(() => {
    let isMounted = true;

    // Fetch flows on component mount (only for list view)
    if (!isBuilderView) {
      const fetchFlows = async () => {
        setLoading(true);
        setError(null);

        try {
          const response = await getFlows();
          const data = Array.isArray(response?.data) ? response.data : [];

          if (isMounted) {
            setFlows(data);
          }
        } catch (fetchError) {
          if (isMounted) {
            const message =
              fetchError instanceof Error ? fetchError.message : t('list.error.loadFailed');
            setError(message);
          }
        } finally {
          if (isMounted) {
            setLoading(false);
          }
        }
      };

      fetchFlows();
    }

    return () => {
      isMounted = false;
    };
  }, [isBuilderView]);

  useEffect(() => {
    if (!isBuilderView && selectedAgent?.isFlow) {
      clearAgentSelection();
    }
  }, [clearAgentSelection, isBuilderView, selectedAgent]);

  useEffect(() => {
    if (!isBuilderView || !flowId || !selectedAgent?.isFlow) {
      return;
    }

    if (String(selectedAgent.id) !== String(flowId)) {
      clearAgentSelection();
    }
  }, [clearAgentSelection, flowId, isBuilderView, selectedAgent]);

  useEffect(() => {
    if (!isEditPage || !flowId || !flowChatAgent) {
      return;
    }

    const flowKey = String(flowId);
    if (autoOpenedFlowChatRef.current === flowKey) {
      return;
    }

    selectAgent(flowChatAgent);
    setLeftSidebarOpen(false);
    autoOpenedFlowChatRef.current = flowKey;
  }, [flowChatAgent, flowId, isEditPage, selectAgent, setLeftSidebarOpen]);

  useEffect(() => {
    if (!isEditPage) {
      autoOpenedFlowChatRef.current = null;
    }
  }, [isEditPage]);

  useEffect(() => {
    if (!flowId) {
      setSelectedFlowVersion(null);
      return;
    }

    const preloadedVersion = preloadedFlowData?.latest_version ?? preloadedFlowData?.latestVersion;
    if (
      preloadedVersion !== undefined &&
      preloadedVersion !== null &&
      `${preloadedVersion}`.trim()
    ) {
      setSelectedFlowVersion(String(preloadedVersion));
    }
  }, [flowId, preloadedFlowData?.latest_version, preloadedFlowData?.latestVersion]);

  const handleCreateFlow = useCallback(() => {
    navigate('/create-flow');
  }, [navigate]);

  const handleOpenFlow = useCallback(
    (flow) => {
      navigate(`/flows/${flow.id}`, {
        state: { flowData: flow },
      });
    },
    [navigate]
  );

  const handleSubmit = useCallback(
    async (flowPayload, options = {}) => {
      const saveAsNewVersion = Boolean(options?.saveAsNewVersion);

      try {
        if (isEditPage && flowId) {
          const updatePayload = {
            ...flowPayload,
            save_as_new_version: saveAsNewVersion,
          };
          const updateResponse = await updateFlow(flowId, updatePayload);
          const updatedFlow = unwrapFlowPayload(updateResponse?.data ?? updateResponse);
          const nextVersion = updatedFlow?.latest_version ?? updatedFlow?.latestVersion;
          if (nextVersion !== undefined && nextVersion !== null) {
            setSelectedFlowVersion(String(nextVersion));
          }
          toast.success(
            saveAsNewVersion ? t('builder.saveAsNewVersionSuccess') : t('builder.updateSuccess')
          );

          const flowsResponse = await getFlows();
          setFlows(Array.isArray(flowsResponse?.data) ? flowsResponse.data : []);
        } else {
          const createResponse = await createFlow(flowPayload);
          const createdFlow = unwrapFlowPayload(createResponse?.data ?? createResponse);
          const createdFlowId = createdFlow?.id;
          const createdVersion = createdFlow?.latest_version ?? createdFlow?.latestVersion;

          toast.success(t('builder.createSuccess'));

          if (createdVersion !== undefined && createdVersion !== null) {
            setSelectedFlowVersion(String(createdVersion));
          }

          if (createdFlowId) {
            navigate(`/flows/${createdFlowId}`, {
              state: { flowData: createdFlow },
            });
            return;
          }
        }
      } catch (error) {
        console.error('Submit error:', error);
        toast.error(error.response?.data?.message || error.message || t('builder.submitFailed'));
      }
    },
    [flowId, isEditPage, navigate]
  );

  const handleSelectedVersionChange = useCallback((nextVersion) => {
    if (nextVersion === null || nextVersion === undefined || `${nextVersion}`.trim() === '') {
      setSelectedFlowVersion(null);
      return;
    }
    setSelectedFlowVersion(String(nextVersion));
  }, []);

  const handleFlowExecute = useCallback(async () => {
    if (!flowId || !flowChatAgent) {
      toast.error(t('execution.openSavedFlowFirst'));
      return;
    }

    selectAgent(flowChatAgent);
    setLeftSidebarOpen(false);
  }, [flowChatAgent, flowId, selectAgent, setLeftSidebarOpen, t]);

  const isFlowSidebarOpen = Boolean(
    isBuilderView &&
    flowId &&
    isAgentSidebarOpen &&
    selectedAgent &&
    selectedAgent.isFlow &&
    String(selectedAgent.id) === String(flowId) &&
    rightSidebarContainerRef?.current
  );

  const hasFlows = flows.length > 0;

  useEffect(() => {
    if (!isBuilderView || !flowHeaderConfig) {
      setHeaderRightContent(null);
      setBreadcrumbOverride(null);
      return;
    }

    const flowTitle = flowHeaderConfig.flowName || 'Untitled Flow';

    // Right-side header content: only version selector + 3-dot menu
    const header = (
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-6">
          {/* Version Popover */}
          {Array.isArray(flowHeaderConfig.versions) &&
          flowHeaderConfig.versions.length > 0 &&
          typeof flowHeaderConfig.onVersionChange === 'function' ? (
            <Popover>
              <PopoverTrigger asChild>
                {/* <p>version</p> */}
                <Button
                  variant="outline"
                  size="sm"
                  className="h-auto min-h-9 min-w-[40px] max-w-[40px] px-2 py-1.5 text-left text-xs font-normal leading-tight"
                  type="button"
                  aria-label="Select version"
                  disabled={flowHeaderConfig.isVersionLoading}
                >
                  <span className="block truncate">
                    {flowHeaderConfig.versions.find(
                      (v) => String(v.value) === String(flowHeaderConfig.selectedVersion)
                    )?.shortLabel ?? flowHeaderConfig.flowVersionLabel}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="p-0 w-[160px] max-h-60 overflow-y-auto">
                <div className="">
                  {flowHeaderConfig.versions.map((version) => {
                    const isActive =
                      String(flowHeaderConfig.selectedVersion) === String(version.value);

                    return (
                      <Button
                        variant={isActive ? 'secondary' : 'ghost'}
                        key={String(version.value)}
                        className={`h-auto w-full justify-start rounded px-3 py-2 text-left text-xs leading-tight ${isActive ? 'bg-accent font-semibold text-accent-foreground' : 'text-foreground hover:bg-accent hover:text-accent-foreground'}`}
                        onClick={() => flowHeaderConfig.onVersionChange(String(version.value))}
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
            <span className="rounded-md border border-border px-2 py-1 text-sm text-muted-foreground">
              {flowHeaderConfig.flowVersionLabel}
            </span>
          )}
        </div>

        <Popover open={executeMenuOpen} onOpenChange={setExecuteMenuOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="icon" type="button" className="h-9 w-9">
              <IconDotsVertical className="h-4 w-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-32 p-1" style={{ zIndex: 200 }}>
            <button
              type="button"
              className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm flex items-center gap-2"
              onClick={() => {
                flowHeaderConfig.onExecuteFlow();
                setExecuteMenuOpen(false);
              }}
              disabled={flowHeaderConfig.isExecuteDisabled}
            >
              Execute
            </button>
            {flowHeaderConfig.isEditMode && (
              <button
                type="button"
                className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm flex items-center gap-2"
                onClick={flowHeaderConfig.onSaveVersion}
                disabled={flowHeaderConfig.isSaveVersionDisabled}
              >
                Save
              </button>
            )}
          </PopoverContent>
        </Popover>
        <Button
          variant="outline"
          size="icon"
          type="button"
          className={`h-9 w-9 ${isFlowSidebarOpen ? 'bg-primary text-primary-foreground' : ''}`}
          onClick={() => {
            if (isFlowSidebarOpen) {
              clearAgentSelection();
            } else {
              flowHeaderConfig.onExecuteFlow();
            }
          }}
        >
          <PanelRight className="h-4 w-4" />
        </Button>
      </div>
    );

    setHeaderRightContent(header);

    // Breadcrumb override: flow name editing directly in breadcrumb
    setBreadcrumbOverride({
      node: flowHeaderConfig.isEditingFlowName ? (
        <span className="inline-flex items-center gap-1.5">
          <Input
            value={flowHeaderConfig.editingFlowName}
            onChange={(e) => flowHeaderConfig.onEditingFlowNameChange(e.target.value)}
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
      ) : (
        <button
          type="button"
          className="text-sm font-medium cursor-pointer transition-colors text-foreground"
          onClick={flowHeaderConfig.onFlowNameEdit}
          title="Click to edit flow name"
        >
          {flowTitle}
        </button>
      ),
    });

    return () => {
      setHeaderRightContent(null);
      setBreadcrumbOverride(null);
    };
  }, [
    isBuilderView,
    flowHeaderConfig,
    setHeaderRightContent,
    setBreadcrumbOverride,
    executeMenuOpen,
    isFlowSidebarOpen,
    clearAgentSelection,
  ]);

  // Show builder view for create or edit
  if (isBuilderView) {
    return (
      <ResizableLayout>
        <ResizableLayout.LeftPanel>
          <section className="h-full">
            <Card className="h-full overflow-hidden rounded-none bg-card hover:bg-card shadow-sm">
              <FlowBuilder
                flowId={flowId}
                initialFlowData={preloadedFlowData}
                onSubmit={handleSubmit}
                onExecute={handleFlowExecute}
                onSelectedVersionChange={handleSelectedVersionChange}
                onHeaderConfigChange={setFlowHeaderConfig}
              />
            </Card>
          </section>
        </ResizableLayout.LeftPanel>

        {isFlowSidebarOpen && (
          <ResizableLayout.RightPanel isSelectedAgent={Boolean(selectedAgent)} className="flex">
            <AgentChatSidebar
              key={selectedAgent.id}
              agent={selectedAgent}
              onClose={clearAgentSelection}
              showExpandToggle={false}
              className="flex"
            />
          </ResizableLayout.RightPanel>
        )}
      </ResizableLayout>
    );
  }

  // Show list view
  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2 flex justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">{t('list.title')}</h1>
          <p className="text-muted-foreground">{t('list.subtitle')}</p>
        </div>
        {hasFlows && (
          <div className="flex gap-2">
            <Button variant="primary" onClick={handleCreateFlow}>
              <Plus className="h-4 w-4" />
              {t('create.button')}
            </Button>
          </div>
        )}
      </header>

      {loading && <FlowsSkeleton />}

      {!loading && !hasFlows && !error && (
        <EmptyState
          image={noDataFound}
          imageAlt={t('list.empty.imageAlt')}
          title={t('list.empty.title')}
          description={t('list.empty.description')}
          buttonLabel={t('list.empty.buttonLabel')}
          buttonIcon={Plus}
          onButtonClick={handleCreateFlow}
        />
      )}

      {!loading && error && (
        <Card className="border-destructive/40 bg-destructive/5 text-destructive">
          <CardHeader>
            <CardTitle>{t('list.error.title')}</CardTitle>
            <CardDescription className="text-destructive/80">{error}</CardDescription>
          </CardHeader>
        </Card>
      )}

      {!loading && hasFlows && (
        <div className="grid items-stretch gap-3 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
          {flows.map((flow) => (
            <FlowCard key={flow.id} flow={flow} handleOpenFlow={handleOpenFlow} />
          ))}
        </div>
      )}
    </section>
  );
}

function FlowCard({ flow, handleOpenFlow }) {
  const { t } = useTranslation('flows');
  const [open, setOpen] = useState(false);
  return (
    <Card
      key={flow.id}
      className="min-w-[20rem] w-full flex h-full flex-col justify-between border border-secondary cursor-pointer transition-colors hover:bg-accent/20"
      role="button"
      tabIndex={0}
      onClick={() => handleOpenFlow(flow)}
      onKeyDown={(event) => {
        if (event.currentTarget !== event.target) {
          return;
        }

        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          handleOpenFlow(flow);
        }
      }}
    >
      <CardHeader className="flex flex-col gap-3 p-2">
        <div className="flex flex-row items-start justify-between gap-2">
          <CardTitle className="text-lg font-semibold flex-1">
            {flow.name || t('untitled')}
          </CardTitle>

          {/* VERSION AND OPTIONS MENU */}
          <div className="flex items-start gap-2">
            <span className="text-xs px-2 py-1 rounded-xl border border-border text-muted-foreground">
              {flow.version
                ? flow.version.startsWith('v')
                  ? flow.version
                  : `v${flow.version}`
                : 'v1.0.0'}
            </span>
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={t('moreOptions')}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground hover:opacity-80"
                  onClick={(event) => event.stopPropagation()}
                >
                  <IconDotsVertical className="h-4 w-4" />
                </button>
              </PopoverTrigger>

              <PopoverContent align="end" className="w-36 p-1" style={{ zIndex: 200 }}>
                <button
                  onClick={(event) => {
                    event.stopPropagation();
                    handleOpenFlow(flow);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm flex items-center gap-2"
                >
                  {t('card.execute')}
                </button>

                <button
                  onClick={(event) => {
                    event.stopPropagation();
                    // TODO: Add delete functionality
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-muted rounded text-sm flex items-center gap-2"
                >
                  {t('card.delete')}
                </button>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        <CardDescription className="line-clamp-3 leading-5 break-words w-full">
          {flow.description || t('noDescription')}
        </CardDescription>
      </CardHeader>

      <CardFooter className="flex items-center justify-between border-t border-border p-2 min-w-0">
        <span className="text-xs text-muted-foreground truncate">
          {t('card.startNode')}:{' '}
          <span className="text-foreground font-medium">
            {flow.start_node || flow.startNode || t('card.notSet')}
          </span>
        </span>
        <span className="text-xs text-muted-foreground truncate">
          {t('card.stepsCount', { count: flow.nodes?.length || 0 })} • {t('card.updated')}{' '}
          {flow.updated_at || flow.updatedAt
            ? new Date(flow.updated_at || flow.updatedAt).toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })
            : 'N/A'}
        </span>
      </CardFooter>
    </Card>
  );
}

export default Flows;
