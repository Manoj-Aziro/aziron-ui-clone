import { useQuery } from '@tanstack/react-query';
import PropTypes from 'prop-types';

import {
  Briefcase,
  Building2,
  Calendar,
  CreditCard,
  Mail,
  MapPin,
  Phone,
  User,
  Users,
  Zap,
} from 'lucide-react';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';

import { useAuthUser } from '@/hooks/use-auth';
import {
  fetchGmiUserDetails,
  fetchProfileActivity,
  fetchProfileOverview,
} from '@/services/userService';
import { getInitials } from '@/utils/profile.utils';
import { useKekaEmployee } from '@/hooks/useKekaEmployee';

// No mock data - all values come from API or show '-' when unavailable

// ---------------------------------------------------------------------------
// Helper: deterministic avatar colour from name
// ---------------------------------------------------------------------------
const AVATAR_COLORS = [
  'bg-violet-500',
  'bg-blue-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-cyan-500',
];

const displayValuePropType = PropTypes.oneOfType([
  PropTypes.string,
  PropTypes.number,
  PropTypes.node,
]);

const personPropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  name: PropTypes.string,
  title: PropTypes.string,
});

const activityItemPropType = PropTypes.shape({
  id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  actor_name: PropTypes.string,
  timestamp: PropTypes.string,
  description: PropTypes.string,
  detail: PropTypes.string,
});

function avatarColor(name = '') {
  const idx = name[0]?.codePointAt(0) % AVATAR_COLORS.length;
  return AVATAR_COLORS[idx];
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function InfoRow({ icon: Icon, label, value, isLoading }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted/60">
        <Icon className="size-3.5 text-muted-foreground" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        {isLoading ? (
          <Skeleton className="mt-1.5 h-4 w-3/4 bg-secondary" />
        ) : (
          <p className="mt-0.5 text-sm font-semibold text-foreground">{value || '-'}</p>
        )}
      </div>
    </div>
  );
}

function WorkInfoCell({ icon: Icon, label, value, isLoading }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted/60">
        <Icon className="size-3.5 text-muted-foreground" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        {isLoading ? (
          <Skeleton className="mt-1.5 h-4 w-3/4 bg-secondary" />
        ) : (
          <p className="mt-0.5 text-sm font-semibold text-foreground">{value || '-'}</p>
        )}
      </div>
    </div>
  );
}

function ReportPersonRow({ person }) {
  const initials = getInitials(person.name);
  const color = avatarColor(person.name);

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5">
      <Avatar className="size-8 shrink-0">
        <AvatarFallback className={`text-[10px] font-bold text-white ${color}`}>
          {initials}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">{person.name}</p>
        <p className="text-xs text-muted-foreground">{person.title}</p>
      </div>
    </div>
  );
}

function ReportPersonRowSkeleton() {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5">
      <Skeleton className="size-8 shrink-0 rounded-full bg-secondary" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <Skeleton className="h-4 w-32 bg-secondary" />
        <Skeleton className="h-3 w-20 bg-secondary" />
      </div>
    </div>
  );
}

function ActivityItem({ item }) {
  const initials = getInitials(item.actor_name);
  const color = avatarColor(item.actor_name);

  return (
    <div className="flex gap-3">
      <Avatar className="size-8 shrink-0">
        <AvatarFallback className={`text-[10px] font-bold text-white ${color}`}>
          {initials}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-sm font-semibold text-foreground">{item.actor_name}</span>
          <span className="text-xs text-muted-foreground">{item.timestamp}</span>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p>
        {item.detail && (
          <p className="mt-1.5 text-sm leading-relaxed text-foreground/80">{item.detail}</p>
        )}
      </div>
    </div>
  );
}

function ActivityItemSkeleton() {
  return (
    <div className="flex gap-3">
      <Skeleton className="size-8 shrink-0 rounded-full bg-secondary" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <Skeleton className="h-4 w-32 bg-secondary" />
          <Skeleton className="h-3 w-16 bg-secondary" />
        </div>
        <Skeleton className="h-3 w-3/4 bg-secondary" />
        <Skeleton className="h-4 w-full bg-secondary" />
      </div>
    </div>
  );
}

function ActivityListContent({ loading, activityItems }) {
  if (loading) {
    return (
      <>
        <ActivityItemSkeleton />
        <Separator className="my-5" />
        <ActivityItemSkeleton />
        <Separator className="my-5" />
        <ActivityItemSkeleton />
      </>
    );
  }

  if (activityItems.length > 0) {
    return activityItems.map((item, idx) => (
      <div key={item.id ?? idx}>
        {idx > 0 && <Separator className="mb-5" />}
        <ActivityItem item={item} />
      </div>
    ));
  }

  return <p className="text-sm text-muted-foreground">-</p>;
}

function nonEmpty(value) {
  if (value === null || value === undefined) {
    return undefined;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || undefined;
  }

  return value;
}

function formatDateValue(value) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return nonEmpty(value);
  }

  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function mapGmiUserDetailsToOverview(gmi = {}) {
  const firstName = nonEmpty(gmi.first_name);
  const lastName = nonEmpty(gmi.last_name);
  const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();

  return {
    full_name: nonEmpty(fullName),
    mobile: nonEmpty(gmi.phone_number),
    email: nonEmpty(gmi.email),
    location: nonEmpty(gmi.location),
    joining_date: formatDateValue(gmi.joining_date),
    employee_id: nonEmpty(gmi.user_id),
    department: nonEmpty(gmi.department),
    role: nonEmpty(gmi.designation) || nonEmpty(gmi.role),
  };
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

const PROFILE_OVERVIEW_QUERY_KEY = 'profileOverview';
const PROFILE_ACTIVITY_QUERY_KEY = 'profileActivity';
const FIVE_MINUTES = 5 * 60 * 1000;

export default function OverviewTabContent() {
  const authUser = useAuthUser();
  const userId = authUser?.id || authUser?.user_id;

  const { data: kekaData, isPending: isKekaLoading } = useKekaEmployee(authUser?.email);

  const { data: overview, isPending: isOverviewLoading } = useQuery({
    queryKey: [PROFILE_OVERVIEW_QUERY_KEY, userId],
    queryFn: async () => {
      try {
        const gmiDetails = await fetchGmiUserDetails();
        return mapGmiUserDetailsToOverview(gmiDetails);
      } catch {
        try {
          return await fetchProfileOverview(userId);
        } catch {
          return {};
        }
      }
    },
    enabled: !!userId,
    staleTime: FIVE_MINUTES,
  });

  const { data: activityData, isPending: isActivityLoading } = useQuery({
    queryKey: [PROFILE_ACTIVITY_QUERY_KEY, userId],
    queryFn: async () => {
      try {
        const data = await fetchProfileActivity(userId);
        return Array.isArray(data) ? data : (data?.results ?? []);
      } catch {
        return [];
      }
    },
    enabled: !!userId,
    staleTime: FIVE_MINUTES,
  });

  const loading = isOverviewLoading || isActivityLoading || isKekaLoading;

  // Derive display values: prefer Keka data, then API data, then authUser, then '-'
  const info = {
    full_name: kekaData?.full_name ?? overview?.full_name ?? authUser?.name,
    mobile: kekaData?.mobile ?? overview?.mobile ?? authUser?.mobile ?? authUser?.phone,
    email: kekaData?.email ?? overview?.email ?? authUser?.email,
    location: kekaData?.location ?? overview?.location ?? authUser?.location,
    joining_date: kekaData?.joining_date ?? overview?.joining_date ?? authUser?.joining_date,
    employee_id: kekaData?.employee_id ?? overview?.employee_id ?? authUser?.employee_id,
  };

  const work = {
    business_unit: kekaData?.business_unit ?? overview?.business_unit ?? authUser?.business_unit,
    department: kekaData?.department ?? overview?.department ?? authUser?.department,
    role: kekaData?.role ?? overview?.role ?? authUser?.role ?? authUser?.title,
    work_mode: kekaData?.work_mode ?? overview?.work_mode ?? authUser?.work_mode,
    employee_type: kekaData?.employee_type ?? overview?.employee_type ?? authUser?.employee_type,
    cost_center: kekaData?.cost_center ?? overview?.cost_center ?? authUser?.cost_center,
  };

  const reportingData = {
    reports_to: kekaData?.reports_to ?? null,
    direct_reports: [],
  };
  const activityItems = activityData ?? [];

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[0.37fr_auto]">
        {/* LEFT COLUMN */}
        <div className="space-y-5">
          {/* INFO card */}
          <Card hoverable={false} className="bg-card">
            <CardHeader className="pb-3 pt-4">
              <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                Info
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pb-5">
              <InfoRow icon={User} label="Full name" value={info.full_name} isLoading={loading} />
              <InfoRow icon={Phone} label="Mobile" value={info.mobile} isLoading={loading} />
              <InfoRow icon={Mail} label="E-mail" value={info.email} isLoading={loading} />
              <InfoRow icon={MapPin} label="Location" value={info.location} isLoading={loading} />
              <InfoRow
                icon={Calendar}
                label="Joining date"
                value={info.joining_date}
                isLoading={loading}
              />
            </CardContent>
          </Card>

          {/* REPORTING STRUCTURE card */}
          <Card hoverable={false} className="bg-card">
            <CardHeader className="pb-3 pt-4">
              <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                Reporting Structure
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pb-5">
              {loading ? (
                <>
                  <div>
                    <Skeleton className="mb-2 h-3 w-16 bg-secondary" />
                    <ReportPersonRowSkeleton />
                  </div>
                  <div>
                    <Skeleton className="mb-2 h-3 w-24 bg-secondary" />
                    <div className="space-y-2">
                      <ReportPersonRowSkeleton />
                      <ReportPersonRowSkeleton />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {reportingData?.reports_to ? (
                    <div>
                      <p className="mb-2 text-xs font-medium text-muted-foreground">Reports to</p>
                      <ReportPersonRow person={reportingData.reports_to} />
                    </div>
                  ) : null}
                  {reportingData?.direct_reports && reportingData.direct_reports.length > 0 ? (
                    <div>
                      <p className="mb-2 text-xs font-medium text-muted-foreground">
                        Direct reports ({reportingData.direct_reports.length})
                      </p>
                      <div className="space-y-2">
                        {reportingData.direct_reports.map((person) => (
                          <ReportPersonRow key={person.id ?? person.name} person={person} />
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {!reportingData?.reports_to &&
                    (!reportingData?.direct_reports ||
                      reportingData.direct_reports.length === 0) && (
                      <p className="text-sm text-muted-foreground">-</p>
                    )}
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT COLUMN */}
        <div className="space-y-5">
          {/* WORK INFORMATION card */}
          <Card hoverable={false} className="bg-card">
            <CardHeader className="pb-3 pt-4">
              <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                Work Information
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-5">
              <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-3">
                <WorkInfoCell
                  icon={Building2}
                  label="Business unit"
                  value={work.business_unit}
                  isLoading={loading}
                />
                <WorkInfoCell
                  icon={Users}
                  label="Department"
                  value={work.department}
                  isLoading={loading}
                />
                <WorkInfoCell icon={Briefcase} label="Role" value={work.role} isLoading={loading} />
                <WorkInfoCell
                  icon={Zap}
                  label="Work mode"
                  value={work.work_mode}
                  isLoading={loading}
                />
                <WorkInfoCell
                  icon={User}
                  label="Employee type"
                  value={work.employee_type}
                  isLoading={loading}
                />
                <WorkInfoCell
                  icon={CreditCard}
                  label="Cost center"
                  value={work.cost_center}
                  isLoading={loading}
                />
              </div>
            </CardContent>
          </Card>

          {/* RECENT ACTIVITY card */}
          <Card hoverable={false} className="bg-card">
            <CardHeader className="pb-3 pt-4">
              <CardTitle className="text-sm font-semibold text-foreground">
                Recent activity
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 pb-5">
              <ActivityListContent loading={loading} activityItems={activityItems} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

InfoRow.propTypes = {
  icon: PropTypes.elementType,
  label: PropTypes.string,
  value: displayValuePropType,
  isLoading: PropTypes.bool,
};

WorkInfoCell.propTypes = {
  icon: PropTypes.elementType,
  label: PropTypes.string,
  value: displayValuePropType,
  isLoading: PropTypes.bool,
};

ReportPersonRow.propTypes = {
  person: personPropType,
};

ActivityItem.propTypes = {
  item: activityItemPropType,
};

ActivityListContent.propTypes = {
  loading: PropTypes.bool,
  activityItems: PropTypes.arrayOf(activityItemPropType),
};
