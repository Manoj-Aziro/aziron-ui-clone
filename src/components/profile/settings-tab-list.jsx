import { TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function SettingsTabList({ tabs }) {
  return (
    <TabsList className="flex flex-col h-fit w-64 gap-1 bg-transparent p-0">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className="w-full justify-start gap-3 rounded-md px-4 py-3 text-sm font-normal hover:bg-tab-hover hover:text-accent-foreground data-[state=active]:bg-tab-hover data-[state=active]:text-foreground data-[state=active]:font-medium transition-colors"
          >
            <Icon className="h-4 w-4" />
            {tab.label}
          </TabsTrigger>
        );
      })}
    </TabsList>
  );
}
