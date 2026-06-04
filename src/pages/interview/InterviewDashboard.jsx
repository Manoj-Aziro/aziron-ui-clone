import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  Users,
  FileText,
  CalendarClock,
  ClipboardList,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';

import interviewApiClient from '@/lib/interviewApiClient';
import { API_ENDPOINTS } from '@/constants';
import { Button } from '@/components/ui/button';
import { apiErrorMessage } from './interviewErrors';

function StatCard({ icon: Icon, label, count, to, color }) {
  return (
    <Link
      to={to}
      className="rounded-xl border bg-card p-6 shadow-sm hover:shadow-md transition-shadow flex items-center justify-between group"
    >
      <div className="flex items-center gap-4">
        <div className={`rounded-lg p-3 ${color}`}>
          <Icon className="h-6 w-6" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-bold">
            {count === null ? <Loader2 className="h-5 w-5 animate-spin inline" /> : count}
          </p>
        </div>
      </div>
      <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
    </Link>
  );
}

const readCount = (response) => response.data?.total ?? response.data?.data?.length ?? 0;

function InterviewDashboard() {
  const [stats, setStats] = useState({
    requisitions: null,
    candidates: null,
    applications: null,
    sessions: null,
  });

  useEffect(() => {
    const fetchStats = async () => {
      const requests = [
        [
          'requisitions',
          interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITIONS, {
            params: { page: 1, limit: 1 },
          }),
        ],
        [
          'candidates',
          interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATES, {
            params: { page: 1, limit: 1 },
          }),
        ],
        [
          'applications',
          interviewApiClient.get(API_ENDPOINTS.INTERVIEW.APPLICATIONS, {
            params: { page: 1, limit: 1 },
          }),
        ],
        [
          'sessions',
          interviewApiClient.get(API_ENDPOINTS.INTERVIEW.SESSIONS, {
            params: { page: 1, limit: 1 },
          }),
        ],
      ];
      const results = await Promise.allSettled(requests.map(([, request]) => request));
      const nextStats = {};
      let firstError = null;

      results.forEach((result, index) => {
        const [key] = requests[index];
        if (result.status === 'fulfilled') {
          nextStats[key] = readCount(result.value);
          return;
        }
        nextStats[key] = '-';
        firstError = firstError || result.reason;
      });

      setStats(nextStats);

      if (firstError) {
        toast.error(apiErrorMessage(firstError, 'Failed to load some dashboard stats'));
      }
    };
    fetchStats();
  }, []);

  return (
    <section className="space-y-8 px-4 py-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold text-foreground flex items-center gap-2">
          <ClipboardList className="h-7 w-7" /> Interview Management
        </h1>
        <p className="text-muted-foreground">
          Manage the full hiring pipeline — from requisitions to final decisions.
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={Briefcase}
          label="Requisitions"
          count={stats.requisitions}
          to="/interview/requisitions"
          color="bg-indigo-100 text-indigo-700"
        />
        <StatCard
          icon={Users}
          label="Candidates"
          count={stats.candidates}
          to="/interview/candidates"
          color="bg-blue-100 text-blue-700"
        />
        <StatCard
          icon={FileText}
          label="Applications"
          count={stats.applications}
          to="/interview/applications"
          color="bg-purple-100 text-purple-700"
        />
        <StatCard
          icon={CalendarClock}
          label="Interview Sessions"
          count={stats.sessions}
          to="/interview/sessions"
          color="bg-amber-100 text-amber-700"
        />
      </div>

      <article className="rounded-xl border bg-card p-6 shadow-sm space-y-3">
        <h2 className="font-semibold text-lg">Quick Actions</h2>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" asChild>
            <Link to="/interview/requisitions">
              <Briefcase className="mr-2 h-4 w-4" /> View Requisitions
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/interview/candidates">
              <Users className="mr-2 h-4 w-4" /> View Candidates
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/interview/applications">
              <FileText className="mr-2 h-4 w-4" /> View Applications
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/interview/sessions">
              <CalendarClock className="mr-2 h-4 w-4" /> View Sessions
            </Link>
          </Button>
        </div>
      </article>
    </section>
  );
}

export default InterviewDashboard;
