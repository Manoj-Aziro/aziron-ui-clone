import gDriveIcon from '@/assets/svg/google-drive-icon.svg';
import { Button } from '../ui/button';
import Flex from '../ui/flex';
import Text from '../ui/text';
import { Span } from './comp/span';
import KhFooter from './kh-footer';

export default function KhDriveCxn() {
  return (
    <Flex className="flex-col gap-2">
      <Flex className="flex-col justify-center items-center gap-2 w-full h-64 lg:h-96 max-w-[498px] mx-auto">
        <Button variant="outline" className="grid grid-cols-[auto,1fr] grid-rows-2 w-full h-fit">
          <span className="row-span-full">
            <img src={gDriveIcon} alt="G-Drive Icon" width={34} height={32} />
          </span>

          {/* //todo : names and other fields should be dynamic */}
          <Span className="text-start">Elsa&apos;s Google Drive connection</Span>

          <Span pos="btm" className="text-start">
            Connected by Elsa&apos;s, 18 Nov 2025 12:00
          </Span>
        </Button>

        <Button variant="az-secondary" className="w-fit">
          <Text>+</Text>

          <Text>Add Another Connection</Text>
        </Button>
      </Flex>
      {/* //todo : khfooter has to have a prop value */}
      <KhFooter />
    </Flex>
  );
}
