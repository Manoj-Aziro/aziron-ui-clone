import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import ChatPanel from '@/components/canvas/ChatPanel';
import PreviewPane from '@/components/canvas/PreviewPane';
import { canvasPreviewUrl } from '@/services/canvasApiService';
import { HOST_STATUS, GENERATION_STATUS } from '@/constants/canvas-constants';
import {
  fetchProject,
  fetchMessages,
  fetchFiles,
  sendMessage,
  appendUserMessage,
  setPreviewMode,
  setDeviceSize,
  selectFile,
  fetchFileContent,
  hostProject,
  pollHost,
  publishProject,
  clearCurrentProject,
} from '@/redux/slices/canvasSlice';

const parseSpec = (spec) => {
  if (!spec) return null;
  if (typeof spec === 'string') {
    try {
      return JSON.parse(spec);
    } catch {
      return null;
    }
  }
  return spec;
};

export default function CanvasBuilder() {
  const { projectId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const {
    currentProject,
    messages,
    files,
    generationStatus,
    sending,
    previewMode,
    deviceSize,
    hosting,
    publishing,
    selectedFilePath,
    selectedFileContent,
    filesError,
    publishedUrl,
  } = useSelector((s) => s.canvas);

  // Resolved preview URL (async because it requires a fresh JWT).
  const [resolvedPreviewUrl, setResolvedPreviewUrl] = useState(null);

  useEffect(() => {
    if (projectId) {
      dispatch(fetchProject(projectId));
      dispatch(fetchMessages(projectId));
      dispatch(fetchFiles(projectId));
    }
    return () => dispatch(clearCurrentProject());
  }, [dispatch, projectId]);

  // ── Resolve authenticated preview URL whenever the underlying path changes ──
  useEffect(() => {
    const previewPath = currentProject?.preview_url;
    let cancelled = false;
    // Always run the promise (resolves to null when path is empty).
    canvasPreviewUrl(previewPath || null).then((url) => {
      if (!cancelled) setResolvedPreviewUrl(url || null);
    });
    return () => {
      cancelled = true;
    };
  }, [currentProject?.preview_url]);

  // ── Poll project status while generation is running ──────────────────────
  // Generation is async on the backend; the UI polls until status=ready/error.
  useEffect(() => {
    if (generationStatus !== GENERATION_STATUS.GENERATING) return undefined;
    const timer = window.setInterval(() => {
      dispatch(fetchProject(projectId));
    }, 3000);
    return () => window.clearInterval(timer);
  }, [dispatch, generationStatus, projectId]);

  // When generation transitions from GENERATING → ready/error, refresh messages + files.
  const prevGenStatusRef = useRef(generationStatus);
  useEffect(() => {
    const prev = prevGenStatusRef.current;
    prevGenStatusRef.current = generationStatus;
    if (
      prev === GENERATION_STATUS.GENERATING &&
      generationStatus !== GENERATION_STATUS.GENERATING
    ) {
      dispatch(fetchMessages(projectId));
      dispatch(fetchFiles(projectId));
    }
  }, [dispatch, generationStatus, projectId]);

  // ── Poll host status while pod is provisioning or building ───────────────
  const hostStatus = currentProject?.host_status || HOST_STATUS.NONE;
  useEffect(() => {
    if (hostStatus !== HOST_STATUS.PROVISIONING && hostStatus !== HOST_STATUS.BUILDING) {
      return undefined;
    }
    const timer = window.setInterval(() => dispatch(pollHost(projectId)), 4000);
    return () => window.clearInterval(timer);
  }, [dispatch, hostStatus, projectId]);

  const spec = useMemo(() => parseSpec(currentProject?.spec), [currentProject?.spec]);

  const handleSend = (text) => {
    dispatch(appendUserMessage(text));
    dispatch(sendMessage({ id: projectId, prompt: text }));
  };

  const handleHost = async () => {
    try {
      await dispatch(hostProject(projectId)).unwrap();
      toast.info('Sandbox provisioning — the live preview will appear once the app is ready.');
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Failed to host dashboard');
    }
  };

  const handlePublish = async () => {
    try {
      const res = await dispatch(publishProject(projectId)).unwrap();
      const url = res.published_url || publishedUrl;
      toast.success(url ? `Published at ${url}` : 'Dashboard published!');
    } catch (err) {
      toast.error(typeof err === 'string' ? err : 'Failed to publish');
    }
  };

  const handleSelectFile = (path) => {
    dispatch(selectFile(path));
    dispatch(fetchFileContent({ id: projectId, path }));
  };

  const previewUrlPath = currentProject?.preview_url;
  const ideUrl = previewUrlPath
    ? `/api/v1/pulse/workspaces/${previewUrlPath.split('/')[2] || ''}/ide/`
    : null;

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      <div className="flex items-center gap-3 border-b px-4 py-2">
        <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => navigate('/canvas')}>
          <ArrowLeft className="h-4 w-4" /> Dashboards
        </Button>
        <div className="h-4 w-px bg-border" />
        <h1 className="truncate text-sm font-semibold">{currentProject?.name || 'Loading…'}</h1>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="w-[380px] shrink-0">
          <ChatPanel
            messages={messages}
            generationStatus={generationStatus}
            sending={sending}
            onSend={handleSend}
          />
        </div>
        <div className="min-w-0 flex-1">
          <PreviewPane
            spec={spec}
            files={files}
            filesError={filesError}
            previewMode={previewMode}
            deviceSize={deviceSize}
            hostStatus={hostStatus}
            previewUrl={resolvedPreviewUrl}
            publishedUrl={publishedUrl}
            hosting={hosting}
            publishing={publishing}
            selectedFilePath={selectedFilePath}
            selectedFileContent={selectedFileContent}
            ideUrl={ideUrl}
            onPreviewMode={(m) => dispatch(setPreviewMode(m))}
            onDeviceSize={(d) => dispatch(setDeviceSize(d))}
            onHost={handleHost}
            onPublish={handlePublish}
            onSelectFile={handleSelectFile}
          />
        </div>
      </div>
    </div>
  );
}
