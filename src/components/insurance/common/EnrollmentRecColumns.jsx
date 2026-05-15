import { useMemo } from 'react';
import { Building2, Calendar, Eye, Mail, MoreVertical } from 'lucide-react';
import { createColumnHelper } from '@tanstack/react-table';
import { AVATAR_COLORS } from '@/components/insurance/overview/constants';
import StatusPill from '@/components/insurance/common/StatusPill';

const columnHelper = createColumnHelper();

function initials(name) {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function avatarGrad(id) {
  const [f, t] = AVATAR_COLORS[id % AVATAR_COLORS.length];
  return `linear-gradient(135deg,${f},${t})`;
}

// Global filter function for search (searches name, email, dept)
export function fuzzyGlobalFilter(row, columnId, filterValue) {
  const searchValue = filterValue.toLowerCase();
  const { name, email, dept } = row.original;
  return (
    name.toLowerCase().includes(searchValue) ||
    email.toLowerCase().includes(searchValue) ||
    dept.toLowerCase().includes(searchValue)
  );
}

export function useEnrollmentColumns() {
  const columns = useMemo(
    () => [
      columnHelper.accessor('name', {
        header: 'Employee',
        enableColumnFilter: false,
        cell: ({ row }) => {
          const emp = row.original;
          return (
            <div className="flex items-center gap-2.5">
              <div
                className="size-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
                style={{ background: avatarGrad(emp.id) }}
              >
                {initials(emp.name)}
              </div>

              <div>
                <p className="text-[13px] font-semibold leading-none">{emp.name}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">{emp.email}</p>
              </div>
            </div>
          );
        },
      }),
      columnHelper.accessor('dept', {
        header: 'Department',
        filterFn: (row, id, filterValue) => {
          if (filterValue === 'all') return true;
          return row.getValue(id) === filterValue;
        },
        cell: ({ row }) => (
          <span className="text-xs flex items-center gap-1.5">
            <Building2 size={11} className="text-muted-foreground" />
            {row.original.dept}
          </span>
        ),
      }),
      columnHelper.accessor('plan', {
        header: 'Plan',
        enableColumnFilter: false,
        cell: ({ row }) => <span className="text-xs font-medium">{row.original.plan}</span>,
      }),
      columnHelper.accessor('status', {
        header: 'Status',
        filterFn: (row, id, filterValue) => {
          if (filterValue === 'all') return true;
          return row.getValue(id) === filterValue;
        },
        cell: ({ row }) => <StatusPill status={row.original.status} />,
      }),
      columnHelper.accessor('cycle', {
        header: 'Cycle',
        enableColumnFilter: false,
        cell: ({ row }) => (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sidebar-foreground text-sidebar">
            {row.original.cycle}
          </span>
        ),
      }),
      columnHelper.accessor('cost', {
        header: 'Est. Cost',
        enableColumnFilter: false,
        cell: ({ row }) => (
          <span className="text-xs font-semibold">
            {row.original.cost > 0 ? `$${row.original.cost}` : '—'}
          </span>
        ),
      }),
      columnHelper.accessor('deadline', {
        header: 'Deadline',
        enableColumnFilter: false,
        cell: ({ row }) => (
          <span className="flex items-center gap-1.5 text-xs">
            <Calendar size={11} className="" />
            {new Date(row.original.deadline + 'T12:00:00').toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
            })}
          </span>
        ),
      }),
      columnHelper.display({
        id: 'actions',
        header: 'Actions',
        enableColumnFilter: false,
        cell: () => (
          <div className="flex items-center justify-end gap-1">
            <button className="size-7 flex items-center justify-center rounded-lg hover:text-[#2563eb] hover:bg-blue-50 transition-colors">
              <Eye size={13} />
            </button>

            <button className="size-7 flex items-center justify-center rounded-lg hover:text-[#059669] hover:bg-emerald-50 transition-colors">
              <Mail size={13} />
            </button>

            <button className="size-7 flex items-center justify-center rounded-lg hover:bg-[#f1f5f9] transition-colors">
              <MoreVertical size={13} />
            </button>
          </div>
        ),
      }),
    ],
    []
  );

  return columns;
}
