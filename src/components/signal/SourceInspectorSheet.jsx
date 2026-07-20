import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import IntegrationCard from '@/components/signal/IntegrationCard';
import IntakeCard from '@/components/signal/IntakeCard';
import AwsStackWizard from '@/components/signal/AwsStackWizard';
import { isIntakeSource } from '@/components/signal/pipeline/pipelineModel';

// SourceInspectorSheet — clicking a board node opens the existing source
// inspector content (IntegrationCard / IntakeCard: setup & connect, credentials,
// test event, incident types) in a right-hand Sheet instead of an inline card.
// The AWS group's onboarding opens the AwsStackWizard here too.

export default function SourceInspectorSheet({
  inspect,
  onOpenChange,
  sources,
  sourceStats,
  awsStack,
  canAdmin,
  onChanged,
}) {
  const open = Boolean(inspect);
  const isAws = inspect?.kind === 'aws';
  const source = !isAws ? (sources || []).find((s) => s.key === inspect?.key) : null;
  const readOnly = !canAdmin || Boolean(source?.configurationUnavailable);

  return (
    <Sheet open={open} onOpenChange={(next) => (!next ? onOpenChange(null) : null)}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        {isAws ? (
          <>
            <SheetHeader>
              <SheetTitle>AWS onboarding</SheetTitle>
              <SheetDescription>
                One CloudFormation deploy wires alarms, change calls, RDS + Health events into
                Signal — auth, retries and DLQ included.
              </SheetDescription>
            </SheetHeader>
            <div className="mt-4">
              <AwsStackWizard awsStack={awsStack} sourceStats={sourceStats} onChanged={onChanged} />
            </div>
          </>
        ) : source ? (
          <>
            <SheetHeader>
              <SheetTitle>{source.name || source.key}</SheetTitle>
              <SheetDescription>
                Setup &amp; connect, credentials, test events
                {isIntakeSource(source) ? '' : ', and the incident-type catalog'} for this source.
              </SheetDescription>
            </SheetHeader>
            <div className="mt-4">
              {isIntakeSource(source) ? (
                <IntakeCard
                  source={source}
                  stats={sourceStats?.[source.key]}
                  onChanged={onChanged}
                  readOnly={readOnly}
                />
              ) : (
                <IntegrationCard
                  source={source}
                  stats={sourceStats?.[source.key]}
                  onChanged={onChanged}
                  readOnly={readOnly}
                />
              )}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
