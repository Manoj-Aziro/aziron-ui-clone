import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { NOTIFICATION_TABS } from '@/components/notification/constants';
import { selectActiveTab, setActiveTab } from '@/redux/slices/notificationSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';

export function NotificationTabs() {
  const dispatch = useAppDispatch();
  const activeTab = useAppSelector(selectActiveTab);

  return (
    <div className="px-4 pb-4">
      <Tabs value={activeTab} onValueChange={(tab) => dispatch(setActiveTab(tab))}>
        <TabsList className="w-full h-auto rounded-md bg-secondary p-1 justify-start gap-0.5">
          {NOTIFICATION_TABS.map((tab) => (
            <TabsTrigger
              key={tab.id}
              value={tab.id}
              className="min-w-14 rounded px-2 py-1 text-sm font-medium leading-5 text-foreground transition-colors shadow-none data-[state=active]:bg-background data-[state=active]:shadow-[0px_1px_2px_-3px_rgba(0,0,0,0.10),0px_5px_10px_-2px_rgba(0,0,0,0.10)] data-[state=inactive]:hover:bg-background/60"
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
}
