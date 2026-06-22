import EditList from '../edit-list';
import FilesList from '../files-list';
import KhubForm from '../kh-form';
import { KHubUpload } from '../kh-upload';
import KhConnectionsList from '../KhConnectionsList';
import KhOneDriveFilePicker from '../KhOneDriveFilePicker';
import { tabsList as baseTabs } from './tab-config';

// DO NOT CHANGE THE ORDER OF THE FIRST 4 TABS — the flow and KhFooter depend on index positions.
export const tabsList = [
  { val: baseTabs[0].val, comp: <KHubUpload /> },
  { val: baseTabs[1].val, comp: <FilesList /> },
  { val: baseTabs[2].val, comp: <KhubForm /> },
  { val: baseTabs[3].val, comp: <EditList /> },
  { val: baseTabs[4].val, comp: <KhConnectionsList /> },
  { val: baseTabs[5].val, comp: <KhOneDriveFilePicker /> },
];
