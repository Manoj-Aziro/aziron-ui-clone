import { ChevronRight, ClipboardList, RefreshCw, Send } from 'lucide-react';
import { useState } from 'react';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'cycle', label: 'Cycle Processing' },
  { id: 'financial', label: 'Financial Insights' },
  { id: 'reports', label: 'Reports & Export' },
];

export default function InsuranceHeader() {
  const [activeTab, setActiveTab] = useState('overview');

  return (
    <div className="flex min-h-0 w-full flex-1 overflow-hidden bg-[#f8fafc] dark:bg-[#0f172a]">
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <div>
          <div className="flex items-center gap-2 ml-1">
            <div className="w-px h-6 bg-[#e2e8f0] dark:bg-[#334155]" />
            <span className="text-sm text-[#64748b] dark:text-[#94a3b8]">Admin</span>
            <ChevronRight size={14} className="text-[#94a3b8]" />
            <span className="text-sm text-[#0f172a] dark:text-[#f1f5f9] font-medium">
              Insurance Management
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="max-w-[1280px] mx-auto px-6 pt-5 pb-8">
            {/* Page header */}
            <div className="flex items-start justify-between gap-4 mb-5">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-2xl flex items-center justify-center bg-blue-50 border border-blue-100">
                  <ClipboardList size={20} className="text-blue-600" />
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-xl font-bold text-[#0f172a]">Insurance Management</h1>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-200">
                      Cycle 1 · May 1–15
                    </span>
                  </div>
                  <p className="text-sm text-[#64748b] mt-0.5">
                    Open Enrollment 2026 · Benefits enrollment oversight · Super Admin
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button className="flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-sm font-medium text-[#475569] bg-white border border-[#e2e8f0] hover:bg-[#f8fafc] transition-colors">
                  <RefreshCw size={13} /> Sync
                </button>

                <button className="flex items-center gap-1.5 h-9 px-4 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors">
                  <Send size={13} /> Send Reminders
                </button>
              </div>
            </div>

            {/* Tab nav */}
            <div className="flex items-center gap-0.5 bg-[#f1f5f9] rounded-2xl p-1 mb-6 w-fit">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-8 px-4 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${activeTab === tab.id
                    ? 'bg-white text-[#0f172a] shadow-sm'
                    : 'text-[#64748b] hover:text-[#0f172a]'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab content */}
            {/* {activeTab === 'overview' && <OverviewTab />} */}
            {/* {activeTab === 'cycle' && <CycleTab />} */}
            {/* {activeTab === 'financial' && <FinancialTab />} */}
            {/* {activeTab === 'reports' && <ReportsTab />} */}
          </div>
        </div>
      </div>
    </div>
  );
}
