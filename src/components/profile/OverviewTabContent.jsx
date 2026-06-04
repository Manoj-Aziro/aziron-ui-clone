import { useEffect, useState } from 'react';

import {
  Briefcase,
  Building2,
  Calendar,
  CreditCard,
  Hash,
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
import { TabsContent } from '@/components/ui/tabs';
import { useAuthUser } from '@/hooks/use-auth';
import { useKekaEmployee } from '@/hooks/useKekaEmployee';
import {
  fetchGmiUserDetails,
  fetchProfileActivity,
  fetchProfileOverview,
} from '@/services/userService';
import { getInitials } from '@/utils/profile.utils';

// ---------------------------------------------------------------------------
// Fallback / mock data - replaced by real API response once backend is ready
// ---------------------------------------------------------------------------
const MOCK_REPORTING = {
  reports_to: { name: 'David Chen', title: 'VP of Product' },
  direct_reports: [
    { id: '1', name: 'Aiden Park', title: 'UX Designer' },
    { id: '2', name: 'Priya Mehta', title: 'Visual Designer' },
    { id: '3', name: 'Lucas Nair', title: 'Design Engineer' },
  ],
};

const MOCK_OVERVIEW = {
  full_name: 'Admin',
  mobile: '+91 98765 43210',
  email: 'admin@aziro.com',
  location: 'Bangalore, India',
  joining_date: '14 Mar 2022',
  employee_id: 'EMP-2024-0042',
  business_unit: 'Digital Experiences',
  department: 'Product · Design Systems',
  role: 'Senior Product Designer',
  work_mode: 'Hybrid',
  employee_type: 'Full-time',
  cost_center: 'CC-4420',
};

const MOCK_ACTIVITY = [
  {
    id: '1',
    actor_name: 'Jacqueline Steve',
    timestamp: 'Today at 05:16 PM',
    description: 'We have changed 2 attributes on 05:16PM',
    detail:
      'In an awareness campaign, it is vital for people to begin put 2 and 2 together and begin to recognize your cause. Too much or too little spacing, as in the example below, can make things unpleasant for the reader.',
  },
  {
    id: '2',
    actor_name: 'Megan Elmore',
    timestamp: 'Today at 04:45 PM',
    description: 'Updated profile information',
    detail: null,
  },
];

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

function avatarColor(name = '') {
  const idx = name.charCodeAt(0) % AVATAR_COLORS.length;
  return AVATAR_COLORS[idx];
}

function nonEmpty(value) {
  if (value === null || value === undefined) {
    return undefined;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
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
// Sub-components
// ---------------------------------------------------------------------------

function InfoRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted/60">
        <Icon className="size-3.5 text-muted-foreground" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="mt-0.5 text-sm font-semibold text-foreground">{value || 'â€"'}</p>
      </div>
    </div>
  );
}

function WorkInfoCell({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted/60">
        <Icon className="size-3.5 text-muted-foreground" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="mt-0.5 text-sm font-semibold text-foreground">{value || 'â€"'}</p>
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

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function OverviewTabContent() {
  const authUser = useAuthUser();

  const [activity, setActivity] = useState([]);
  const [reporting, setReporting] = useState(null);

  // Cache Keka API response with react-query
  const userId = authUser?.id || authUser?.user_id;
  const { data: overview, isLoading: loading } = useKekaEmployee('aramachandran@aziro.com');

  useEffect(() => {
    let cancelled = false;

    async function loadActivity() {
      try {
        const userId = authUser?.id || authUser?.user_id;
        const act = await fetchProfileActivity(userId).catch(() => []);
        if (!cancelled) {
          setActivity(Array.isArray(act) ? act : (act?.results ?? []));
        }
      } catch {
        if (!cancelled) {
          setActivity(MOCK_ACTIVITY);
          setReporting(MOCK_REPORTING);
        }
      }
    }

    loadActivity();
    return () => {
      cancelled = true;
    };
  }, [authUser?.id, authUser?.user_id]);

  // Derive display values: prefer API data, fall back to authUser fields, then mock
  const info = {
    full_name: overview?.full_name ?? authUser?.name ?? MOCK_OVERVIEW.full_name,
    mobile: overview?.mobile ?? authUser?.mobile ?? authUser?.phone ?? MOCK_OVERVIEW.mobile,
    email: overview?.email ?? authUser?.email ?? MOCK_OVERVIEW.email,
    location: overview?.location ?? authUser?.location ?? MOCK_OVERVIEW.location,
    joining_date: overview?.joining_date ?? authUser?.joining_date ?? MOCK_OVERVIEW.joining_date,
    employee_id: overview?.employee_id ?? authUser?.employee_id ?? MOCK_OVERVIEW.employee_id,
  };

  const work = {
    business_unit:
      overview?.business_unit ?? authUser?.business_unit ?? MOCK_OVERVIEW.business_unit,
    department: overview?.department ?? authUser?.department ?? MOCK_OVERVIEW.department,
    role: overview?.role ?? authUser?.role ?? authUser?.title ?? MOCK_OVERVIEW.role,
    work_mode: overview?.work_mode ?? authUser?.work_mode ?? MOCK_OVERVIEW.work_mode,
    employee_type:
      overview?.employee_type ?? authUser?.employee_type ?? MOCK_OVERVIEW.employee_type,
    cost_center: overview?.cost_center ?? authUser?.cost_center ?? MOCK_OVERVIEW.cost_center,
  };

  const reportingData = overview?.reports_to
    ? { reports_to: overview.reports_to, direct_reports: MOCK_REPORTING.direct_reports }
    : (reporting ?? MOCK_REPORTING);
  const activityItems = activity.length > 0 ? activity : MOCK_ACTIVITY;

  return (
    <TabsContent value="overview" className="mt-0">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1fr_1.8fr]">
          {/* LEFT COLUMN */}
          <div className="space-y-5">
            {/* INFO card */}
            <Card className="bg-card">
              <CardHeader className="pb-3 pt-4">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  Info
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pb-5">
                <InfoRow
                  icon={User}
                  label="Full name"
                  value={loading ? <Skeleton className="h-4 w-32" /> : info.full_name}
                />
                <InfoRow
                  icon={Phone}
                  label="Mobile"
                  value={loading ? <Skeleton className="h-4 w-28" /> : info.mobile}
                />
                <InfoRow
                  icon={Mail}
                  label="E-mail"
                  value={loading ? <Skeleton className="h-4 w-40" /> : info.email}
                />
                <InfoRow
                  icon={MapPin}
                  label="Location"
                  value={loading ? <Skeleton className="h-4 w-32" /> : info.location}
                />
                <InfoRow
                  icon={Calendar}
                  label="Joining date"
                  value={loading ? <Skeleton className="h-4 w-24" /> : info.joining_date}
                />
                {/* TODO: Re-add employee ID once we have a reliable source for it in the API (currently missing in GMI details and not present in authUser data either) */}
                {/* <InfoRow */}
                {/*   icon={Hash} */}
                {/*   label="Employee ID" */}
                {/*   value={loading ? 'â€¦' : info.employee_id} */}
                {/* /> */}
              </CardContent>
            </Card>

            {/* REPORTING STRUCTURE card */}
            <Card className="bg-card">
              <CardHeader className="pb-3 pt-4">
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  Reporting Structure
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pb-5">
                <div>
                  <p className="mb-2 text-xs font-medium text-muted-foreground">Reports to</p>
                  {loading ? (
                    <div className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5">
                      <Skeleton className="size-8 shrink-0 rounded-full" />
                      <div className="min-w-0 space-y-1">
                        <Skeleton className="h-4 w-28" />
                        <Skeleton className="h-3 w-36" />
                      </div>
                    </div>
                  ) : (
                    reportingData.reports_to && <ReportPersonRow person={reportingData.reports_to} />
                  )}
                </div>
                {false && (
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
                )}
              </CardContent>
            </Card>
          </div>

          {/* RIGHT COLUMN */}
          <div className="space-y-5">
            {/* WORK INFORMATION card */}
            <Card className="bg-card">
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
                    value={loading ? <Skeleton className="h-4 w-28" /> : work.business_unit}
                  />
                  <WorkInfoCell
                    icon={Users}
                    label="Department"
                    value={loading ? <Skeleton className="h-4 w-32" /> : work.department}
                  />
                  <WorkInfoCell
                    icon={Briefcase}
                    label="Role"
                    value={loading ? <Skeleton className="h-4 w-28" /> : work.role}
                  />
                  {/* <WorkInfoCell
                    icon={Zap}
                    label="Work mode"
                    value={loading ? <Skeleton className="h-4 w-20" /> : work.work_mode}
                  /> */}
                  <WorkInfoCell
                    icon={User}
                    label="Employee type"
                    value={loading ? <Skeleton className="h-4 w-24" /> : work.employee_type}
                  />
                  <WorkInfoCell
                    icon={CreditCard}
                    label="Cost center"
                    value={loading ? <Skeleton className="h-4 w-20" /> : work.cost_center}
                  />
                </div>
              </CardContent>
            </Card>

            {/* RECENT ACTIVITY card */}
            {false && (
              <Card className="bg-card">
                <CardHeader className="pb-3 pt-4">
                  <CardTitle className="text-sm font-semibold text-foreground">
                    Recent activity
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-5 pb-5">
                  {activityItems.map((item, idx) => (
                    <div key={item.id ?? idx}>
                      {idx > 0 && <Separator className="mb-5" />}
                      <ActivityItem item={item} />
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </TabsContent>
  );
}
