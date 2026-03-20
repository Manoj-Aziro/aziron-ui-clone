import EditList from '../edit-list';
import FilesList from '../files-list';
import KhubForm from '../kh-form';
import { KHubUpload } from '../kh-upload';

// DO NOT CHANGE THE ORDER OF THE TABS. THE FLOW DEPENDS ON IT. ALSO, MAKE SURE TO UPDATE THE FLOW IF YOU CHANGE THE ORDER
export const tabsList = [
  { val: 'upload', comp: <KHubUpload /> },
  {
    val: 'files-list',
    comp: <FilesList />,
  },
  { val: 'form', comp: <KhubForm /> },
  {
    val: 'edit-list',
    comp: <EditList />,
  },
  // { val: 'cloud', comp: <KhCloudUpload /> },
  // { val: 'drive-cxn', comp: <KhDriveCxn /> },
];
