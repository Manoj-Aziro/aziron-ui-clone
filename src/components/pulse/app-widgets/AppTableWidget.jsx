/**
 * AppTableWidget — renders tabular live data from a node's data source.
 * `liveData` shape: { columns: string[], rows: any[][] }
 */
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const AppTableWidget = ({ node, liveData }) => {
  const props = node?.props ?? {};
  const title = props.title ?? node?.label ?? '';

  // columns may come from liveData (string[]) or props.columns (object[] with {field,header,...})
  const rawCols = liveData?.columns ?? props.columns ?? [];
  const columns = rawCols.map((c) =>
    typeof c === 'string' ? { field: c, header: c } : { field: c.field ?? c.key ?? '', header: c.header ?? c.label ?? c.field ?? '' }
  );

  const rows = liveData?.rows ?? [];

  return (
    <Card className={`h-full flex flex-col ${node?.tailwind_css ?? ''}`}>
      {title && (
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        </CardHeader>
      )}
      <CardContent className="flex-1 overflow-auto pt-0 pb-2">
        {columns.length === 0 ? (
          <p className="text-xs text-muted-foreground">No data</p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border">
                {columns.map((col) => (
                  <th key={col.field} className="py-1.5 pr-3 text-left font-medium text-muted-foreground">
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                  {columns.map((col, ci) => (
                    <td key={col.field} className="py-1.5 pr-3 text-foreground">
                      {String((Array.isArray(row) ? row[ci] : row[col.field]) ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
};

export default AppTableWidget;
