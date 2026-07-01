import { Zap } from 'lucide-react';
import PropTypes from 'prop-types';

export default function InsuranceCycleCard({ cycle, completion }) {
  return (
    <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-600 to-blue-700 p-6 text-white shadow-lg">
      {/* Header */}
      <div className="flex items-start gap-6">
        <div className="bg-white/10 rounded-2xl p-4">
          <Zap size={32} className=" text-white" />
        </div>
        <div className="flex-1">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-blue-100">
                Current Active Cycle
              </h3>
              <span className="inline-flex items-center rounded-full bg-green-400/30 px-2 py-1 text-xs font-bold text-green-100 border border-green-300/50">
                LIVE
              </span>
            </div>
          </div>

          {/* Cycle Title */}
          <h2 className="text-2xl font-bold mb-1">{cycle.title}</h2>
          <p className="text-blue-100 text-sm mb-6">
            {cycle.dateRange} · Processing begins on cutoff:{' '}
            <span className="font-semibold">{cycle.cutoffDate}</span>
          </p>
        </div>

        {/* Stats */}
        <div className="flex gap-8">
          <div className="text-center">
            <div className="text-3xl font-bold">{cycle.daysToProgram}</div>
            <p className="text-xs text-blue-100 mt-1">day to cutoff</p>
          </div>
          <div className="text-center">
            <div className="text-3xl font-bold">{cycle.inBatch}</div>
            <p className="text-xs text-blue-100 mt-1">in this batch</p>
          </div>
        </div>
      </div>
      {/* Progress Bar */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-blue-100">Cycle completion</span>
          <span className="text-sm font-bold">{completion.percentage}%</span>
        </div>
        <div className="w-full bg-white/20 rounded-full h-2 overflow-hidden">
          <div
            className="bg-white rounded-full h-full transition-all duration-300"
            style={{ width: `${completion.percentage}%` }}
          />
        </div>
      </div>
    </div>
  );
}

InsuranceCycleCard.propTypes = {
  completion: PropTypes.shape({
    percentage: PropTypes.number,
  }).isRequired,
  cycle: PropTypes.shape({
    cutoffDate: PropTypes.string,
    dateRange: PropTypes.string,
    daysToProgram: PropTypes.number,
    inBatch: PropTypes.number,
    title: PropTypes.string,
  }).isRequired,
};
