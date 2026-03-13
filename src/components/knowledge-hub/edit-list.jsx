import { useSelector } from 'react-redux';
import Flex from '../ui/flex';
import FileListHeader from './comp/files-list-header';
import FilesListTable from './files-list-table';
import { Input } from 'postcss';
import { DialogClose, DialogFooter } from '../ui/dialog';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import Text from '../ui/text';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';

export default function EditList() {
  const { tableData, resource, isLoading, isModalOpen: mode } = useSelector((state) => state.kHub);
  return (
    <Flex className="flex-col gap-2">
      <form>
        <Input
          id="k-h-name"
          type="text"
          placeholder="Enter Knowledge Hub Name"
          name="k-h-name"
          defaultValue={resource?.name || ''}
        />

        {formErrors.nameErr && <Text className="text-destructive">{formErrors.nameErr}</Text>}

        <Textarea
          name="k-h-description"
          className="w-full px-3 py-2 h-52 border border-border rounded-md focus:outline-none"
          defaultValue={resource?.description || ''}
        ></Textarea>

        {formErrors.descErr && <Text className="text-destructive">{formErrors.descErr}</Text>}

        <FileListHeader />

        <FilesListTable />

        <DialogFooter className="flex flex-col md:flex-row justify-end">
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>

          <Button disabled={isLoading} type="submit" variant="primary">
            {isLoading ? 'Updating...' : 'Update Knowledge Hub'}
          </Button>
        </DialogFooter>
      </form>
    </Flex>
  );
}
