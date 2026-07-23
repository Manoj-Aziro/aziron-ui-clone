import { useCallback, useEffect, useState } from 'react';
import { FlaskConical } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import FilterRow from '@/components/pulse/dashboard/FilterRow';
import { readFilterFromUrl, writeFilterToUrl } from '@/components/pulse/dashboard/filterRowUtils';

import { TABS, TAB_IDS } from './overviewDraftData';
import OverviewTab from './overview/OverviewTab';
import ReviewPerformanceTab from './ReviewPerformanceTab';
import FixesTab from './FixesTab';
import TestHealthTab from './TestHealthTab';
import CostTab from './CostTab';
import GovernanceTab from './GovernanceTab';
import RepositoriesTab from './RepositoriesTab';
import OperationsTab from './OperationsTab';
import MetricCatalogTab from './MetricCatalogTab';

/**
 * Pulse Overview [draft] — the draft-first consolidated Pulse dashboard
 * (implementation-plan.md · Phase 3). All 9 tabs are hash-routed on one page so
 * each is deep-linkable (#<tab>) and independently E2E-verifiable. Panels are fed
 * by REAL tenant-scoped pulse endpoints; the dashboard does no client-side metric
 * math. Metrics whose telemetry isn't emitted yet return null and render a
 * "pending" state — never a fabricated number. Every metric carries a
 * data-metric="<key>" hook matching e2e/metrics.registry.js.
 *
 * Each tab owns its own data fetching (see OverviewTab.jsx etc.) — shadcn's
 * TabsContent unmounts inactive panes by default, so only the active tab's
 * endpoints are ever in flight; switching tabs mounts/fetches on demand.
 */

export default function PulseOverviewDraft() {
  const [tab, setTab] = useState('overview-draft');
  const [filter, setFilter] = useState(readFilterFromUrl);

  useEffect(() => {
    const read = () => {
      const h = window.location.hash.replace('#', '').split('?')[0];
      setTab(TAB_IDS.has(h) ? h : 'overview-draft');
      const next = readFilterFromUrl();
      setFilter((current) =>
        current.range === next.range && current.repo === next.repo ? current : next
      );
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const applyFilter = useCallback((next) => {
    setFilter(next);
    writeFilterToUrl(next);
  }, []);

  const changeTab = useCallback(
    (id) => {
      writeFilterToUrl({ range: filter.range, repo: filter.repo, tab: id });
      setTab(id);
    },
    [filter.range, filter.repo]
  );

  return (
    <div data-page="pulse-overview-draft" className="pulse-root flex flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Pulse Overview</h1>
        <Badge
          variant="outline"
          className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
        >
          <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
          WIP
        </Badge>
      </div>

      <Tabs value={tab} onValueChange={changeTab}>
        <TabsList
          aria-label="Pulse dashboard tabs"
          variant="line"
          className="overflow-x-auto rounded-lg border border-input bg-background p-1 shadow-sm [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-5 mb-4"
        >
          <div className="flex min-w-max items-center gap-1">
            {TABS.map((t) => (
              <TabsTrigger
                key={t.id}
                value={t.id}
                data-tab={t.id}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:shadow-none hover:bg-accent/70 hover:text-accent-foreground"
              >
                <t.icon className="h-3.5 w-3.5" aria-hidden="true" />
                {t.label}
              </TabsTrigger>
            ))}
          </div>
        </TabsList>

        {!['test-health', 'cost', 'repositories', 'metric-catalog'].includes(tab) && (
          <FilterRow filter={filter} onChange={applyFilter} />
        )}

        <TabsContent value="overview-draft" className="flex flex-col gap-4">
          <OverviewTab filter={filter} />
        </TabsContent>
        <TabsContent value="review-performance">
          <ReviewPerformanceTab filter={filter} />
        </TabsContent>
        <TabsContent value="fixes">
          <FixesTab filter={filter} />
        </TabsContent>
        <TabsContent className="-mt-2" value="test-health">
          <TestHealthTab />
        </TabsContent>
        <TabsContent className="-mt-2" value="cost">
          <CostTab />
        </TabsContent>
        <TabsContent value="governance">
          <GovernanceTab filter={filter} />
        </TabsContent>
        <TabsContent className="-mt-2" value="repositories">
          <RepositoriesTab />
        </TabsContent>
        <TabsContent value="operations">
          <OperationsTab filter={filter} />
        </TabsContent>
        <TabsContent value="metric-catalog">
          <MetricCatalogTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
