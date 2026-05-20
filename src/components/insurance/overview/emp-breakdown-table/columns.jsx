import { EmployeeAvatar } from './EmployeeAvatar';
import { StatusPill } from './StatusPill';
import { cn } from '@/lib/utils';
import { DEP_COLORS } from '../../common/data';
import { isEnrollmentClosed } from '../../common/utils';
import { DEMO_DEPENDENTS } from './demoData';

function fmtCurrencyFull(n) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(n);
}

function getDependents(empId) {
  return DEMO_DEPENDENTS[empId] ?? { spouse: 0, father: 0, mother: 0, children: 0 };
}

function DependentCell({ count, color }) {
  return count ? (
    <span className="text-xs font-semibold" style={{ color }}>
      {count}
    </span>
  ) : (
    <span className="text-xs text-muted-foreground">—</span>
  );
}

export function createColumns(filterMode, batchEnrollmentClosed) {
  return [
    {
      accessorKey: 'name',
      header: 'Employee',
      cell: ({ row }) => {
        const emp = row.original;
        return (
          <div className="flex items-center gap-2.5">
            <EmployeeAvatar id={emp.id} name={emp.name} />
            <div>
              <p className="text-xs font-semibold text-foreground leading-none">{emp.name}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{emp.dept}</p>
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const emp = row.original;
        const enrollmentClosed =
          filterMode === 'batch' ? batchEnrollmentClosed : isEnrollmentClosed(emp, null);
        return <StatusPill status={emp.status} enrollmentClosed={enrollmentClosed} />;
      },
    },
    {
      id: 'spouse',
      header: 'Spouse',
      cell: ({ row }) => {
        const d = getDependents(row.original.id);
        return <DependentCell count={d.spouse} color={DEP_COLORS.spouse} />;
      },
    },
    {
      id: 'father',
      header: 'Father',
      cell: ({ row }) => {
        const d = getDependents(row.original.id);
        return <DependentCell count={d.father} color={DEP_COLORS.father} />;
      },
    },
    {
      id: 'mother',
      header: 'Mother',
      cell: ({ row }) => {
        const d = getDependents(row.original.id);
        return <DependentCell count={d.mother} color={DEP_COLORS.mother} />;
      },
    },
    {
      id: 'children',
      header: 'Children',
      cell: ({ row }) => {
        const d = getDependents(row.original.id);
        return <DependentCell count={d.children} color={DEP_COLORS.children} />;
      },
    },
    {
      id: 'totalDependents',
      header: 'Total dependents',
      cell: ({ row }) => {
        const d = getDependents(row.original.id);
        const tot = d.spouse + d.father + d.mother + d.children;
        return (
          <span
            className={cn('text-sm font-bold', tot > 0 ? 'text-primary' : 'text-muted-foreground')}
          >
            {tot}
          </span>
        );
      },
    },
    {
      accessorKey: 'cost',
      header: 'Premium',
      cell: ({ row }) => {
        const emp = row.original;
        return emp.cost > 0 ? (
          <span className="text-xs font-semibold text-foreground tabular-nums">
            {fmtCurrencyFull(emp.cost)}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        );
      },
    },
  ];
}
