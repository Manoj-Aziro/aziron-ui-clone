import { useRef, useMemo } from 'react';
import PropTypes from 'prop-types';
import { Search, ArrowUpDown } from 'lucide-react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Input } from '@/components/ui/input';

export function ActivityLogsTab({
  activityLogs,
  activitySearch,
  setActivitySearch,
  activitySortConfig,
  handleActivitySort,
  formatDateTime,
  apiKeyName,
}) {
  const activityTableRef = useRef(null);

  // Filter and sort activity logs
  const filteredActivityLogs = useMemo(
    () =>
      activityLogs.filter((log) =>
        log.performedBy.toLowerCase().includes(activitySearch.toLowerCase())
      ),
    [activityLogs, activitySearch]
  );

  const sortedActivityLogs = useMemo(
    () =>
      [...filteredActivityLogs].sort((a, b) => {
        const aValue = a[activitySortConfig.key];
        const bValue = b[activitySortConfig.key];
        const direction = activitySortConfig.direction === 'asc' ? 1 : -1;

        if (activitySortConfig.key === 'dateTime') {
          return (new Date(aValue) - new Date(bValue)) * direction;
        }

        return aValue.localeCompare(bValue) * direction;
      }),
    [filteredActivityLogs, activitySortConfig]
  );

  // Virtual scrolling
  const activityVirtualizer = useVirtualizer({
    count: sortedActivityLogs.length,
    getScrollElement: () => activityTableRef.current,
    estimateSize: () => 53,
    overscan: 5,
  });

  const handleExportCSV = () => {
    const headers = ['Date & Time', 'Action', 'Performed By'];
    const rows = sortedActivityLogs.map((log) => [
      formatDateTime(log.dateTime),
      log.action,
      log.performedBy,
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(',')),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `activity-logs-${apiKeyName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col">
      {/* Search and Export */}
      <div className="flex items-center justify-between gap-4 mb-4 px-1 shrink-0">
        <div className="relative w-[300px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none z-10" />
          <Input
            placeholder="Search by user..."
            value={activitySearch}
            onChange={(e) => setActivitySearch(e.target.value)}
            className="pl-9 focus-visible:ring-offset-0"
          />
        </div>
        {/* <Button variant="outline" onClick={handleExportCSV} className="gap-2">
          <Download className="h-4 w-4" />
          Export
        </Button> */}
      </div>

      {/* Activity Logs Table */}
      <div className="flex-1 rounded-xl border border-az-table-border bg-transparent flex flex-col min-h-0">
        <div
          ref={activityTableRef}
          className="flex-1 overflow-y-auto"
          style={{
            scrollbarWidth: 'thin',
            scrollbarColor: '#334155 transparent',
          maxHeight: 'calc(100vh - 400px)',
          position: 'relative',
          overflowY: 'auto',
          overflowX: 'auto',
        }}
        >
          <style>{`
            .activity-table-scroll::-webkit-scrollbar {
              width: 8px;
            }
            .activity-table-scroll::-webkit-scrollbar-track {
              background: transparent;
            }
            .activity-table-scroll::-webkit-scrollbar-thumb {
              background: #334155;
              border-radius: 4px;
            }
            .activity-table-scroll::-webkit-scrollbar-thumb:hover {
              background: #475569;
            }
          `}</style>
          <table
            className="w-full activity-table-scroll"
            style={{ display: 'grid', minWidth: '100%' }}
          >
            <thead
              className="border-b border-az-table-border"
              style={{
                display: 'grid',
                position: 'sticky',
                top: 0,
                zIndex: 10,
                backgroundColor: 'hsl(var(--background))',
                boxShadow: '0 2px 4px 0 rgba(0, 0, 0, 0.1)',
              }}
            >
              <tr className="bg-az-dialog" style={{ display: 'flex', width: '100%' }}>
                <th
                  className="px-4 py-3 text-left text-sm font-medium"
                  style={{ display: 'flex', flex: '1.5 1 0', alignItems: 'center' }}
                >
                  <button
                    onClick={() => handleActivitySort('dateTime')}
                    className="flex items-center gap-1 hover:text-foreground"
                  >
                    Date & Time
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th
                  className="px-4 py-3 text-left text-sm font-medium"
                  style={{ display: 'flex', flex: '2 1 0', alignItems: 'center' }}
                >
                  Action
                </th>
                <th
                  className="px-4 py-3 text-left text-sm font-medium"
                  style={{ display: 'flex', flex: '1.5 1 0', alignItems: 'center' }}
                >
                  {' '}
                  <button
                    onClick={() => handleActivitySort('action')}
                    className="flex items-center gap-1 hover:text-foreground"
                  >
                    Performed By <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody
              style={{
                display: 'block',
                height: `${activityVirtualizer.getTotalSize()}px`,
                position: 'relative',
                width: '100%',
              }}
            >
              {sortedActivityLogs.length === 0 ? (
                <tr style={{ display: 'flex', width: '100%' }}>
                  <td
                    colSpan={3}
                    className="px-4 py-12 text-center text-muted-foreground"
                    style={{ display: 'flex', flex: '1 1 0', justifyContent: 'center' }}
                  >
                    No activity logs found
                  </td>
                </tr>
              ) : (
                activityVirtualizer.getVirtualItems().map((virtualRow) => {
                  const log = sortedActivityLogs[virtualRow.index];
                  return (
                    <tr
                      key={log.id}
                      data-index={virtualRow.index}
                      className="border-b border-az-table-border hover:bg-az-table-header"
                      style={{
                        display: 'flex',
                        position: 'absolute',
                        transform: `translateY(${virtualRow.start}px)`,
                        width: '100%',
                        height: '53px', // fixed row height
                        overflow: 'hidden',
                        zIndex: 1,
                      }}
                    >
                      <td
                        className="px-4 py-3 text-sm"
                        style={{
                          display: 'flex',
                          flex: '1.5 1 0',
                          alignItems: 'center',
                          height: '100%',
                        }}
                      >
                        {formatDateTime(log.dateTime)}
                      </td>
                      <td
                        className="px-4 py-3 text-sm"
                        style={{
                          display: 'flex',
                          flex: '2 1 0',
                          alignItems: 'center',
                          height: '100%',
                        }}
                      >
                        {log.action}
                      </td>
                      <td
                        className="px-4 py-3 text-sm"
                        style={{
                          display: 'flex',
                          flex: '1.5 1 0',
                          alignItems: 'center',
                          height: '100%',
                        }}
                      >
                        {log.performedBy}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

ActivityLogsTab.propTypes = {
  activityLogs: PropTypes.array.isRequired,
  activitySearch: PropTypes.string.isRequired,
  setActivitySearch: PropTypes.func.isRequired,
  activitySortConfig: PropTypes.object.isRequired,
  handleActivitySort: PropTypes.func.isRequired,
  formatDateTime: PropTypes.func.isRequired,
  apiKeyName: PropTypes.string.isRequired,
};
