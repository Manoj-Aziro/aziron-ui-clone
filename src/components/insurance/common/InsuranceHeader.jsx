import { Title } from '@/components/ui/title';
import { ClipboardList, RefreshCw, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { NavLink, useLocation } from 'react-router-dom';

export default function InsuranceHeader() {
  return (
    <div className="flex flex-col gap-4">
      <InsuranceTitle />
      <InsuranceNav />
    </div>
  );
}

function InsuranceTitle() {
  return (
    <div className="flex flex-col justify-center gap-2 md:flex-row w-full">
      <div className="flex gap-2 col-span-2 md:col-start-2 md:col-span-9 md:row-start-1 w-full">
        <div className="rounded-2xl md:flex items-center justify-center bg-primary-foreground border border-ring p-2 hidden size-10 self-center">
          <ClipboardList size={20} className="text-primary" />
        </div>

        <div>
          <div className="flex items-center gap-2">
            <Title slot="h1" className="text-muted-foreground">
              Insurance Management
            </Title>

            <span className="rounded-full text-[clamp(0.7rem,1vw,0.75rem)] font-bold bg-primary-foreground text-primary border border-ring text-center flex items-center justify-center px-2 self-start mt-0.5 md:mt-1">
              Cycle 1 · May 1–15
            </span>
          </div>

          <p className="text-sm text-muted-foreground col-span-2 md:col-start-2 md:row-start-2 md:col-span-9">
            Open Enrollment 2026 · Benefits enrollment oversight · Super Admin
          </p>
        </div>
      </div>

      <div className="flex gap-2">
        <Button variant="outline" className="rounded-xl">
          <RefreshCw size={13} /> Sync
        </Button>

        <Button className="rounded-xl">
          <Send size={13} /> Send Reminders
        </Button>
      </div>
    </div>
  );
}

const INSURANCE_PAGES = [
  { id: 'overview', label: 'Overview', to: '/insurance/overview' },
  { id: 'cycle', label: 'Cycle Processing', to: '/insurance/cycle' },
  { id: 'financial', label: 'Financial Insights', to: '/insurance/financial-insights' },
  { id: 'reports', label: 'Reports & Export', to: '/insurance/reports-and-exports' },
];

function InsuranceNav({ className, ...props }) {
  const location = useLocation();

  return (
    <nav
      className={cn('flex flex-wrap gap-0.5 bg-muted rounded-2xl w-fit p-1', className)}
      {...props}
    >
      {INSURANCE_PAGES.map((tab) => {
        const isActive = location.pathname === tab.to;
        return (
          <NavLink
            key={tab.id}
            to={tab.to}
            className={cn(
              'h-8 px-4 rounded-xl text-sm font-medium transition-all whitespace-nowrap flex items-center',
              isActive
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {tab.label}
          </NavLink>
        );
      })}
    </nav>
  );
}
