import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from 'react-i18next';

export default function SettingsTabList({ tabs }) {
  const { t } = useTranslation('settings');

  return (
    <TabsList className="flex flex-col h-fit w-60 gap-1 bg-transparent p-0">
      <div className="flex items-center justify-start w-[100%] gap-4">
        <div className="flex flex-col">
          <h1 className="text-[22px] font-semibold text-foreground" data-testid="settings-heading">
            {t('title', 'Settings')}
          </h1>
          <p className="text-muted-foreground text-sm">
            {t('description', 'Manage your preferences')}
          </p>
        </div>
      </div>
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className="w-full justify-start gap-3 rounded-md px-4 py-3 text-sm font-normal hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[state=active]:bg-sidebar-accent data-[state=active]:text-sidebar-accent-foreground transition-colors text-sidebar-foreground"
          >
            <Icon className="h-4 w-4" />
            {tab.label}
          </TabsTrigger>
        );
      })}
    </TabsList>
  );
}
