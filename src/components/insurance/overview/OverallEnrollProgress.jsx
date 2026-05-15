import {
  clarification,
  completed,
  drafts,
  dropOffs,
  pendingEnroll,
  totalInvited,
  underReview,
} from './constants';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const progressSegs = [
  { color: '#10b981', count: completed },
  { color: '#3b82f6', count: underReview },
  { color: '#f59e0b', count: clarification },
  { color: '#8b5cf6', count: drafts },
  { color: '#f97316', count: pendingEnroll - underReview },
  { color: '#ef4444', count: dropOffs },
];

export default function OverallEnrollProgress() {
  return (
    <Card hoverable={false} className="rounded-2xl">
      <CardHeader className="flex flex-row items-start justify-between pb-2">
        <div>
          <CardTitle className="text-sm font-semibold">Overall Enrollment Progress</CardTitle>
          <CardDescription className="text-xs mt-0.5">
            Open Enrollment 2026 · Deadline May 15, 2026
          </CardDescription>
        </div>

        <div className="text-right">
          <span className="text-2xl font-bold text-foreground">
            {Math.round((completed / totalInvited) * 100)}%
          </span>
          <p className="text-xs text-muted-foreground">Complete</p>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="flex gap-0.5 h-3 rounded-full overflow-hidden w-full">
          {progressSegs.map(({ color, count }, i) =>
            count > 0 ? (
              <div
                key={i}
                className="h-full"
                style={{ width: `${(count / totalInvited) * 100}%`, background: color }}
              />
            ) : null
          )}
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {[
            { label: 'Completed', color: '#10b981', count: completed },
            { label: 'Under Review', color: '#3b82f6', count: underReview },
            { label: 'Clarification', color: '#f59e0b', count: clarification },
            { label: 'Draft', color: '#8b5cf6', count: drafts },
            { label: 'Pending', color: '#f97316', count: pendingEnroll - underReview },
            { label: 'Drop-offs', color: '#ef4444', count: dropOffs },
          ].map(({ label, color, count }) => (
            <div key={label} className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: color }} />
              <span className="text-xs text-muted-foreground">{label}</span>
              <span className="text-xs font-semibold text-foreground">{count}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
