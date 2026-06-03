import { FlowModeProvider } from '@/components/flow-builder/FlowModeProvider';
import { FlowsBuilderView } from '@/components/flow-builder/comp/FlowsBuilderView';

export default function FlowCreate() {
  return (
    <FlowModeProvider mode="create">
      <FlowsBuilderView />
    </FlowModeProvider>
  );
}
