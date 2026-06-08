import { ArrowLeft } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { InsurerSection } from './InsurerSection';
import { PremiumSlabsSection } from './PremiumSlabsSection';
import { DocumentsSection } from './DocumentsSection';
import { BatchDurationSection } from './BatchDurationSection';
import { DefaultCoverageSection } from './DefaultCoverageSection';
import { useNavigate } from 'react-router-dom';
import Container from '../common/Container';
import { Title } from '@/components/ui/title';
import Text from '@/components/ui/text';
import SetupProgress from './SetupProgress';
import SectionJumpNav from './SectionJump';
import PremiumMatrixSection from './premium-matrix/PremiumMatrix';
import { DEFAULT_PREMIUM_MATRIX } from './premium-matrix/utils';
import { fetchBatchConfigs, getBatchList } from '../common/api-batches';

function usePlanYear() {
  const { data: batchConfigs } = useQuery({
    queryKey: ['batch-configs'],
    queryFn: fetchBatchConfigs,
  });

  const firstBatchMonth = getBatchList(batchConfigs)?.[0]?.batchMonth;
  if (!firstBatchMonth) return null;

  const match = String(firstBatchMonth).match(/^(\d{4})/);
  return match ? match[1] : null;
}

function PageHeader() {
  const nav = useNavigate();
  const planYear = usePlanYear();

  return (
    <div className="flex flex-col items-start justify-between gap-1">
      <button
        onClick={() => nav(-1)}
        className="flex items-center gap-1.5 mb-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft size={13} />

        <span>Back to dashboard</span>
      </button>

      <div className="flex items-center gap-2">
        <Title>Insurance setup</Title>

        {planYear && (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/25">
            Plan year {planYear}
          </span>
        )}
      </div>

      <Text variant="muted">
        Set your insurer, age-based premiums, documents, and enrollment windows
      </Text>
    </div>
  );
}

export default function InsuranceConfigPage() {
  return (
    <Container>
      <div className="space-y-5">
        <PageHeader />

        <SectionJumpNav />

        <SetupProgress />

        <div className="space-y-5">
          <InsurerSection />

          <div id="section-default-coverage" className="scroll-mt-24">
            <DefaultCoverageSection />
          </div>

          <PremiumMatrixSection />

          {/* <BatchDurationSection /> */}

          {/* <DocumentsSection /> */}
        </div>
      </div>
    </Container>
  );
}
