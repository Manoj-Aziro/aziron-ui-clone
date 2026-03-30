import KHubResources from '@/components/knowledge-hub/KHubResources';
import KnowledgeHubInitial from '@/components/knowledge-hub/KnowledgeHub';
import { LoadingScreen } from '@/components/LoadingScreen';
import SuspenseWithErrBry from '@/components/suspense-with-err-bry';
import { Button } from '@/components/ui/button';
import Flex from '@/components/ui/flex';
import Text from '@/components/ui/text';
import { Title } from '@/components/ui/title';
import { cn } from '@/lib/utils';
import { Plus } from 'lucide-react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';

export default function KnowledgeHub() {
  const { isInitialPage } = useSelector((state) => state.kHub);

  return (
    <>
      {!isInitialPage && <KhubHeader />}

      <SuspenseWithErrBry
        fallback={<LoadingScreen className="min-h-96 max-h-full bg-transparent" />}
      >
        <main className={cn(isInitialPage && 'h-full')}>
          {!isInitialPage && <KHubResources />}

          {isInitialPage && <KnowledgeHubInitial />}
        </main>
      </SuspenseWithErrBry>
    </>
  );
}

function KhubHeader() {
  const { t } = useTranslation('knowledgeHub');
  return (
    <section className="space-y-6 px-4 pt-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <header className="space-y-2 flex justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">{t('title')}</h1>
          <p className="text-muted-foreground">{t('subtitle')}</p>
        </div>
        <KnowledgeHubInitial />
      </header>
    </section>
  );
}
