import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DollarSign, BriefcaseBusiness, Users, Clock, FileClock, FolderClock } from 'lucide-react';

const getReports = (t) => [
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
  {
    id: 'pending-invoices',
    title: t('reports.pendingInvoices.title'),
    description: t('reports.pendingInvoices.description'),
    icon: Clock,
    path: '/invoice-reports/pending-invoices',
    color: 'text-amber-600',
    bgColor: 'bg-amber-500/10',
  },
  {
    id: 'customer-msa',
    title: t('reports.customerMsa.title'),
    description: t('reports.customerMsa.description'),
    icon: FileClock,
    path: '/invoice-reports/customer-msa',
    color: 'text-blue-600',
    bgColor: 'bg-blue-500/10',
  },
  {
    id: 'project-sow',
    title: t('reports.projectSow.title'),
    description: t('reports.projectSow.description'),
    icon: FolderClock,
    path: '/invoice-reports/project-sow',
    color: 'text-cyan-600',
    bgColor: 'bg-cyan-500/10',
  },
];

export default function Reports() {
  const { t } = useTranslation(['invoice-reports']);
  const navigate = useNavigate();
  const REPORTS = getReports(t);

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8">
      <header className="space-y-2">
        <h1
          className="text-3xl font-semibold text-foreground"
          data-testid="invoice-reports-heading"
        >
          {t('reports.title')}
        </h1>
        <p className="text-muted-foreground">{t('reports.subtitle')}</p>
      </header>

      <div className="grid items-stretch gap-6 grid-cols-[repeat(auto-fit,minmax(22rem,1fr))]">
        {REPORTS.map((report) => {
          const Icon = report.icon;
          return (
            <button
              type="button"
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
