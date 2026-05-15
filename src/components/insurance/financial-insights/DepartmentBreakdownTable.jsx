import { Building2, TrendingUp, TrendingDown } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { fmtCurrency, calculateUtilization, calculatePercentageChange } from './utils';

const TABLE_HEADERS = [
  'Department',
  'Total Employees',
  'Enrolled',
  'Utilization',
  'Est. Cost (Current)',
  'vs Previous',
  'Avg/Employee',
];

/**
 * Department breakdown table showing cost analysis per department
 * @param {Object} props - Component props
 * @param {Array} props.data - Array of department data objects
 */
export function DepartmentBreakdownTable({ data = [] }) {
  return (
    <Card hoverable={false} className="rounded-2xl overflow-hidden">
      <CardHeader className="border-b border-border">
        <CardTitle className="text-sm font-semibold text-foreground">
          Department Cost Breakdown
        </CardTitle>
        <CardDescription className="text-xs mt-0.5">
          Employee count vs insurance cost per department
        </CardDescription>
      </CardHeader>

      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-border hover:bg-transparent">
              {TABLE_HEADERS.map((header) => (
                <TableHead
                  key={header}
                  className="px-5 py-3 text-left text-xs font-semibold whitespace-nowrap"
                >
                  {header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody className="[&_tr:hover]:bg-transparent">
            {data.map((dept) => {
              const delta = dept.cost - dept.prev;
              const deltaPct = calculatePercentageChange(dept.cost, dept.prev);
              const utilization = calculateUtilization(dept.enrolled, dept.employees);

              return (
                <TableRow key={dept.dept} className="border-b border-border/50">
                  <TableCell className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <Building2 size={13} className="text-muted-foreground" />
                      <span className="text-[13px] font-semibold text-foreground">{dept.dept}</span>
                    </div>
                  </TableCell>
                  <TableCell className="px-5 py-3">
                    <span className="text-xs text-muted-foreground">{dept.employees}</span>
                  </TableCell>
                  <TableCell className="px-5 py-3">
                    <span className="text-xs text-muted-foreground">{dept.enrolled}</span>
                  </TableCell>
                  <TableCell className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 rounded-full bg-border">
                        <div
                          className="h-1.5 rounded-full bg-primary"
                          style={{ width: `${utilization}%` }}
                        />
                      </div>
                      <span className="text-xs text-muted-foreground">{utilization}%</span>
                    </div>
                  </TableCell>
                  <TableCell className="px-5 py-3">
                    <span className="text-xs font-semibold text-foreground">
                      {fmtCurrency(dept.cost)}
                    </span>
                  </TableCell>
                  <TableCell className="px-5 py-3">
                    <span
                      className={`inline-flex items-center gap-0.5 text-xs font-semibold ${delta >= 0 ? 'text-success' : 'text-destructive'
                        }`}
                    >
                      {delta >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                      {delta >= 0 ? '+' : ''}
                      {deltaPct}%
                    </span>
                  </TableCell>
                  <TableCell className="px-5 py-3">
                    <span className="text-xs text-muted-foreground">
                      {fmtCurrency(Math.round(dept.cost / dept.enrolled))}
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
