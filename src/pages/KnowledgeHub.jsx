import KHubResources from '@/components/knowledge-hub/KHubResources';
import KnowledgeHubInitial from '@/components/knowledge-hub/KnowledgeHub';
import KHubDocViewer from '@/components/knowledge-hub/KHubDocViewer';
import { LoadingScreen } from '@/components/LoadingScreen';
import SuspenseWithErrBry from '@/components/suspense-with-err-bry';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { fetchMicrosoftConnections } from '@/lib/appConnections';
import { Plus } from 'lucide-react';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { useEffect } from 'react';
import { toggleModal, setTabValue, setCloudConnections } from '@/redux/slices/kHubSlice';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';

export default function KnowledgeHub() {
  const dispatch = useDispatch();
  const { isInitialPage, viewerFile } = useSelector((state) => state.kHub);

  // Handle return from Microsoft OAuth — open connection list tab
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('onedrive_auth') === 'success') {
      fetchMicrosoftConnections()
        .then((connections) => {
          dispatch(setCloudConnections(connections));
          dispatch(toggleModal(FILE_UPLOAD_MODE.ADD));
          dispatch(setTabValue('cloud-connections'));
          window.history.replaceState({}, '', window.location.pathname);
        })
        .catch(() => {});
    }
  }, [dispatch]);

  // Full-page document viewer — replaces hub list entirely
  if (viewerFile) {
    return (
      <div className="flex flex-col h-full overflow-hidden">
        <KHubDocViewer />
      </div>
    );
  }

  return (
    <div className="flex h-full overflow-hidden">
      <div className="flex flex-col min-w-0 flex-1 overflow-hidden">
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
          <h1
            className="text-3xl font-semibold text-foreground"
            data-testid="knowledge-hub-heading"
          >
            {t('title')}
          </h1>
          <p className="text-muted-foreground">{t('subtitle')}</p>
        </div>
        <div className="flex-shrink-0">
          <Button
            variant="primary"
            onClick={handleCreateClick}
            data-testid="add-knowledge-hub-button"
          >
            <Plus className="h-4 w-4" />
            {t('table.actionBtns.addKnowlegeHub', 'Add Knowledge Hub')}
          </Button>
        </div>
      </header>
      <KnowledgeHubInitial modalOnly={true} />
    </section>
  );
}
