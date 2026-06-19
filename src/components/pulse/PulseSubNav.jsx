import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Radio,
  Play,
  GitFork,
  Filter,
  Network,
  Target,
  Scale,
  BrainCircuit,
  Database,
  History,
  Layers,
  SlidersHorizontal,
  Ticket,
  Workflow,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// Horizontal Pulse sub-nav strip — mirrors the Pulse section of the global
// sidebar so every test-control view is reachable even when the sidebar is
// collapsed. `aliases` cover duplicate routes; `excludes` keep a broader item
// (Runs) from lighting up on a narrower child (Start run).
const ITEMS = [
  { label: 'Overview', to: '/pulse', icon: LayoutDashboard, exact: true },
  { label: 'Runs', to: '/pulse/runs', icon: Radio, excludes: ['/pulse/runs/new'] },
  { label: 'Start run', to: '/pulse/runs/new', icon: Play },
  { label: 'SignalChain', to: '/pulse/signalchain', icon: GitFork, aliases: ['/pulse/flow'] },
  { label: 'Selection', to: '/pulse/selection', icon: Filter },
  { label: 'Change graph', to: '/pulse/change-graph', icon: Network },
  { label: 'Coverage', to: '/pulse/coverage', icon: Target },
  { label: 'Flake docket', to: '/pulse/flake', icon: Scale },
  { label: 'Risk model', to: '/pulse/risk-model', icon: BrainCircuit },
  {
    label: 'Code intelligence',
    to: '/pulse/code-intelligence',
    icon: Database,
    aliases: ['/pulse/code-intel'],
  },
  { label: 'Shadow replay', to: '/pulse/shadow-replay', icon: History },
  { label: 'Fleet', to: '/pulse/fleet', icon: Layers },
  { label: 'Settings', to: '/pulse/settings', icon: SlidersHorizontal },
  { label: 'Tickets', to: '/pulse/tickets', icon: Ticket },
  { label: 'Flows', to: '/pulse/flows', icon: Workflow },
];

const matches = (pathname, base) => pathname === base || pathname.startsWith(`${base}/`);

function isActive(item, pathname) {
  if (item.excludes?.some((ex) => matches(pathname, ex))) return false;
  if (item.exact) return pathname === item.to;
  return [item.to, ...(item.aliases || [])].some((base) => matches(pathname, base));
}

export default function PulseSubNav() {
  const { pathname } = useLocation();
  const current = pathname.replace(/\/$/, '') || '/pulse';

  return (
    <nav
      aria-label="Pulse"
      className="sticky top-0 z-20 flex items-center gap-1 overflow-x-auto border-b bg-background/85 px-4 py-2 backdrop-blur [scrollbar-width:thin]"
    >
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isActive(item, current);
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
              active
                ? 'bg-primary/10 text-primary'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="whitespace-nowrap">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
