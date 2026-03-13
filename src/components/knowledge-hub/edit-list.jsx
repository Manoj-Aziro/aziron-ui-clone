import { useSelector } from 'react-redux';
import { useState, useRef, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import Flex from '../ui/flex';
import FileListHeader from './comp/files-list-header';
import FilesListTable from './files-list-table';
import { Input } from '../ui/input';
import { DialogClose, DialogFooter } from '../ui/dialog';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import Text from '../ui/text';
import { FILE_UPLOAD_MODE } from '@/constants/khub-constants';
import { cn } from '@/lib/utils';

export default function EditList() {
  const { tableData, resource, isLoading, isModalOpen: mode } = useSelector((state) => state.kHub);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isEditingDescription, setIsEditingDescription] = useState(false);

  const titleRef = useRef(null);
  const descriptionRef = useRef(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    defaultValues: {
      name: resource?.name || '',
      description: resource?.description || '',
    },
  });

  // Handle click outside for title input
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (titleRef.current && !titleRef.current.contains(event.target)) {
        setIsEditingTitle(false);
      }
    };

    if (isEditingTitle) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isEditingTitle]);

  // Handle click outside for description textarea
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (descriptionRef.current && !descriptionRef.current.contains(event.target)) {
        setIsEditingDescription(false);
      }
    };

    if (isEditingDescription) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isEditingDescription]);

  const onSubmit = (data) => {
    console.log('Form data:', data);
    // Handle form submission here
    // dispatch your update action with data.name and data.description
  };

  const { ref: nameRegisterRef, ...nameRegister } = register('name', {
    required: 'Knowledge Hub name is required',
    minLength: {
      value: 3,
      message: 'Name must be at least 3 characters',
    },
  });

  const { ref: descriptionRegisterRef, ...descriptionRegister } = register('description', {
    required: 'Description is required',
    minLength: {
      value: 10,
      message: 'Description must be at least 10 characters',
    },
  });

  return (
    <Flex className="flex-col gap-2">
      <form onSubmit={handleSubmit(onSubmit)}>
        <Input
          id="k-h-edit-name"
          type={isEditingTitle ? 'text' : 'button'}
          placeholder="Enter Knowledge Hub Name"
          {...nameRegister}
          ref={(e) => {
            nameRegisterRef(e);
            titleRef.current = e;
          }}
          onClick={() => setIsEditingTitle(true)}
          autoFocus={isEditingTitle}
          className={cn(
            'disabled:cursor-pointer disabled:opacity-100 text-left',
            isEditingTitle
              ? 'cursor-text'
              : 'cursor-pointer border-none ring-0 p-0 focus:ring-0 focus:outline-none'
          )}
        />

        {errors.name && <Text className="text-destructive">{errors.name.message}</Text>}

        <Textarea
          {...descriptionRegister}
          ref={(e) => {
            descriptionRegisterRef(e);
            descriptionRef.current = e;
          }}
          className={cn(
            'w-full rounded-md focus:outline-none disabled:cursor-pointer min-h-fit disabled:opacity-100',
            isEditingDescription
              ? 'cursor-text border-border'
              : 'cursor-pointer border-none ring-0 p-0 focus:ring-0 focus:outline-none resize-none opacity-50'
          )}
          onClick={() => setIsEditingDescription(true)}
          autoFocus={isEditingDescription}
          readOnly={!isEditingDescription}
        ></Textarea>

        {errors.description && (
          <Text className="text-destructive">{errors.description.message}</Text>
        )}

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
