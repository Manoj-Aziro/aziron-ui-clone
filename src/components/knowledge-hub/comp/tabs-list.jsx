import EditList from '../edit-list';
import FilesList from '../files-list';
import KhubForm from '../kh-form';
import { KHubUpload } from '../kh-upload';
import KhConnectionsList from '../KhConnectionsList';
import KhOneDriveFilePicker from '../KhOneDriveFilePicker';

// DO NOT CHANGE THE ORDER OF THE FIRST 4 TABS — the flow and KhFooter depend on index positions.
export const tabsList = [
  { val: 'upload', comp: <KHubUpload /> },
  { val: 'files-list', comp: <FilesList /> },
  { val: 'form', comp: <KhubForm /> },
  { val: 'edit-list', comp: <EditList /> },
  { val: 'cloud-connections', comp: <KhConnectionsList /> },
  { val: 'cloud-files', comp: <KhOneDriveFilePicker /> },
];
