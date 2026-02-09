import { ArrowDownAz, ArrowUpAZ } from 'lucide-react';
import FilesList from '../files-list';
import KhubForm from '../kh-form';
import { KHubUpload } from '../kh-upload';

export const tabsList = [
  { val: 'upload', comp: <KHubUpload /> },
  {
    val: 'files-list',
    comp: <FilesList />,
  },
  { val: 'form', comp: <KhubForm /> },
  // { val: 'cloud', comp: <KhCloudUpload /> },
  // { val: 'drive-cxn', comp: <KhDriveCxn /> },
];

export const sortObj = {
  asc: <ArrowDownAz />,
  desc: <ArrowUpAZ />,
};
