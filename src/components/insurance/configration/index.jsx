import { ArrowLeft } from 'lucide-react';
import { InsurerSection } from './InsurerSection';
import { PremiumSlabsSection } from './PremiumSlabsSection';
import { DocumentsSection } from './DocumentsSection';
import { BatchDurationSection } from './BatchDurationSection';
import { DefaultCoverageSection } from './DefaultCoverageSection';
import { useNavigate } from 'react-router-dom';
import Container from '../common/Container';
import { Title } from '@/components/ui/title';
import Text from '@/components/ui/text';

function PageHeader() {
  const nav = useNavigate();

  return (
    <div className="flex flex-col items-start justify-between gap-1">
      <button
        onClick={() => nav(-1)}
        className="flex items-center gap-1.5 mb-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft size={13} />

        <span>

          Back to dashboard
        </span>
      </button>

      <div className="flex items-center gap-2">
        <Title>Insurance setup</Title>

        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/25">
          Open enrollment · 2026
        </span>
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

        <div className="space-y-5">
          <InsurerSection />

          <PremiumSlabsSection />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start [&>*]:min-w-0">
            <DocumentsSection />

            <BatchDurationSection />
          </div>

          <DefaultCoverageSection />
        </div>
      </div>
    </Container>
  );
}
