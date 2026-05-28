import { Settings } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function ProfileTabsBar({
  isInsurance,
  t,
  onSettingsClick,
  showInsuranceTab = true,
}) {
  return (
    <div className="relative z-10 flex w-full items-center justify-between border-b border-border bg-card">
      <div
        className={
          isInsurance
            ? 'flex w-full items-center justify-between px-4 sm:px-6 lg:px-8'
            : 'flex w-full items-center justify-between pl-28 pr-6 sm:pl-32 sm:pr-8 lg:pr-10'
        }
      >
        <TabsList className="h-auto gap-0 overflow-x-auto rounded-none border-0 bg-transparent p-0">
          <TabsTrigger
            value="overview"
            className="relative rounded-none border-b-2 border-transparent px-5 py-3.5 text-sm font-medium text-muted-foreground data-[state=active]:border-primary data-[state=active]:text-primary"
          >
            {t('profile:tabs.overview', 'Overview')}
          </TabsTrigger>
          {showInsuranceTab ? (
            <TabsTrigger
              value="insurance"
              className="relative rounded-none border-b-2 border-transparent px-5 py-3.5 text-sm font-medium text-muted-foreground data-[state=active]:border-primary data-[state=active]:text-primary"
            >
              {t('profile:tabs.insurance', 'Insurance')}
            </TabsTrigger>
          ) : null}
        </TabsList>

        <Button
          onClick={onSettingsClick}
          aria-label={t('profile:actions.settings', 'Settings')}
          size="sm"
          className="h-8 gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
        >
          <Settings className="size-3.5" />
          {t('profile:actions.settings', 'Settings')}
        </Button>
      </div>
    </div>
  );
}
