import { useEffect, useState } from 'react';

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

import { useAuthUser } from '@/hooks/use-auth';
import {
  fetchGmiUserDetails,
  fetchProfileActivity,
  fetchProfileOverview,
} from '@/services/userService';
import { getInitials } from '@/utils/profile.utils';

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

  const [overview, setOverview] = useState(null);
  const [activity, setActivity] = useState([]);
  const [reporting, setReporting] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const userId = authUser?.id || authUser?.user_id;
        const activityPromise = fetchProfileActivity(userId).catch(() => []);

        let ov;
        try {
          const gmiDetails = await fetchGmiUserDetails();
          ov = mapGmiUserDetailsToOverview(gmiDetails);
        } catch {
          ov = await fetchProfileOverview(userId);
        }

        const act = await activityPromise;
        if (!cancelled) {
          setOverview(ov);
          setActivity(Array.isArray(act) ? act : (act?.results ?? []));
        }
      } catch {
        if (!cancelled) {
          setOverview({});
          setActivity([]);
          setReporting({ reports_to: null, direct_reports: [] });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [authUser?.id, authUser?.user_id]);

  // Derive display values: prefer API data, fall back to authUser fields, then '-'
  const info = {
    full_name: overview?.full_name ?? authUser?.name,
    mobile: overview?.mobile ?? authUser?.mobile ?? authUser?.phone,
    email: overview?.email ?? authUser?.email,
    location: overview?.location ?? authUser?.location,
    joining_date: overview?.joining_date ?? authUser?.joining_date,
    employee_id: overview?.employee_id ?? authUser?.employee_id,
  };

  const work = {
    business_unit: overview?.business_unit ?? authUser?.business_unit,
    department: overview?.department ?? authUser?.department,
    role: overview?.role ?? authUser?.role ?? authUser?.title,
    work_mode: overview?.work_mode ?? authUser?.work_mode,
    employee_type: overview?.employee_type ?? authUser?.employee_type,
    cost_center: overview?.cost_center ?? authUser?.cost_center,
  };

  const reportingData = reporting ?? { reports_to: null, direct_reports: [] };
  const activityItems = activity;

  return (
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
              <InfoRow icon={User} label="Full name" value={loading ? 'â€¦' : info.full_name} />
              <InfoRow icon={Phone} label="Mobile" value={loading ? 'â€¦' : info.mobile} />
              <InfoRow icon={Mail} label="E-mail" value={loading ? 'â€¦' : info.email} />
              <InfoRow icon={MapPin} label="Location" value={loading ? 'â€¦' : info.location} />
              <InfoRow
                icon={Calendar}
                label="Joining date"
                value={loading ? 'â€¦' : info.joining_date}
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
                (!reportingData?.direct_reports || reportingData.direct_reports.length === 0) && (
                  <p className="text-sm text-muted-foreground">-</p>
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
                  value={loading ? 'â€¦' : work.business_unit}
                />
                <WorkInfoCell
                  icon={Users}
                  label="Department"
                  value={loading ? 'â€¦' : work.department}
                />
                <WorkInfoCell icon={Briefcase} label="Role" value={loading ? 'â€¦' : work.role} />
                <WorkInfoCell
                  icon={Zap}
                  label="Work mode"
                  value={loading ? 'â€¦' : work.work_mode}
                />
                <WorkInfoCell
                  icon={User}
                  label="Employee type"
                  value={loading ? 'â€¦' : work.employee_type}
                />
                <WorkInfoCell
                  icon={CreditCard}
                  label="Cost center"
                  value={loading ? 'â€¦' : work.cost_center}
                />
              </div>
            </CardContent>
          </Card>

          {/* RECENT ACTIVITY card */}
          <Card className="bg-card">
            <CardHeader className="pb-3 pt-4">
              <CardTitle className="text-sm font-semibold text-foreground">
                Recent activity
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 pb-5">
              {activityItems && activityItems.length > 0 ? (
                activityItems.map((item, idx) => (
                  <div key={item.id ?? idx}>
                    {idx > 0 && <Separator className="mb-5" />}
                    <ActivityItem item={item} />
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">-</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
