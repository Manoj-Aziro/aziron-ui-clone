import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarClock,
  ClipboardCheck,
  DownloadCloud,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
  Video,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import interviewApiClient from '@/lib/interviewApiClient';
import { API_ENDPOINTS } from '@/constants';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  ActionButton,
  DetailShell,
  EmptyDetail,
  InfoGrid,
  JsonBlock,
  LoadingDetail,
  TextBlock,
  formatLabel,
  normalizeList,
} from './detailHelpers';
import { apiErrorMessage } from './interviewErrors';

function SessionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [application, setApplication] = useState(null);
  const [candidate, setCandidate] = useState(null);
  const [requisition, setRequisition] = useState(null);
  const [evaluations, setEvaluations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState('');
  const [teamsJoinUrl, setTeamsJoinUrl] = useState('');
  const [consentNotes, setConsentNotes] = useState('');
  const fileInputRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sessionRes = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.SESSION(id));
      const nextSession = sessionRes.data;
      setSession(nextSession);
      setTeamsJoinUrl(nextSession.teams_join_url || nextSession.join_url || '');
      const [appRes, evalRes] = await Promise.all([
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.APPLICATION(nextSession.application_id)),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.EVALUATIONS),
      ]);
      const app = appRes.data;
      const [candidateRes, requisitionRes] = await Promise.all([
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATE(app.candidate_id)),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITION(app.requisition_id)),
      ]);
      setApplication(app);
      setCandidate(candidateRes.data);
      setRequisition(requisitionRes.data);
      setEvaluations(normalizeList(evalRes).filter((evaluation) => evaluation.session_id === id));
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load session'));
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const scheduleTeams = async () => {
    setActioning('teams');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.SESSION_SCHEDULE_TEAMS(id), {
        join_url: teamsJoinUrl,
      });
      toast.success('Teams meeting updated');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update Teams meeting'));
    } finally {
      setActioning('');
    }
  };

  const captureConsent = async () => {
    setActioning('consent');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.SESSION_CONSENT(id), {
        consent_status: 'granted',
        method: 'manual',
        notes: consentNotes,
      });
      toast.success('Consent captured');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to capture consent'));
    } finally {
      setActioning('');
    }
  };

  const uploadTranscript = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    setActioning('upload');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.SESSION_TRANSCRIPT_UPLOAD(id), formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Transcript uploaded');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to upload transcript. Confirm candidate consent is granted.'));
    } finally {
      setActioning('');
    }
  };

  const fetchTranscript = async () => {
    setActioning('fetch');
    try {
      const res = await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.SESSION_TRANSCRIPT_FETCH(id), {});
      if (res.data?.status && res.data.status !== 'available') {
        toast.info(formatLabel(res.data.status));
      } else {
        toast.success('Transcript fetched');
      }
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to fetch transcript'));
    } finally {
      setActioning('');
    }
  };

  const generateScorecard = async () => {
    setActioning('scorecard');
    try {
      const res = await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.SESSION_GENERATE_EVALUATION(id));
      toast.success('Scorecard generated');
      await load();
      if (res.data?.id) {
        navigate(`/interview/scorecards/${res.data.id}`);
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to generate scorecard. Transcript and consent are required.'));
    } finally {
      setActioning('');
    }
  };

  if (loading) return <LoadingDetail rows={8} />;
  if (!session) return <EmptyDetail title="Session not found" />;

  return (
    <DetailShell
      backTo="/interview/sessions"
      backLabel="Sessions"
      title={`${candidate?.name || 'Candidate'} · ${formatLabel(session.interview_type)}`}
      subtitle={requisition?.title}
      icon={CalendarClock}
      actions={(
        <>
          <Button asChild variant="outline">
            <Link to={`/interview/applications/${session.application_id}`}>Application</Link>
          </Button>
          {evaluations[0] && (
            <Button asChild>
              <Link to={`/interview/scorecards/${evaluations[0].id}`}>Scorecard</Link>
            </Button>
          )}
        </>
      )}
    >
      <InfoGrid
        items={[
          { label: 'Status', value: formatLabel(session.status) },
          { label: 'Scheduled', value: session.scheduled_at ? new Date(session.scheduled_at).toLocaleString() : 'Not scheduled' },
          { label: 'Consent', value: formatLabel(session.consent_status) },
          { label: 'Transcript', value: formatLabel(session.transcript_status) },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card hoverable={false} className="rounded-lg">
          <CardHeader>
            <CardTitle>Teams Meeting</CardTitle>
            <CardDescription>Graph scheduling is used when configured; manual join URL remains available.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input value={teamsJoinUrl} onChange={(event) => setTeamsJoinUrl(event.target.value)} placeholder="https://teams.microsoft.com/l/meetup-join/..." />
            <div className="flex flex-wrap gap-2">
              <ActionButton loading={actioning === 'teams'} icon={Video} onClick={scheduleTeams}>
                Schedule / Update Teams
              </ActionButton>
              {session.teams_join_url && (
                <Button asChild variant="outline">
                  <a href={session.teams_join_url} target="_blank" rel="noreferrer">Open Meeting</a>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card hoverable={false} className="rounded-lg">
          <CardHeader>
            <CardTitle>Consent</CardTitle>
            <CardDescription>Consent must be granted before transcript or scorecard processing.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea value={consentNotes} onChange={(event) => setConsentNotes(event.target.value)} placeholder="Consent method, timestamp, or reference..." />
            <ActionButton className="w-full" loading={actioning === 'consent'} icon={ShieldCheck} onClick={captureConsent}>
              Capture Consent
            </ActionButton>
          </CardContent>
        </Card>
      </div>

      <Card hoverable={false} className="rounded-lg">
        <CardHeader>
          <CardTitle>Transcript And Scorecard</CardTitle>
          <CardDescription>Only transcript text segments are stored; raw meeting recordings are not stored.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <input ref={fileInputRef} type="file" accept=".txt,.md,.vtt,.srt" className="hidden" onChange={uploadTranscript} />
          <ActionButton variant="outline" loading={actioning === 'upload'} icon={UploadCloud} onClick={() => fileInputRef.current?.click()} disabled={session.consent_status !== 'granted'}>
            Upload Transcript
          </ActionButton>
          <ActionButton variant="outline" loading={actioning === 'fetch'} icon={DownloadCloud} onClick={fetchTranscript} disabled={session.consent_status !== 'granted'}>
            Fetch From Teams
          </ActionButton>
          <ActionButton loading={actioning === 'scorecard'} icon={ClipboardCheck} onClick={generateScorecard} disabled={session.consent_status !== 'granted' || session.transcript_status !== 'available'}>
            Generate Scorecard
          </ActionButton>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card hoverable={false} className="rounded-lg">
          <CardHeader>
            <CardTitle>Participants</CardTitle>
            <CardDescription>{session.participants?.length || 0} people</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {(session.participants || []).length === 0 ? (
              <div className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">No participants were stored.</div>
            ) : (
              session.participants.map((participant) => (
                <div key={participant.id || participant.email} className="flex items-center justify-between rounded-md border p-3">
                  <div>
                    <div className="font-medium">{participant.display_name || participant.email || participant.user_id}</div>
                    <div className="text-sm text-muted-foreground">{participant.email}</div>
                  </div>
                  <Badge variant="outline">{formatLabel(participant.participant_role)}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
        <JsonBlock title="Session Metadata" value={session} />
        <TextBlock title="Candidate CV" value={candidate?.cv_text} />
        <TextBlock title="Job Description" value={requisition?.jd_text} />
      </div>
    </DetailShell>
  );
}

export default SessionDetail;
