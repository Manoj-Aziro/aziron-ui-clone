import { CreateNewIcon } from '../../components/icons/CreateNewIcon';
import { Button } from '@/components/ui/button';

export default function index() {
  return (
    <main className="flex gap-2.5 flex-col justify-center items-center h-full">
      <CreateNewIcon />
      <p>Create your first Knowledge Hub to begin uploading and embedding documents.</p>
      <Button variant="primary">
        <span>+</span>
        <span>Add Knowledge Hub</span>
      </Button>
    </main>
  );
}
