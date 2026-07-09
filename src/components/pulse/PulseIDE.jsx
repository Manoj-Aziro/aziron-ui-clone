import { useState, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { getPulseMessenger, MESSAGE_TYPES } from '@/services/pulseMessenger';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { getBackendBaseUrl } from '@/lib/backendUrl';
import { AlertCircle, RefreshCw, Info } from 'lucide-react';

/**
 * PulseIDE Component
 * Embeds the Pulse vscode.dev + FusionX workspace in an iframe with bidirectional communication
 *
 * Authentication: Uses the Aziron JWT as a workspace-bound token
 * The JWT token is passed to the pod during provisioning and set as PASSWORD env var
 *
 * @param {Object} props
 * @param {string} props.pulseId - Unique pulse/pod identifier
 * @param {Function} props.onFileOpened - Callback when file is opened in VS Code
 * @param {Function} props.onError - Callback when error occurs
 */
export function PulseIDE({
  pulseId,
  workspacePath: workspacePathProp,
  label,
  reviewCommentsPayload,
  onFileOpened,
  onError,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeFile, setActiveFile] = useState(null);
  const [diagnosticCount, setDiagnosticCount] = useState({ errors: 0, warnings: 0 });
  const [showPasswordInfo, setShowPasswordInfo] = useState(true);
  const [messengerReady, setMessengerReady] = useState(false);

  const iframeRef = useRef(null);
  const messengerRef = useRef(null);
  const unsubscribersRef = useRef([]);
  const { token } = useAuth(); // Get JWT token from auth context

  // Build iframe URL through the Aziron app proxy with JWT token. workspacePathProp lets the caller
  // target the warm-pool session IDE (/api/v1/pulse/sessions/{id}/ide/) which has no pulse_id.
  const idLabel = label || pulseId || 'session';
  const ready = Boolean(pulseId || workspacePathProp);
  const pulseBaseUrl = getBackendBaseUrl().replace(/\/+$/, '');
  const workspacePath =
    workspacePathProp || `/api/v1/pulse/workspaces/${encodeURIComponent(pulseId)}/ide/`;
  const iframeUrl = token
    ? `${pulseBaseUrl}${workspacePath}?token=${encodeURIComponent(token)}`
    : `${pulseBaseUrl}${workspacePath}`;
  const pulseOrigin = (() => {
    try {
      return new URL(pulseBaseUrl).origin;
    } catch {
      return pulseBaseUrl;
    }
  })();

  const resolvedError = error || (!ready ? 'No workspace available' : null);

  // Auto-dismiss password info after 10 seconds
  useEffect(() => {
    if (showPasswordInfo) {
      const timer = setTimeout(() => {
        setShowPasswordInfo(false);
      }, 10000);
      return () => clearTimeout(timer);
    }
  }, [showPasswordInfo]);

  useEffect(() => {
    if (!ready) {
      return;
    }

    const iframeLoadTimeout = setTimeout(() => {
      setError('VS Code failed to load (timeout)');
      setLoading(false);
    }, 30000);

    // Initialize messenger when iframe loads
    const handleIframeLoad = () => {
      clearTimeout(iframeLoadTimeout);

      try {
        // Get messenger instance
        const messenger = getPulseMessenger();
        messengerRef.current = messenger;

        // postMessage targetOrigin must be a normalized origin, not a full URL with path.
        messenger.init(iframeRef.current, pulseOrigin);

        // Subscribe to VS Code events
        const unsubscribers = [];

        // File opened event
        unsubscribers.push(
          messenger.on(MESSAGE_TYPES.FILE_OPENED, (payload) => {
            setActiveFile(payload.filePath);

            if (onFileOpened) {
              onFileOpened(payload.filePath);
            }

            toast.success(`File Opened: ${payload.filePath}`, {
              duration: 2000,
            });
          })
        );

        // File closed event
        unsubscribers.push(
          messenger.on(MESSAGE_TYPES.FILE_CLOSED, (payload) => {
            setActiveFile((currentFile) => (currentFile === payload.filePath ? null : currentFile));
          })
        );

        // Active editor changed
        unsubscribers.push(
          messenger.on(MESSAGE_TYPES.EDITOR_CHANGED, (payload) => {
            setActiveFile(payload.filePath);
          })
        );

        // Diagnostics updated
        unsubscribers.push(
          messenger.on(MESSAGE_TYPES.DIAGNOSTICS_UPDATED, (payload) => {
            setDiagnosticCount({
              errors: payload.errors || 0,
              warnings: payload.warnings || 0,
            });
          })
        );

        // Error event
        unsubscribers.push(
          messenger.on(MESSAGE_TYPES.ERROR, (payload) => {
            console.error('[PulseIDE] VS Code error:', payload);

            if (onError) {
              onError(payload.message);
            }

            toast.error(`VS Code Error: ${payload.message}`);
          })
        );

        unsubscribersRef.current = unsubscribers;
        setMessengerReady(true);
        setLoading(false);
        setError(null);
      } catch (err) {
        console.error('[PulseIDE] Failed to initialize messenger:', err);
        setError(err.message);
        setLoading(false);
      }
    };

    // Add load event listener
    const iframe = iframeRef.current;
    if (iframe) {
      iframe.addEventListener('load', handleIframeLoad);
    }

    // Cleanup
    return () => {
      clearTimeout(iframeLoadTimeout);

      if (iframe) {
        iframe.removeEventListener('load', handleIframeLoad);
      }

      // Unsubscribe from all events
      unsubscribersRef.current.forEach((unsubscribe) => unsubscribe());
      unsubscribersRef.current = [];
      setMessengerReady(false);

      // Note: We don't destroy the messenger singleton here
      // as it may be reused by other instances
    };
  }, [ready, pulseId, workspacePathProp, pulseOrigin, onFileOpened, onError]);

  useEffect(() => {
    if (!messengerReady || !reviewCommentsPayload || !messengerRef.current) {
      return;
    }
    try {
      messengerRef.current.setReviewComments(reviewCommentsPayload);
    } catch (err) {
      console.error('[PulseIDE] Failed to sync review comments:', err);
      if (onError) {
        onError(err.message);
      }
    }
  }, [messengerReady, reviewCommentsPayload, onError]);

  // Retry loading
  const handleRetry = () => {
    setError(null);
    setLoading(true);

    // Force iframe reload
    if (iframeRef.current) {
      iframeRef.current.src = iframeUrl;
    }
  };

  // Error state
  if (resolvedError) {
    return (
      <div className="flex items-center justify-center h-full p-8">
        <Alert variant="destructive" className="max-w-md">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="ml-2">
            <div className="flex flex-col gap-4">
              <div>
                <p className="font-semibold">Failed to load workspace</p>
                <p className="text-sm mt-1">{resolvedError}</p>
                <p className="text-xs text-muted-foreground mt-2">Pulse ID: {pulseId}</p>
              </div>
              <Button onClick={handleRetry} variant="outline" size="sm">
                <RefreshCw className="mr-2 h-4 w-4" />
                Retry
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  // Main iframe view (always render iframe, show loading overlay if needed)
  return (
    <div className="relative w-full h-full">
      {/* Loading overlay */}
      {loading && (
        <div className="absolute inset-0 z-30 bg-background/95 flex flex-col items-center justify-center gap-4">
          <Skeleton className="w-32 h-32" />
          <div className="text-center">
            <p className="text-sm text-muted-foreground">Loading vscode.dev workspace...</p>
            <p className="text-xs text-muted-foreground mt-2">Pulse ID: {pulseId}</p>
          </div>
        </div>
      )}

      {/* Password info banner */}
      {showPasswordInfo && (
        <Alert className="absolute top-4 left-4 right-4 z-20 bg-blue-50 border-blue-200">
          <Info className="h-4 w-4 text-info" />
          <AlertDescription className="ml-2 flex items-center justify-between">
            <div className="text-sm text-info">
              <strong>Workspace session:</strong> FusionX is loaded with this Pulse session context.
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowPasswordInfo(false)}
              className="text-info hover:text-info hover:opacity-80"
            >
              Dismiss
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Status bar (optional) */}
      {(activeFile || diagnosticCount.errors > 0 || diagnosticCount.warnings > 0) && (
        <div className="absolute top-0 left-0 right-0 z-10 bg-background/95 border-b px-4 py-2 flex items-center justify-between text-xs">
          <div className="flex items-center gap-4">
            {activeFile && (
              <span className="text-muted-foreground">
                <span className="font-medium">Active:</span> {activeFile}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {diagnosticCount.errors > 0 && (
              <span className="text-destructive">
                {diagnosticCount.errors} error{diagnosticCount.errors !== 1 ? 's' : ''}
              </span>
            )}
            {diagnosticCount.warnings > 0 && (
              <span className="text-warning">
                {diagnosticCount.warnings} warning{diagnosticCount.warnings !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
      )}

      {/* VS Code iframe */}
      <iframe
        ref={iframeRef}
        src={iframeUrl}
        className="w-full h-full border-0"
        title={`VS Code Workspace - ${idLabel}`}
        allow="clipboard-read; clipboard-write"
        sandbox="allow-same-origin allow-scripts allow-forms allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox"
        style={{
          marginTop:
            activeFile || diagnosticCount.errors > 0 || diagnosticCount.warnings > 0 ? '40px' : '0',
        }}
      />
    </div>
  );
}

PulseIDE.propTypes = {
  pulseId: PropTypes.string,
  workspacePath: PropTypes.string,
  label: PropTypes.string,
  reviewCommentsPayload: PropTypes.object,
  onFileOpened: PropTypes.func,
  onError: PropTypes.func,
};

export default PulseIDE;
