import { FlowEditProvider } from '@/components/flow-builder/FlowEditProvider';
import { FlowsBuilderView } from '@/components/flow-builder/comp/FlowsBuilderView';

export default function FlowEdit() {
  return (
    <FlowEditProvider>
      <FlowsBuilderView />
    </FlowEditProvider>
  );
}
