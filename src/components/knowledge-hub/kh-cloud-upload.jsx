import aziroLogo from '@/assets/svg/azironLogo.svg';
import leftArrow from '@/assets/svg/bold-left-arrow.svg';
import gDriveIcon from '@/assets/svg/google-drive-icon.svg';
import groupIcon from '@/assets/svg/group.svg';
import { Button } from '../ui/button';
import Flex from '../ui/flex';
import Grid from '../ui/grid';
import { Span } from './comp/span';
import KhFooter from './kh-footer';

export default function KhCloudUpload() {
  return (
    <Flex className="flex-col justify-center items-center gap-6">
      <div>
        <img src={groupIcon} alt="Upload icon" width={294} height={180} />
      </div>

      <Flex className="gap-2">
        <img src={aziroLogo} alt="Aziro logo" width={34} height={32} />

        <img src={leftArrow} alt="Arrow Icon" width={34} height={32} />

        <img src={gDriveIcon} alt="G-Drive Icon" width={34} height={32} />
      </Flex>

      <Grid className="gap-2 w-full grid grid-cols-1 lg:grid-cols-2">
        <Button variant="outline" className="flex w-full flex-col gap-1 h-full">
          <Span>OAuth2 (Google Drive)</Span>
          <Span pos="btm">OAUTH</Span>
        </Button>

        <Button variant="outline" className="flex w-full flex-col gap-1 h-full">
          <Span>OAuth2 (Google Drive (Custom Credentials))</Span>
          <Span pos="btm">Provide OAuth Client and Secret</Span>
        </Button>
      </Grid>

      <KhFooter />
    </Flex>
  );
}
