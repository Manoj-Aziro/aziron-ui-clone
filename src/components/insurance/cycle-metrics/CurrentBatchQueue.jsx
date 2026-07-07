import PropTypes from 'prop-types';

const STATUS_STYLES = {
  'Under Clarification': 'border border-[#f5b83d] bg-[#fffbf0] text-[#b45309]',
  Submitted: 'border border-[#93c5fd] bg-[#eff6ff] text-[#1d4ed8]',
};

const STATUS_DOT = {
  'Under Clarification': 'bg-[#f5b83d]',
  Submitted: 'bg-[#3b82f6]',
};

function Avatar({ name, color }) {
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .join('');
  return (
    <div
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${color}`}
    >
      {initials}
    </div>
  );
}

const AVATAR_COLORS = [
  'bg-[#f97316]',
  'bg-[#14b8a6]',
  'bg-[#6366f1]',
  'bg-[#10b981]',
  'bg-[#f43f5e]',
];

const employeePropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  name: PropTypes.string.isRequired,
  department: PropTypes.string,
  plan: PropTypes.string,
  submitted: PropTypes.string,
  status: PropTypes.oneOf(Object.keys(STATUS_STYLES)),
  estCost: PropTypes.string,
});

export default function CurrentBatchQueue({ employees, processingDate }) {
  return (
    <div className="rounded-2xl bg-card shadow-sm ring-1 ring-border">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-semibold text-foreground">Current Batch Queue</h3>
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
            {employees.length} pending processing
          </span>
        </div>
        <p className="text-xs text-muted-foreground">Processing on {processingDate}</p>
      </div>

      {/* Table */}
      <table className="w-full text-sm">
        <thead>
          <tr className="border-t border-border">
            {['Employee', 'Department', 'Plan', 'Submitted', 'Status', 'Est. Cost'].map((col) => (
              <th
                key={col}
                className="px-5 py-2.5 text-left text-xs font-medium text-muted-foreground"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {employees.map((emp, i) => (
            <tr key={emp.id} className="border-t border-border hover:bg-muted/50">
              <td className="px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <Avatar name={emp.name} color={AVATAR_COLORS[i % AVATAR_COLORS.length]} />
                  <span className="font-medium text-foreground">{emp.name}</span>
                </div>
              </td>
              <td className="px-5 py-3.5 text-muted-foreground">{emp.department}</td>
              <td className="px-5 py-3.5 text-foreground">{emp.plan}</td>
              <td className="px-5 py-3.5 text-muted-foreground">{emp.submitted}</td>
              <td className="px-5 py-3.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[emp.status]}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[emp.status]}`} />
                  {emp.status}
                </span>
              </td>
              <td className="px-5 py-3.5 font-medium text-foreground">{emp.estCost}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

Avatar.propTypes = {
  name: PropTypes.string.isRequired,
  color: PropTypes.string.isRequired,
};

CurrentBatchQueue.propTypes = {
  employees: PropTypes.arrayOf(employeePropType).isRequired,
  processingDate: PropTypes.string,
};
