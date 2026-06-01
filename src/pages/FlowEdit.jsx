import { FlowModeProvider } from '@/components/flow-builder/FlowModeProvider';
import { FlowsBuilderView } from '@/components/flow-builder/comp/FlowsBuilderView';

export default function FlowEdit() {
  return (
    <FlowModeProvider mode="edit">
      <FlowsBuilderView />
    </FlowModeProvider>
  );
}
