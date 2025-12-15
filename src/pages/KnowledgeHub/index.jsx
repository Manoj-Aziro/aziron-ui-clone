import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { CreateNewIcon } from '../../components/icons/CreateNewIcon';
import uploadCloudIcon from '@/assets/svg/upload-cloud-icon.svg';
import Text from '@/components/ui/text';
import uploadIcon from '@/assets/svg/upload-icon.svg';
import gDriveIcon from '@/assets/svg/google-drive-icon.svg';
import dropboxIcon from '@/assets/svg/dropbox-icon.svg';
import oneDriveIcon from '@/assets/svg/onedrive-icon.svg';
import boxIcon from '@/assets/svg/box-icon.svg';
import atlassianIcon from '@/assets/svg/atlassian-icon.svg';

import { cn } from '@/lib/utils';

const iconsArr = [
  { src: gDriveIcon, alt: 'Google Drive' },
  { src: dropboxIcon, alt: 'Dropbox' },
  { src: oneDriveIcon, alt: 'OneDrive' },
  { src: boxIcon, alt: 'Box' },
  { src: atlassianIcon, alt: 'Atlassian' },
];

export default function Index() {
  return (
    <main className="flex gap-2.5 flex-col justify-center items-center h-full text-center transition-all duration-300 text-sm md:text-base">
      <CreateNewIcon />

      <Text>Create your first Knowledge Hub to begin uploading and embedding documents.</Text>

      <Dialog>
        <DialogTrigger asChild>
          <Button variant="primary">
            <span>+</span>

            <span>Add Knowledge Hub</span>
          </Button>
        </DialogTrigger>

        <DialogContent className="bg-[#0D1117]">
          <DialogHeader>
            <DialogTitle>Create Knowledge Hub</DialogTitle>

            <DialogDescription>
              Store the files and knowledge your AI agents will use for answering questions,
              reasoning, and workflows.
            </DialogDescription>
          </DialogHeader>

          <main>
            <section className="border border-dashed rounded-lg flex flex-col justify-center items-center gap-4 p-6">
              <img src={uploadCloudIcon} alt="upload icon" width={48} height={48} />

              <Text>
                Select a file or drag and drop here JPG, PNG or PDF, file size no more than 10MB
              </Text>

              <Button variant="az-ring">
                <span>
                  <img src={uploadIcon} alt="upload icon" width={12} height={12} />
                </span>

                <span>Upload file</span>
              </Button>
            </section>

            <div className="flex items-center w-full gap-2 ">
              <span className="flex-1 h-px border border-dashed" />
              <Text className="mx-1">OR</Text>
              <span className="flex-1 h-px border border-dashed" />
            </div>

            <section className="grid grid-cols-2 md:grid-cols-3 gap-2.5 justify-center">
              {iconsArr.map((service, idx, arr) => (
                <Button key={service} variant="outline" className={cn('bg-transparent')}>
                  <img src={service.src} alt={service.alt} />
                </Button>
              ))}
            </section>
          </main>

          <DialogFooter>
            <DialogClose asChild>
              <Button variant="az-secondary">Cancel</Button>
            </DialogClose>

            <Button type="submit" variant="primary">
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
