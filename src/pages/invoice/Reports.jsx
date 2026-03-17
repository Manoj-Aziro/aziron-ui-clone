import { useNavigate } from 'react-router-dom';
import {
  Clock,
  DollarSign,
  TrendingUp,
  AlertCircle,
  CreditCard,
  Building2,
  BriefcaseBusiness,
  Users,
} from 'lucide-react';

const REPORTS = [
  {
    id: 'aging',
    title: 'Invoice Aging',
    description: 'Analyze outstanding invoices by age buckets (0-30, 31-60, 61-90, 90+ days)',
    icon: Clock,
    path: '/invoice-reports/aging',
    color: 'text-blue-500',
    bgColor: 'bg-blue-500/10',
  },
  {
    id: 'receivables',
    title: 'Outstanding Receivables',
    description: 'View outstanding amounts grouped by customer with detailed breakdown',
    icon: DollarSign,
    path: '/invoice-reports/receivables',
    color: 'text-green-500',
    bgColor: 'bg-green-500/10',
  },
  {
    id: 'revenue',
    title: 'Revenue Analysis',
    description: 'Analyze revenue by month, division, or team with trend visualizations',
    icon: TrendingUp,
    path: '/invoice-reports/revenue',
    color: 'text-purple-500',
    bgColor: 'bg-purple-500/10',
  },
  {
    id: 'division-revenue',
    title: 'Month on Month Revenue Report',
    description:
      'Review customer revenue totals with project-wise breakdown across a selected month range',
    icon: Building2,
    path: '/invoice-reports/division-revenue',
    color: 'text-cyan-600',
    bgColor: 'bg-cyan-500/10',
  },
  {
    id: 'customer-revenue',
    title: 'Customer Revenue Report',
    description: 'Review customer-wise revenue by billing book across a selected month range',
    icon: Users,
    path: '/invoice-reports/customer-revenue',
    color: 'text-emerald-600',
    bgColor: 'bg-emerald-500/10',
  },
  {
    id: 'project-revenue',
    title: 'Project Revenue Report',
    description:
      'Review project-wise revenue by customer and billing book across a selected month range',
    icon: BriefcaseBusiness,
    path: '/invoice-reports/project-revenue',
    color: 'text-rose-600',
    bgColor: 'bg-rose-500/10',
  },
  {
    id: 'overdue',
    title: 'Overdue Invoices',
    description: 'Track invoices past their due date and identify collection priorities',
    icon: AlertCircle,
    path: '/invoice-reports/overdue',
    color: 'text-orange-500',
    bgColor: 'bg-orange-500/10',
  },
  {
    id: 'payment-trends',
    title: 'Payment Trends',
    description: 'Visualize payment collection trends over time with monthly breakdown',
    icon: CreditCard,
    path: '/invoice-reports/payment-trends',
    color: 'text-indigo-500',
    bgColor: 'bg-indigo-500/10',
  },
];

export default function Reports() {
  const navigate = useNavigate();

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold text-foreground">Reports</h1>
        <p className="text-muted-foreground">
          Financial reports and analytics for invoice management
        </p>
      </header>

      <div className="grid items-stretch gap-6 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
        {REPORTS.map((report) => {
          const Icon = report.icon;
          return (
            <button
              key={report.id}
              onClick={() => navigate(report.path)}
              className="group rounded-lg border bg-card p-6 text-left transition-all hover:border-az-primary hover:shadow-md"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div className={`rounded-lg p-3 ${report.bgColor}`}>
                    <Icon className={`h-6 w-6 ${report.color}`} />
                  </div>
                  <div className="text-xs text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">
                    View Report →
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xl font-semibold group-hover:text-az-primary transition-colors">
                    {report.title}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {report.description}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
