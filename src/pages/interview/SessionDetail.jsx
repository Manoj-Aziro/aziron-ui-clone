import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  CalendarClock,
  CalendarPlus,
  CheckCircle,
  ClipboardCheck,
  Copy,
  DownloadCloud,
  ExternalLink,
  Link2,
  Mail,
  MonitorPlay,
  Pencil,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Video,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import interviewApiClient from '@/lib/interviewApiClient';
import { API_ENDPOINTS } from '@/constants';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { buildInterviewIcs, downloadIcs } from './inviteIcs';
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

function openTeamsMeeting(joinUrl) {
  const url = String(joinUrl || '').trim();
  if (!url) return false;
  globalThis.open(url, '_blank', 'noopener,noreferrer');
  return true;
}

function openExternalUrl(url) {
  globalThis.open(url, '_blank', 'noopener,noreferrer');
}

function hasValue(value) {
  return value !== null && value !== undefined;
}

// ISO timestamp → value usable by <input type="datetime-local"> in the browser's zone.
function toLocalInputValue(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatRoomExpiry(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = date.getTime() - Date.now();
  const minutes = Math.max(1, Math.round(Math.abs(diffMs) / 60000));
  const relative = formatRelativeRoomExpiry(minutes);
  return diffMs >= 0
    ? `expires in ${relative} (${date.toLocaleString()})`
    : `expired ${relative} ago (${date.toLocaleString()})`;
}

function formatRelativeRoomExpiry(minutes) {
  if (minutes < 60) {
    return `${minutes} min`;
  }

  if (minutes < 48 * 60) {
    return `${Math.round(minutes / 60)} h`;
  }

  return `${Math.round(minutes / (60 * 24))} d`;
}

function mergeLiveBotUpdate(current, updates) {
  return current ? { ...current, ...updates } : updates;
}

function buildRoomInviteBody({ candidateName, requisitionTitle, roomUrl, when }) {
  const titleSuffix = requisitionTitle ? ` for ${requisitionTitle}` : '';

  return [
    `Hi ${candidateName || 'there'},`,
    '',
    `Your interview${titleSuffix} is scheduled for ${when}.`,
    '',
    'Join your interview room here:',
    roomUrl,
    '',
    'Please use desktop Chrome or Edge and allow webcam + entire-screen sharing.',
  ].join('\n');
}

function buildRoomInviteMailto({ body, recipient, subject }) {
  return `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function renderRoomStatusChip({ roomLinkActive, roomStatus }) {
  if (roomLinkActive) {
    return (
      <Badge className="border-transparent bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
        Active
      </Badge>
    );
  }

  if (roomStatus === 'revoked') {
    return (
      <Badge className="border-transparent bg-red-100 text-red-700 hover:bg-red-100">Revoked</Badge>
    );
  }

  if (roomStatus === 'none') {
    return (
      <Badge variant="secondary" className="text-muted-foreground">
        Not generated
      </Badge>
    );
  }

  return <Badge variant="outline">{formatLabel(roomStatus)}</Badge>;
}

function getCandidateRoomProgress(session, roomStatus) {
  if (
    session.interview_room_question_index === null ||
    session.interview_room_question_index === undefined ||
    !['active', 'invited'].includes(roomStatus)
  ) {
    return '';
  }

  const lastSeen = session.interview_room_last_seen_at
    ? `, last seen ${new Date(session.interview_room_last_seen_at).toLocaleString()}`
    : '';

  return `candidate at question ${Number(session.interview_room_question_index) + 1}${lastSeen}`;
}

function getSessionDetailTitle({ candidate, session }) {
  const roundLabel = session.round ? ` · ${session.round}` : '';
  return `${candidate?.name || 'Candidate'} · ${formatLabel(session.interview_type)}${roundLabel}`;
}

function renderRoomLinkDetails({
  copyRoomLink,
  downloadRoomInvite,
  emailRoomInvite,
  openRoomUrl,
  roomLinkActive,
  roomUrl,
}) {
  if (roomUrl) {
    return (
      <div className="rounded-md border border-dashed p-3">
        <div className="mb-1 text-sm font-medium">Candidate interview room link</div>
        <div className="mb-2 break-all rounded bg-muted px-2 py-1.5 font-mono text-xs">
          {roomUrl}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={copyRoomLink}>
            <Copy className="mr-2 h-4 w-4" /> Copy
          </Button>
          <Button variant="outline" size="sm" onClick={openRoomUrl}>
            <ExternalLink className="mr-2 h-4 w-4" /> Open room
          </Button>
          <Button variant="outline" size="sm" onClick={emailRoomInvite}>
            <Mail className="mr-2 h-4 w-4" /> Email invite
          </Button>
          <Button variant="outline" size="sm" onClick={downloadRoomInvite}>
            <CalendarPlus className="mr-2 h-4 w-4" /> Download invite (.ics)
          </Button>
        </div>
        <p className="mt-2 text-xs font-medium text-amber-700">
          This link is shown only once — copy or send it now. Generating again invalidates it.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          The candidate must use desktop Chrome or Edge and allow webcam + entire-screen sharing
          before the interview can start.
        </p>
      </div>
    );
  }

  if (roomLinkActive) {
    return (
      <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
        An active link exists, but its URL cannot be shown again — only its hash is stored. If the
        candidate lost it, generate a new link (this stops the old one from working).
      </div>
    );
  }

  return (
    <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
      No candidate link yet. Click <span className="font-medium">Generate candidate link</span> to
      mint the candidate’s room link, then copy or send it immediately — it is shown only once.
    </div>
  );
}

function renderSessionActions({
  actioning,
  canEditSchedule,
  completeInterview,
  completeSession,
  evaluations,
  id,
  navigate,
  onOpenReinterview,
  openReschedule,
  session,
  startSession,
}) {
  return (
    <>
      {['completed', 'cancelled'].includes(session.status) && (
        <ActionButton
          loading={actioning === 'reinterview'}
          icon={RefreshCw}
          onClick={onOpenReinterview}
        >
          Re-interview (next round)
        </ActionButton>
      )}
      {session.status === 'scheduled' && (
        <ActionButton
          variant="outline"
          loading={actioning === 'start'}
          icon={Play}
          onClick={startSession}
        >
          Start Session
        </ActionButton>
      )}
      {session.status === 'in_progress' && (
        <ActionButton
          variant="outline"
          icon={MonitorPlay}
          onClick={() => navigate(`/interview/sessions/${id}/monitor`)}
        >
          Monitor live
        </ActionButton>
      )}
      {session.status === 'in_progress' && (
        <ActionButton
          variant="outline"
          loading={actioning === 'complete'}
          icon={CheckCircle}
          onClick={completeSession}
        >
          Complete Session
        </ActionButton>
      )}
      {canEditSchedule && (
        <ActionButton variant="outline" icon={Pencil} onClick={openReschedule}>
          Edit schedule
        </ActionButton>
      )}
      {session.status !== 'cancelled' && (
        <ActionButton
          loading={actioning === 'finish'}
          icon={ClipboardCheck}
          onClick={completeInterview}
        >
          Finish Interview
        </ActionButton>
      )}
      {session.teams_join_url && (
        <Button asChild variant="outline">
          <a href={session.teams_join_url} target="_blank" rel="noreferrer">
            Open Teams
          </a>
        </Button>
      )}
      <Button asChild variant="outline">
        <Link to={`/interview/applications/${session.application_id}`}>Application</Link>
      </Button>
      {evaluations[0] && (
        <Button asChild>
          <Link to={`/interview/scorecards/${evaluations[0].id}`}>Scorecard</Link>
        </Button>
      )}
    </>
  );
}

async function loadSessionDetailData(id) {
  const sessionRes = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.SESSION(id));
  const nextSession = sessionRes.data;
  const [appRes, evalRes] = await Promise.all([
    interviewApiClient.get(API_ENDPOINTS.INTERVIEW.APPLICATION(nextSession.application_id)),
    interviewApiClient.get(API_ENDPOINTS.INTERVIEW.EVALUATIONS),
  ]);
  const liveBotRes = await interviewApiClient
    .get(API_ENDPOINTS.INTERVIEW.SESSION_LIVE_BOT_STATUS(id))
    .catch(() => null);
  const manifestRes = await interviewApiClient
    .get(API_ENDPOINTS.INTERVIEW.SESSION_LIVE_BOT_MANIFEST(id))
    .catch(() => null);
  const app = appRes.data;
  const [candidateRes, requisitionRes] = await Promise.all([
    interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATE(app.candidate_id)),
    interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITION(app.requisition_id)),
  ]);

  return {
    session: nextSession,
    teamsJoinUrl: nextSession.teams_join_url || nextSession.join_url || '',
    candidate: candidateRes.data,
    requisition: requisitionRes.data,
    evaluations: normalizeList(evalRes).filter((evaluation) => evaluation.session_id === id),
    liveBot: liveBotRes?.data || null,
    botManifest: manifestRes?.data || null,
  };
}

function SessionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [candidate, setCandidate] = useState(null);
  const [requisition, setRequisition] = useState(null);
  const [evaluations, setEvaluations] = useState([]);
  const [liveBot, setLiveBot] = useState(null);
  const [botManifest, setBotManifest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState('');
  const [teamsJoinUrl, setTeamsJoinUrl] = useState('');
  const [consentNotes, setConsentNotes] = useState('');
  const [roomUrl, setRoomUrl] = useState('');
  const [roomLinkMeta, setRoomLinkMeta] = useState(null);
  const [rotateConfirmOpen, setRotateConfirmOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleForm, setRescheduleForm] = useState({
    scheduled_at: '',
    duration_minutes: '',
    timezone: '',
    notes: '',
  });
  const [reinterviewOpen, setReinterviewOpen] = useState(false);
  const [reinterviewForm, setReinterviewForm] = useState({
    round: '',
    interview_type: 'technical',
    scheduled_at: '',
  });
  const fileInputRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await loadSessionDetailData(id);
      setSession(data.session);
      setTeamsJoinUrl(data.teamsJoinUrl);
      setCandidate(data.candidate);
      setRequisition(data.requisition);
      setEvaluations(data.evaluations);
      setLiveBot(data.liveBot);
      setBotManifest(data.botManifest);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load session'));
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const startSession = async () => {
    const meetingOpened = openTeamsMeeting(
      session?.teams_join_url || session?.join_url || teamsJoinUrl
    );
    setActioning('start');
    try {
      const res = await interviewApiClient.put(API_ENDPOINTS.INTERVIEW.SESSION_START(id));
      const joinUrl =
        res.data?.teams_join_url || res.data?.join_url || session?.teams_join_url || teamsJoinUrl;
      if (!meetingOpened && !openTeamsMeeting(joinUrl)) {
        toast.info('Session started. No Teams join URL is stored yet.');
      } else {
        toast.success('Session started and Teams opened');
      }
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to start session'));
    } finally {
      setActioning('');
    }
  };

  const completeSession = async () => {
    setActioning('complete');
    try {
      await interviewApiClient.put(API_ENDPOINTS.INTERVIEW.SESSION_COMPLETE(id));
      toast.success('Session completed');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to complete session'));
    } finally {
      setActioning('');
    }
  };

  const completeInterview = async () => {
    setActioning('finish');
    try {
      const res = await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.SESSION_COMPLETE_INTERVIEW(id),
        {}
      );
      const status = res.data?.status;
      if (status === 'scorecard_ready') {
        toast.success('Interview completed and scorecard generated');
      } else {
        toast.info(res.data?.message || formatLabel(status));
      }
      await load();
      if (res.data?.evaluation?.id) {
        navigate(`/interview/scorecards/${res.data.evaluation.id}`);
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to complete interview workflow'));
    } finally {
      setActioning('');
    }
  };

  const scheduleTeams = async () => {
    setActioning('teams');
    try {
      const res = await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.SESSION_SCHEDULE_TEAMS(id),
        {
          join_url: teamsJoinUrl,
        }
      );
      const status = res.data?.teams_status || res.data?.status;
      if (res.data?.interview_room_url) {
        setRoomUrl(res.data.interview_room_url);
      }
      if (res.data?.room_link_rotated) {
        toast.warning(
          'A new candidate room link was generated — links you shared earlier no longer work.'
        );
      }
      if (
        res.status === 202 ||
        (status && !['graph_created', 'manual_setup_required'].includes(status))
      ) {
        toast.info(
          apiErrorMessage({ response: { data: res.data } }, 'Teams scheduling needs configuration')
        );
      } else {
        toast.success(
          status === 'graph_created' ? 'Teams calendar invite sent' : 'Teams meeting updated'
        );
      }
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update Teams meeting'));
    } finally {
      setActioning('');
    }
  };

  const generateRoomLink = async (rotate = false) => {
    setActioning('room-link');
    try {
      const res = await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.SESSION_ROOM_LINK(id),
        rotate ? { rotate: true } : {}
      );
      setRoomUrl(res.data?.interview_room_url || '');
      setRoomLinkMeta({
        expiresAt: res.data?.interview_room_expires_at || null,
        rotated: Boolean(res.data?.rotated),
      });
      setRotateConfirmOpen(false);
      if (rotate || res.data?.rotated) {
        toast.warning(
          'New candidate link generated — links you shared earlier no longer work. Copy or send the new one now.'
        );
      } else {
        toast.success('Candidate room link generated — copy or send it now.');
      }
      await load();
    } catch (error) {
      if (error?.response?.status === 409 && error?.response?.data?.interview_room_link_active) {
        setRotateConfirmOpen(true);
      } else {
        toast.error(apiErrorMessage(error, 'Failed to generate candidate link'));
      }
    } finally {
      setActioning('');
    }
  };

  const sendInviteEmail = async () => {
    setActioning('send-invite');
    try {
      const res = await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.SESSION_SEND_INVITE(id),
        {}
      );
      setRoomUrl(res.data?.interview_room_url || '');
      setRoomLinkMeta({
        expiresAt: res.data?.interview_room_expires_at || null,
        rotated: Boolean(res.data?.rotated),
      });
      const email = res.data?.email || {};
      if (email.status === 'sent') {
        const note = email.redirected
          ? ` (dev override → ${email.recipient}; real candidate not emailed)`
          : ` to ${email.recipient}`;
        toast.success(`Invite email sent${note}.`);
      } else if (email.status === 'not_configured') {
        toast.warning(
          'Link generated, but email is not configured on this environment (set the mail gateway). Copy the link and share it manually.'
        );
      } else {
        toast.error(
          apiErrorMessage(
            { response: { data: { error: email.error } } },
            'Link generated but the invite email could not be sent.'
          )
        );
      }
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to send the candidate invite'));
    } finally {
      setActioning('');
    }
  };

  const submitReinterview = async () => {
    setActioning('reinterview');
    try {
      const body = { interview_type: reinterviewForm.interview_type };
      if (reinterviewForm.round.trim()) body.round = reinterviewForm.round.trim();
      if (reinterviewForm.scheduled_at) {
        body.scheduled_at = new Date(reinterviewForm.scheduled_at).toISOString();
      }
      const res = await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.SESSION_REINTERVIEW(id),
        body
      );
      setReinterviewOpen(false);
      const newId = res.data?.id;
      const roundLabel = res.data?.round || `round ${res.data?.round_index || ''}`;
      toast.success(`Next round created (${roundLabel}). Generate the candidate link for it.`);
      if (newId) navigate(`/interview/sessions/${newId}`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to create the next interview round'));
    } finally {
      setActioning('');
    }
  };

  const revokeRoomLink = async () => {
    setActioning('room-revoke');
    try {
      await interviewApiClient.delete(API_ENDPOINTS.INTERVIEW.SESSION_ROOM_LINK(id));
      setRoomUrl('');
      setRoomLinkMeta(null);
      toast.success('Candidate room link revoked');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to revoke candidate link'));
    } finally {
      setActioning('');
    }
  };

  const copyRoomLink = async () => {
    try {
      await navigator.clipboard?.writeText(roomUrl);
      toast.success('Candidate room link copied');
    } catch {
      toast.error('Could not copy — select the link text and copy it manually.');
    }
  };

  const emailRoomInvite = () => {
    if (!roomUrl) return;
    const requisitionTitle = requisition?.title;
    const subject = `Your Aziron interview — ${requisitionTitle || 'Interview'}`;
    const when = session?.scheduled_at
      ? new Date(session.scheduled_at).toLocaleString()
      : 'to be confirmed';
    const body = buildRoomInviteBody({
      candidateName: candidate?.name,
      requisitionTitle,
      roomUrl,
      when,
    });
    // Dev/test stacks set TA_INVITE_EMAIL_OVERRIDE so candidate emails never
    // leave the team — the backend exposes it on the session when active.
    const recipient = session?.invite_email_override || candidate?.email || '';
    globalThis.location.assign(buildRoomInviteMailto({ body, recipient, subject }));
  };

  const downloadRoomInvite = () => {
    if (!roomUrl) return;
    const ics = buildInterviewIcs({
      sessionId: id,
      summary: `Aziron interview — ${requisition?.title || 'Interview'}`,
      description: `Join your AI interview room:\n${roomUrl}\n\nUse desktop Chrome or Edge and allow webcam + entire-screen sharing.`,
      startIso: session?.scheduled_at,
      durationMinutes: session?.duration_minutes,
      url: roomUrl,
    });
    downloadIcs(`aziron-interview-${id}.ics`, ics);
    toast.success('Invite (.ics) downloaded');
  };

  const openReschedule = () => {
    setRescheduleForm({
      scheduled_at: toLocalInputValue(session?.scheduled_at),
      duration_minutes: hasValue(session?.duration_minutes) ? String(session.duration_minutes) : '',
      timezone: session?.timezone || '',
      notes: session?.notes || '',
    });
    setRescheduleOpen(true);
  };

  const saveReschedule = async () => {
    const payload = {};
    const originalScheduled = toLocalInputValue(session?.scheduled_at);
    if (rescheduleForm.scheduled_at && rescheduleForm.scheduled_at !== originalScheduled) {
      payload.scheduled_at = new Date(rescheduleForm.scheduled_at).toISOString();
    }
    const originalDuration = hasValue(session?.duration_minutes)
      ? String(session.duration_minutes)
      : '';
    if (
      rescheduleForm.duration_minutes !== '' &&
      rescheduleForm.duration_minutes !== originalDuration
    ) {
      payload.duration_minutes = Number(rescheduleForm.duration_minutes);
    }
    if (
      rescheduleForm.timezone.trim() &&
      rescheduleForm.timezone.trim() !== (session?.timezone || '')
    ) {
      payload.timezone = rescheduleForm.timezone.trim();
    }
    if (rescheduleForm.notes !== (session?.notes || '')) {
      payload.notes = rescheduleForm.notes;
    }
    if (Object.keys(payload).length === 0) {
      toast.info('No changes to save');
      setRescheduleOpen(false);
      return;
    }
    setActioning('reschedule');
    try {
      await interviewApiClient.put(API_ENDPOINTS.INTERVIEW.SESSION(id), payload);
      toast.success('Schedule updated');
      setRescheduleOpen(false);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update schedule'));
    } finally {
      setActioning('');
    }
  };

  const refreshLiveBot = async () => {
    setActioning('bot-status');
    try {
      const res = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.SESSION_LIVE_BOT_STATUS(id));
      setLiveBot(res.data);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load live bot status'));
    } finally {
      setActioning('');
    }
  };

  const loadBotManifest = async () => {
    setActioning('bot-manifest');
    try {
      const res = await interviewApiClient.get(
        API_ENDPOINTS.INTERVIEW.SESSION_LIVE_BOT_MANIFEST(id)
      );
      setBotManifest(res.data);
      toast.success('Live bot script loaded');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load live bot script'));
    } finally {
      setActioning('');
    }
  };

  const validateLiveBot = async () => {
    setActioning('bot-validate');
    try {
      const res = await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.SESSION_LIVE_BOT_VALIDATE(id),
        {}
      );
      setLiveBot((current) =>
        mergeLiveBotUpdate(current, {
          validation: res.data,
          status: res.data?.status || current?.status,
        })
      );
      toast.success('Live bot validation passed');
      await refreshLiveBot();
    } catch (error) {
      const validation = error?.response?.data;
      if (validation?.checks) {
        setLiveBot((current) =>
          mergeLiveBotUpdate(current, {
            validation,
            status: validation.status || current?.status,
          })
        );
      }
      toast.error(apiErrorMessage(error, 'Live bot validation failed'));
    } finally {
      setActioning('');
    }
  };

  const joinLiveBot = async () => {
    setActioning('bot-join');
    try {
      const res = await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.SESSION_LIVE_BOT_JOIN(id),
        {}
      );
      if (res.data?.status === 'joined') {
        toast.success('Live bot joined the Teams meeting');
      } else {
        toast.info(formatLabel(res.data?.status));
      }
      await refreshLiveBot();
    } catch (error) {
      const validation = error?.response?.data;
      if (validation?.checks) {
        setLiveBot((current) =>
          mergeLiveBotUpdate(current, {
            validation,
            status: validation.status || current?.status,
          })
        );
      }
      toast.error(apiErrorMessage(error, 'Failed to join live bot'));
    } finally {
      setActioning('');
    }
  };

  const leaveLiveBot = async () => {
    setActioning('bot-leave');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.SESSION_LIVE_BOT_LEAVE(id), {});
      toast.success('Live bot left the meeting');
      await refreshLiveBot();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to leave live bot'));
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
      await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.SESSION_TRANSCRIPT_UPLOAD(id),
        formData,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
        }
      );
      toast.success('Transcript uploaded');
      await load();
    } catch (error) {
      toast.error(
        apiErrorMessage(error, 'Failed to upload transcript. Confirm candidate consent is granted.')
      );
    } finally {
      setActioning('');
    }
  };

  const fetchTranscript = async () => {
    setActioning('fetch');
    try {
      const res = await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.SESSION_TRANSCRIPT_FETCH(id),
        {}
      );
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
      const res = await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.SESSION_GENERATE_EVALUATION(id)
      );
      toast.success('Scorecard generated');
      await load();
      if (res.data?.id) {
        navigate(`/interview/scorecards/${res.data.id}`);
      }
    } catch (error) {
      toast.error(
        apiErrorMessage(error, 'Failed to generate scorecard. Transcript and consent are required.')
      );
    } finally {
      setActioning('');
    }
  };

  if (loading) return <LoadingDetail rows={8} />;
  if (!session) return <EmptyDetail title="Session not found" />;

  const botChecks = liveBot?.validation?.checks || liveBot?.checks || [];
  const botEvents = Array.isArray(liveBot?.events) ? liveBot.events : [];
  const latestJoin = botEvents.find(
    (event) => event.action === 'join' && event.status === 'joined' && event.graph_call_id
  );
  const latestLeave = botEvents.find(
    (event) => event.action === 'leave' && event.status === 'left'
  );
  const botJoined =
    liveBot?.status === 'joined' ||
    Boolean(
      latestJoin &&
      (!latestLeave || new Date(latestJoin.created_at) > new Date(latestLeave.created_at))
    );
  const botEnabled = Boolean(liveBot?.enabled);
  const botTranscriptSegments = Number(liveBot?.transcript_segments || 0);
  const botQuestions = Array.isArray(botManifest?.questions) ? botManifest.questions : [];

  const roomStatus = session.interview_room_status || 'none';
  const roomLinkActive = Boolean(session.interview_room_link_active);
  const roomExpiresAt = session.interview_room_expires_at || roomLinkMeta?.expiresAt || null;
  const roomExpiry = formatRoomExpiry(roomExpiresAt);
  const roomStatusChip = renderRoomStatusChip({ roomLinkActive, roomStatus });
  const candidateRoomProgress = getCandidateRoomProgress(session, roomStatus);
  const canEditSchedule = !['completed', 'cancelled'].includes(session.status);
  const openReinterviewDialog = () => {
    setReinterviewForm({
      round: '',
      interview_type: session.interview_type || 'technical',
      scheduled_at: '',
    });
    setReinterviewOpen(true);
  };

  return (
    <DetailShell
      backTo="/interview/sessions"
      backLabel="Sessions"
      title={getSessionDetailTitle({ candidate, session })}
      subtitle={requisition?.title}
      icon={CalendarClock}
      actions={renderSessionActions({
        actioning,
        canEditSchedule,
        completeInterview,
        completeSession,
        evaluations,
        id,
        navigate,
        onOpenReinterview: openReinterviewDialog,
        openReschedule,
        session,
        startSession,
      })}
    >
      <InfoGrid
        items={[
          { label: 'Status', value: formatLabel(session.status) },
          {
            label: 'Scheduled',
            value: session.scheduled_at
              ? new Date(session.scheduled_at).toLocaleString()
              : 'Not scheduled',
          },
          { label: 'Consent', value: formatLabel(session.consent_status) },
          { label: 'Transcript', value: formatLabel(session.transcript_status) },
          { label: 'Teams', value: session.teams_join_url ? 'Ready' : 'Not scheduled' },
          {
            label: 'Live bot',
            value: `${botEnabled ? 'Enabled' : 'Disabled'} · ${formatLabel(liveBot?.status)} · ${botTranscriptSegments} transcript segments`,
          },
        ]}
      />

      <Card hoverable={false} className="rounded-lg border-indigo-200">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-indigo-500" /> Candidate Room Link
              </CardTitle>
              <CardDescription>
                The candidate joins a browser room to share their webcam + full screen and be
                interviewed by the AI. For security, the room URL is shown only once after
                generating it — only its hash is stored.
              </CardDescription>
            </div>
            <Badge variant={botQuestions.length ? 'default' : 'outline'}>
              {botQuestions.length} {botQuestions.length === 1 ? 'question' : 'questions'} ready
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {roomStatusChip}
            {roomExpiry && <span className="text-muted-foreground">{roomExpiry}</span>}
            {candidateRoomProgress && (
              <span className="text-muted-foreground">· {candidateRoomProgress}</span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <ActionButton
              loading={actioning === 'room-link'}
              icon={Link2}
              onClick={() => generateRoomLink(false)}
            >
              Generate candidate link
            </ActionButton>
            <ActionButton
              loading={actioning === 'send-invite'}
              icon={Mail}
              onClick={sendInviteEmail}
            >
              Generate &amp; email invite
            </ActionButton>
            {roomLinkActive && (
              <ActionButton
                variant="destructive"
                loading={actioning === 'room-revoke'}
                icon={Trash2}
                onClick={revokeRoomLink}
              >
                Revoke link
              </ActionButton>
            )}
            <ActionButton
              variant="outline"
              loading={actioning === 'teams'}
              icon={Video}
              onClick={scheduleTeams}
            >
              Also send Teams calendar invite
            </ActionButton>
          </div>
          {session?.invite_email_override ? (
            <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300">
              Dev/test override active — every invite (calendar + email) is redirected to{' '}
              <span className="font-mono">{session.invite_email_override}</span>; real candidates
              will not receive emails from this environment.
            </div>
          ) : null}
          {renderRoomLinkDetails({
            copyRoomLink,
            downloadRoomInvite,
            emailRoomInvite,
            openRoomUrl: () => openExternalUrl(roomUrl),
            roomLinkActive,
            roomUrl,
          })}
          {botQuestions.length > 0 && (
            <div className="rounded-md border p-3">
              <div className="mb-2 text-sm font-medium">
                Interview script · {botQuestions.length}{' '}
                {botQuestions.length === 1 ? 'question' : 'questions'}
              </div>
              <div className="grid gap-2">
                {botQuestions.slice(0, 3).map((question) => (
                  <div
                    key={`${question.index}-${question.question}`}
                    className="rounded-md bg-muted/50 p-2 text-sm"
                  >
                    <Badge variant="secondary" className="mr-2 align-middle">
                      {formatLabel(question.section)}
                    </Badge>
                    {question.question}
                  </div>
                ))}
                {botQuestions.length > 3 && (
                  <div className="text-xs text-muted-foreground">
                    +{botQuestions.length - 3} more in the interview script.
                  </div>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card hoverable={false} className="rounded-lg">
          <CardHeader>
            <CardTitle>Teams Meeting</CardTitle>
            <CardDescription>
              Graph scheduling is used when configured; manual join URL remains available.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              value={teamsJoinUrl}
              onChange={(event) => setTeamsJoinUrl(event.target.value)}
              placeholder="https://teams.microsoft.com/l/meetup-join/..."
            />
            <div className="flex flex-wrap gap-2">
              <ActionButton loading={actioning === 'teams'} icon={Video} onClick={scheduleTeams}>
                Schedule / Update Teams
              </ActionButton>
              {session.teams_join_url && (
                <Button asChild variant="outline">
                  <a href={session.teams_join_url} target="_blank" rel="noreferrer">
                    Open Meeting
                  </a>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card hoverable={false} className="rounded-lg">
          <CardHeader>
            <CardTitle>Consent</CardTitle>
            <CardDescription>
              Consent must be granted before transcript or scorecard processing.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              value={consentNotes}
              onChange={(event) => setConsentNotes(event.target.value)}
              placeholder="Consent method, timestamp, or reference..."
            />
            <ActionButton
              className="w-full"
              loading={actioning === 'consent'}
              icon={ShieldCheck}
              onClick={captureConsent}
            >
              Capture Consent
            </ActionButton>
          </CardContent>
        </Card>
      </div>

      <details className="rounded-lg border">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-muted-foreground">
          Legacy Teams calling-bot (advanced — not required for the AI prescreen room above)
        </summary>
        <Card hoverable={false} className="rounded-lg border-0">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Live Teams Bot</CardTitle>
                <CardDescription>
                  Optional Graph communications calling-bot. The automated prescreen now runs in the
                  candidate browser room above; this panel is only for the legacy Teams-call path.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant={botEnabled ? 'default' : 'secondary'}>
                  {botEnabled ? 'Enabled' : 'Disabled'}
                </Badge>
                <Badge variant={botJoined ? 'default' : 'outline'}>
                  {formatLabel(liveBot?.status)}
                </Badge>
                <Badge variant={botTranscriptSegments > 0 ? 'default' : 'outline'}>
                  {botTranscriptSegments} transcript segments
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <ActionButton
                variant="outline"
                loading={actioning === 'bot-status'}
                icon={RefreshCw}
                onClick={refreshLiveBot}
              >
                Refresh
              </ActionButton>
              <ActionButton
                variant="outline"
                loading={actioning === 'bot-manifest'}
                icon={ClipboardCheck}
                onClick={loadBotManifest}
              >
                Load Script
              </ActionButton>
              <ActionButton
                variant="outline"
                loading={actioning === 'bot-validate'}
                icon={ShieldCheck}
                onClick={validateLiveBot}
              >
                Validate Bot
              </ActionButton>
              <ActionButton
                loading={actioning === 'bot-join'}
                icon={Bot}
                onClick={joinLiveBot}
                disabled={!botEnabled || session.consent_status !== 'granted' || botJoined}
              >
                Join Bot
              </ActionButton>
              <ActionButton
                variant="outline"
                loading={actioning === 'bot-leave'}
                icon={XCircle}
                onClick={leaveLiveBot}
                disabled={!botEnabled || !botJoined}
              >
                Leave Bot
              </ActionButton>
            </div>

            {botChecks.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {botChecks.map((check) => (
                  <div key={check.capability} className="rounded-md border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{formatLabel(check.capability)}</span>
                      <Badge variant={check.status === 'ok' ? 'default' : 'secondary'}>
                        {formatLabel(check.status)}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{check.message}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium">Bot Interview Script</div>
                  <div className="text-xs text-muted-foreground">
                    {botManifest
                      ? `${botQuestions.length} questions · ${formatLabel(botManifest.status)}`
                      : 'Not loaded'}
                  </div>
                </div>
                {botManifest?.manifest_path && (
                  <Badge variant="outline" className="max-w-full break-all">
                    {botManifest.manifest_path}
                  </Badge>
                )}
              </div>
              {botQuestions.length > 0 ? (
                <div className="mt-3 grid gap-2">
                  {botQuestions.slice(0, 6).map((question) => (
                    <div
                      key={`${question.index}-${question.question}`}
                      className="rounded-md bg-muted/50 p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">{question.index}</Badge>
                        <Badge variant="secondary">{formatLabel(question.section)}</Badge>
                      </div>
                      <p className="mt-2 break-words text-sm font-medium leading-6">
                        {question.question}
                      </p>
                      {Array.isArray(question.followups) && question.followups.length > 0 && (
                        <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">
                          Follow-ups: {question.followups.slice(0, 3).join(' · ')}
                        </p>
                      )}
                    </div>
                  ))}
                  {botQuestions.length > 6 && (
                    <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                      {botQuestions.length - 6} more questions in the manifest.
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-3 rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                  No bot script is available for this session yet.
                </div>
              )}
            </div>

            {botEvents.length > 0 ? (
              <div className="space-y-2">
                {botEvents.slice(0, 3).map((event) => (
                  <div
                    key={event.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
                  >
                    <div className="font-medium">{formatLabel(event.action)}</div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Badge variant={event.status === 'joined' ? 'default' : 'outline'}>
                        {formatLabel(event.status)}
                      </Badge>
                      <span>
                        {event.created_at ? new Date(event.created_at).toLocaleString() : ''}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                No live bot events recorded.
              </div>
            )}
          </CardContent>
        </Card>
      </details>

      <Card hoverable={false} className="rounded-lg">
        <CardHeader>
          <CardTitle>Transcript And Scorecard</CardTitle>
          <CardDescription>
            Only transcript text segments are stored; raw meeting recordings are not stored.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.vtt,.srt"
            className="hidden"
            onChange={uploadTranscript}
          />
          <ActionButton
            variant="outline"
            loading={actioning === 'upload'}
            icon={UploadCloud}
            onClick={() => fileInputRef.current?.click()}
            disabled={session.consent_status !== 'granted'}
          >
            Upload Transcript
          </ActionButton>
          <ActionButton
            variant="outline"
            loading={actioning === 'fetch'}
            icon={DownloadCloud}
            onClick={fetchTranscript}
            disabled={session.consent_status !== 'granted'}
          >
            Fetch From Teams
          </ActionButton>
          <ActionButton
            loading={actioning === 'scorecard'}
            icon={ClipboardCheck}
            onClick={generateScorecard}
            disabled={
              session.consent_status !== 'granted' || session.transcript_status !== 'available'
            }
          >
            Generate Scorecard
          </ActionButton>
          <ActionButton
            loading={actioning === 'finish'}
            icon={CheckCircle}
            onClick={completeInterview}
            disabled={session.status === 'cancelled'}
          >
            Complete Interview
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
              <div className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
                No participants were stored.
              </div>
            ) : (
              session.participants.map((participant) => (
                <div
                  key={participant.id || participant.email}
                  className="flex items-center justify-between rounded-md border p-3"
                >
                  <div>
                    <div className="font-medium">
                      {participant.display_name || participant.email || participant.user_id}
                    </div>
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

      <ConfirmDialog
        open={rotateConfirmOpen}
        onClose={() => setRotateConfirmOpen(false)}
        onConfirm={() => generateRoomLink(true)}
        loading={actioning === 'room-link'}
        title="Replace the active candidate link?"
        description="An active link exists — generating a new one stops the old link from working. Rotate?"
        confirmText="Rotate link"
      />

      <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit schedule</DialogTitle>
            <DialogDescription>
              Reschedule or edit this session. Only the fields you change are saved.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="reschedule-scheduled-at">Scheduled at</Label>
              <Input
                id="reschedule-scheduled-at"
                type="datetime-local"
                value={rescheduleForm.scheduled_at}
                onChange={(event) =>
                  setRescheduleForm((form) => ({ ...form, scheduled_at: event.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reschedule-duration">Duration (minutes)</Label>
              <Input
                id="reschedule-duration"
                type="number"
                min={5}
                max={480}
                value={rescheduleForm.duration_minutes}
                onChange={(event) =>
                  setRescheduleForm((form) => ({ ...form, duration_minutes: event.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reschedule-timezone">Timezone (IANA)</Label>
              <Input
                id="reschedule-timezone"
                placeholder="Asia/Kolkata"
                value={rescheduleForm.timezone}
                onChange={(event) =>
                  setRescheduleForm((form) => ({ ...form, timezone: event.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reschedule-notes">Notes</Label>
              <Textarea
                id="reschedule-notes"
                value={rescheduleForm.notes}
                onChange={(event) =>
                  setRescheduleForm((form) => ({ ...form, notes: event.target.value }))
                }
                placeholder="Optional notes..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setRescheduleOpen(false)}>
              Cancel
            </Button>
            <ActionButton loading={actioning === 'reschedule'} onClick={saveReschedule}>
              Save changes
            </ActionButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reinterviewOpen} onOpenChange={setReinterviewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Re-interview — next round</DialogTitle>
            <DialogDescription>
              Create a new interview round for {candidate?.name || 'this candidate'}. The previous
              round keeps its own transcript and scorecard; this new round gets its own link, plan,
              and evaluation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="ri-round">Round / level</Label>
              <Input
                id="ri-round"
                value={reinterviewForm.round}
                onChange={(e) => setReinterviewForm((f) => ({ ...f, round: e.target.value }))}
                placeholder="e.g. L2, L3, Managerial, Advanced (auto if blank)"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ri-type">Interview type / perspective</Label>
              <select
                id="ri-type"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                value={reinterviewForm.interview_type}
                onChange={(e) =>
                  setReinterviewForm((f) => ({ ...f, interview_type: e.target.value }))
                }
              >
                <option value="technical">Technical</option>
                <option value="system_design">System design</option>
                <option value="behavioral">Behavioral</option>
                <option value="cultural_fit">Cultural fit</option>
                <option value="managerial">Managerial</option>
                <option value="hr">HR</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ri-when">Scheduled time (optional)</Label>
              <Input
                id="ri-when"
                type="datetime-local"
                value={reinterviewForm.scheduled_at}
                onChange={(e) =>
                  setReinterviewForm((f) => ({ ...f, scheduled_at: e.target.value }))
                }
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Generate an AI interview plan for the new round (Application → Plan Builder) so the
              questions match this level and perspective.
            </p>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setReinterviewOpen(false)}>
              Cancel
            </Button>
            <ActionButton loading={actioning === 'reinterview'} onClick={submitReinterview}>
              Create next round
            </ActionButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DetailShell>
  );
}

export default SessionDetail;
