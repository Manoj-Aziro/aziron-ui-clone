import { TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../ui/button';
import { useNavigate } from 'react-router-dom';

export default function SettingsTabList({ tabs }) {
  const navigate = useNavigate();

  return (
    <TabsList className="flex flex-col h-fit w-60 gap-1 bg-transparent p-0">
      <div className="flex items-center justify-start w-[100%] gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="w-8">
          <ArrowLeft size={24} />
        </Button>

        <div className="flex flex-col">
          <h1 className="text-[22px] font-semibold text-foreground">Settings</h1>
          <p className="text-muted-foreground text-sm">Manage your preferences</p>
        </div>
      </div>
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className="w-full justify-start gap-3 rounded-md px-4 py-3 text-sm font-normal text:bg-primary hover:bg-secondary hover:text-foreground data-[state=active]:bg-secondary data-[state=active]:font-medium transition-colors"
          >
            <Icon className="h-4 w-4" />
            {tab.label}
          </TabsTrigger>
        );
      })}
    </TabsList>
  );
}
