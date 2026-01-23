import KHubResources from '@/components/knowledge-hub/KHubResources';
import KnowledgeHubInitial from '@/components/knowledge-hub/KnowledgeHub';
import { LoadingScreen } from '@/components/LoadingScreen';
import SuspenseWithErrBry from '@/components/suspense-with-err-bry';
import Flex from '@/components/ui/flex';
import Text from '@/components/ui/text';
import { Title } from '@/components/ui/title';
import { cn } from '@/lib/utils';
import { useSelector } from 'react-redux';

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
  return (
    <header className="mb-6 mt-4 px-4 flex justify-between items-center sm:px-6 lg:px-8">
      <Flex className="flex-col">
        <Title className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">
          Knowledge Hub
        </Title>

        <Text className="mt-1 text-gray-600 dark:text-gray-400">
          Centralized oversight of all Knowledge Hubs in your workspace.
        </Text>
      </Flex>

      <KnowledgeHubInitial />
    </header>
  );
}
