import { DEMO_DEPENDENTS, DEMO_EMPLOYEES } from './demoData';

export function EmployeeDependentsData() {
  const entries = Object.entries(DEMO_DEPENDENTS);

  // Get employee name by ID
  const getEmployeeName = (id) => {
    const emp = DEMO_EMPLOYEES.find((e) => e.id === parseInt(id));
    return emp ? emp.name.split(' ')[0] : `Emp ${id}`;
  };

  // Calculate statistics
  const stats = entries.reduce(
    (acc, [, deps]) => {
      acc.spouse += deps.spouse;
      acc.father += deps.father;
      acc.mother += deps.mother;
      acc.children += deps.children;
      return acc;
    },
    { spouse: 0, father: 0, mother: 0, children: 0 }
  );

  return (
    <div className="mt-6 p-4 bg-muted/30 rounded-lg border border-border">
      <div className="flex items-center justify-between mb-4">
        <h4 className="text-xs font-semibold text-muted-foreground">
          Employee Dependents Data Preview
        </h4>
        <span className="text-[10px] text-muted-foreground">
          {entries.length} total employees
        </span>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-4 gap-2 mb-4">
        <div className="bg-background rounded px-3 py-2 text-center">
          <p className="text-[10px] text-muted-foreground">Spouses</p>
          <p className="text-sm font-semibold text-primary">{stats.spouse}</p>
        </div>
        <div className="bg-background rounded px-3 py-2 text-center">
          <p className="text-[10px] text-muted-foreground">Fathers</p>
          <p className="text-sm font-semibold text-warning">{stats.father}</p>
        </div>
        <div className="bg-background rounded px-3 py-2 text-center">
          <p className="text-[10px] text-muted-foreground">Mothers</p>
          <p className="text-sm font-semibold text-chart-4">{stats.mother}</p>
        </div>
        <div className="bg-background rounded px-3 py-2 text-center">
          <p className="text-[10px] text-muted-foreground">Children</p>
          <p className="text-sm font-semibold text-success">{stats.children}</p>
        </div>
      </div>

      {/* Sample Data Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-[11px]">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="text-left py-2 px-2 font-medium">Employee</th>
              <th className="text-center py-2 px-2 font-medium">Spouse</th>
              <th className="text-center py-2 px-2 font-medium">Father</th>
              <th className="text-center py-2 px-2 font-medium">Mother</th>
              <th className="text-center py-2 px-2 font-medium">Children</th>
              <th className="text-center py-2 px-2 font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {entries.slice(0, 6).map(([id, deps]) => {
              const total = deps.spouse + deps.father + deps.mother + deps.children;
              return (
                <tr key={id} className="border-b border-border/50 hover:bg-muted/20">
                  <td className="py-1.5 px-2">
                    <span className="font-medium">{getEmployeeName(id)}</span>
                    <span className="text-muted-foreground ml-1">(#{id})</span>
                  </td>
                  <td className="text-center py-1.5 px-2">
                    {deps.spouse > 0 ? (
                      <span className="text-primary font-medium">{deps.spouse}</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="text-center py-1.5 px-2">
                    {deps.father > 0 ? (
                      <span className="text-warning font-medium">{deps.father}</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="text-center py-1.5 px-2">
                    {deps.mother > 0 ? (
                      <span className="text-chart-4 font-medium">{deps.mother}</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="text-center py-1.5 px-2">
                    {deps.children > 0 ? (
                      <span className="text-success font-medium">{deps.children}</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="text-center py-1.5 px-2">
                    <span className="font-semibold">{total}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {entries.length > 6 && (
          <p className="text-[10px] text-muted-foreground mt-2 text-center">
            ... and {entries.length - 6} more employees
          </p>
        )}
      </div>
    </div>
  );
}
