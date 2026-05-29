import { FlowCreateProvider } from '@/components/flow-builder/FlowCreateProvider';
import { FlowsBuilderView } from '@/components/flow-builder/comp/FlowsBuilderView';

export default function FlowCreate() {
  return (
    <FlowCreateProvider>
      <FlowsBuilderView />
    </FlowCreateProvider>
  );
}
