import Flex from '../ui/flex';
import FileListHeader from './comp/files-list-header';

export default function EditList() {
  return (
    <Flex className="flex-col gap-2">
      <form>
        <FileListHeader />
      </form>
    </Flex>
  );
}
