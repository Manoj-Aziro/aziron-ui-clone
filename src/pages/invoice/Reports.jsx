import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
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

const getReports = (t) => [
  {
    id: 'aging',
    title: t('reports.aging.title'),
    description: t('reports.aging.description'),
    icon: Clock,
    path: '/invoice-reports/aging',
    color: 'text-blue-500',
    bgColor: 'bg-blue-500/10',
  },
  {
    id: 'receivables',
    title: t('reports.receivables.title'),
    description: t('reports.receivables.description'),
    icon: DollarSign,
    path: '/invoice-reports/receivables',
    color: 'text-green-500',
    bgColor: 'bg-green-500/10',
  },
  {
    id: 'division-revenue',
    title: t('reports.divisionRevenue.title'),
    description: t('reports.divisionRevenue.description'),
    icon: Building2,
    path: '/invoice-reports/division-revenue',
    color: 'text-cyan-600',
    bgColor: 'bg-cyan-500/10',
  },
  {
    id: 'customer-revenue',
    title: t('reports.customerRevenue.title'),
    description: t('reports.customerRevenue.description'),
    icon: Users,
    path: '/invoice-reports/customer-revenue',
    color: 'text-emerald-600',
    bgColor: 'bg-emerald-500/10',
  },
  {
    id: 'project-revenue',
    title: t('reports.projectRevenue.title'),
    description: t('reports.projectRevenue.description'),
    icon: BriefcaseBusiness,
    path: '/invoice-reports/project-revenue',
    color: 'text-rose-600',
    bgColor: 'bg-rose-500/10',
  },
];

export default function Reports() {
  const { t } = useTranslation(['invoice-reports']);
  const navigate = useNavigate();
  const REPORTS = getReports(t);

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold text-foreground">{t('reports.title')}</h1>
        <p className="text-muted-foreground">{t('reports.subtitle')}</p>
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
                    {t('reports.viewReport')}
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
