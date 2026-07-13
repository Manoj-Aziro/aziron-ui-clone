import oneDriveIcon from '@/assets/svg/onedrive-icon.svg';
import { Button } from '@/components/ui/button';
import Flex from '@/components/ui/flex';
import { fetchMicrosoftConnections, startMicrosoftConnection } from '@/lib/appConnections';
import { setSelectedConnection, setTabValue, setCloudConnections } from '@/redux/slices/kHubSlice';
import { ChevronRight } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';
import KhFooter from './kh-footer';
import { formatToDDMMYYYY } from './utils';

export default function KhConnectionsList() {
  const dispatch = useDispatch();
  const { cloudConnections } = useSelector((s) => s.kHub);

  const handleSelect = (conn) => {
    dispatch(setSelectedConnection(conn));
    dispatch(setTabValue('cloud-files'));
  };

  const handleAddConnection = async () => {
    try {
      window.location.href = await startMicrosoftConnection();
    } catch {
      toast.error('Failed to start OneDrive connection');
    }
  };

  const handleRefresh = async () => {
    try {
      dispatch(setCloudConnections(await fetchMicrosoftConnections()));
    } catch {
      toast.error('Failed to refresh connections');
    }
  };

  return (
    <Flex className="flex-col gap-3 px-6 py-4">
      <p className="text-sm font-medium text-muted-foreground">
        Select a OneDrive connection to browse files
      </p>

      {cloudConnections.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-10 text-center text-muted-foreground">
          <img src={oneDriveIcon} alt="OneDrive" width={48} height={48} className="opacity-40" />
          <p className="text-sm">No OneDrive connections yet.</p>
          <Button variant="primary" onClick={handleAddConnection}>
            Connect OneDrive
          </Button>
        </div>
      ) : (
        <>
          <Flex className="flex-col gap-2">
            {cloudConnections.map((conn) => (
              <Button
                key={conn.id}
                type="button"
                variant="outline"
                className="flex items-center gap-3 w-full h-fit p-3 text-left justify-start"
                onClick={() => handleSelect(conn)}
              >
                <img
                  src={oneDriveIcon}
                  alt="OneDrive"
                  width={34}
                  height={32}
                  className="shrink-0"
                />
                <Flex className="flex-col items-start flex-1 min-w-0">
                  <span className="font-medium text-sm truncate w-full">
                    {conn.account_email || 'OneDrive'} connection
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Connected {formatToDDMMYYYY(conn.created_at)}
                  </span>
                </Flex>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Button>
            ))}
          </Flex>

          <Flex className="items-center gap-2 mt-1">
            <Button
              type="button"
              variant="az-secondary"
              className="w-fit"
              onClick={handleAddConnection}
            >
              + Add Another Connection
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs text-muted-foreground"
              onClick={handleRefresh}
            >
              Refresh
            </Button>
          </Flex>
        </>
      )}

      <KhFooter hideNext />
    </Flex>
  );
}
