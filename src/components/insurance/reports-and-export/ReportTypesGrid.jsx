import {
  FileSpreadsheet,
  RefreshCw,
  Calendar,
  Building2,
  ClipboardList,
  DollarSign,
  Download,
  Eye,
  RefreshCw as RefreshCwIcon,
} from 'lucide-react';
import { Card } from '@/components/ui/card';

const iconMap = {
  FileSpreadsheet,
  RefreshCw,
  Calendar,
  Building2,
  ClipboardList,
  DollarSign,
};

export function ReportTypesGrid({ reportTypes, generating, onGenerate }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {reportTypes.map((report) => (
        <ReportCard
          key={report.id}
          report={report}
          isGenerating={generating === report.id}
          onGenerate={() => onGenerate(report.id)}
          onPreview={() => onGenerate(report.id + '_preview')}
        />
      ))}
    </div>
  );
}

function ReportCard({ report, isGenerating, onGenerate, onPreview }) {
  const Icon = iconMap[report.icon];

  return (
    <Card hoverable={false} className="rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <div
          className="size-9 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: report.bg }}
        >
          <Icon size={16} style={{ color: report.color }} />
        </div>

        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{report.label}</p>
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{report.desc}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 pt-1 border-t border-border">
        <button
          onClick={onGenerate}
          className="flex items-center gap-1.5 h-8 px-3.5 rounded-xl text-xs font-semibold transition-colors text-white"
          style={{ background: isGenerating ? '#94a3b8' : report.color }}
          disabled={isGenerating}
        >
          {isGenerating ? (
            <>
              <RefreshCwIcon size={11} className="animate-spin" />

              <span>Generating…</span>
            </>
          ) : (
            <>
              <Download size={11} />

              <span>Download</span>
            </>
          )}
        </button>

        <button
          onClick={onPreview}
          className="flex items-center gap-1.5 h-8 px-3.5 rounded-xl text-xs font-medium border border-border text-foreground hover:bg-muted transition-colors"
        >
          <Eye size={11} />

          <span>Preview</span>
        </button>
      </div>
    </Card>
  );
}
