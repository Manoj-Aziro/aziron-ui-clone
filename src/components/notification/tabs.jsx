import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { NOTIFICATION_TABS } from '@/components/notification/constants';
import { selectActiveTab, setActiveTab } from '@/redux/slices/notificationSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useRedux';

export function NotificationTabs() {
  const dispatch = useAppDispatch();
  const activeTab = useAppSelector(selectActiveTab);

  return (
    <div className="border-b px-4 py-3">
      <Tabs value={activeTab} onValueChange={(tab) => dispatch(setActiveTab(tab))}>
        <TabsList className="w-full justify-start gap-1 bg-transparent p-0 h-auto">
          {NOTIFICATION_TABS.map((tab) => (
            <TabsTrigger
              key={tab.id}
              value={tab.id}
              className="px-3 py-1.5 text-xs font-medium rounded-md data-[state=active]:bg-muted data-[state=active]:text-foreground data-[state=inactive]:text-muted-foreground data-[state=inactive]:hover:text-foreground transition-colors shadow-none"
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  );
}
