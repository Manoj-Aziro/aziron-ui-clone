import { useState, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { getPulseMessenger, MESSAGE_TYPES } from '@/services/pulseMessenger';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/use-auth';
import { AlertCircle, RefreshCw, Info } from 'lucide-react';

/**
 * PulseIDE Component
 * Embeds VS Code (code-server) in an iframe with bidirectional communication
 *
 * @param {Object} props
 * @param {string} props.pulseId - Unique pulse/pod identifier
 * @param {boolean} [props.proxyMode] - When true, route through main Aziron server (/api/v1/ide/ws/*)
 *                                      instead of calling aziron-pulse directly.
 * @param {number} [props.nodePort] - When provided, load iframe directly from pod NodePort.
 *                                    This avoids the sub-path proxy issue since code-server
 *                                    serves all assets from root. Requires VITE_K8S_NODE_IP.
 * @param {Function} props.onFileOpened - Callback when file is opened in VS Code
 * @param {Function} props.onError - Callback when error occurs
 */
export function PulseIDE({ pulseId, proxyMode, nodePort, onFileOpened, onError }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeFile, setActiveFile] = useState(null);
  const [diagnosticCount, setDiagnosticCount] = useState({ errors: 0, warnings: 0 });
  const [showPasswordInfo, setShowPasswordInfo] = useState(true);

  const iframeRef = useRef(null);
  const messengerRef = useRef(null);
  const unsubscribersRef = useRef([]);
  const { token } = useAuth(); // Get JWT token from auth context

  // Build iframe URL.
  // Priority 1: nodePort provided → load directly from pod's NodePort (no sub-path issues)
  // Priority 2: proxyMode=true → route through main Aziron server (/api/v1/ide/ws/{id}/)
  // Priority 3: fallback → aziron-pulse directly (VITE_PULSE_BASE_URL)
  const backendBaseUrl = import.meta.env.VITE_BACKEND_BASE_URL || window.location.origin;
  const pulseBaseUrl = import.meta.env.VITE_PULSE_BASE_URL || 'http://localhost:8081';
  const k8sNodeIP = import.meta.env.VITE_K8S_NODE_IP;

  let iframeUrl;
  let iframeBase;

  if (nodePort && k8sNodeIP) {
    // Direct NodePort: code-server serves at root, all assets load correctly
    iframeBase = `http://${k8sNodeIP}:${nodePort}`;
    iframeUrl = `${iframeBase}/`;
  } else if (proxyMode) {
    iframeBase = backendBaseUrl;
    const iframePath = `/api/v1/ide/ws/${pulseId}/`;
    iframeUrl = token
      ? `${iframeBase}${iframePath}?token=${encodeURIComponent(token)}`
      : `${iframeBase}${iframePath}`;
  } else {
    iframeBase = pulseBaseUrl;
    const iframePath = `/pulse/${pulseId}/`;
    iframeUrl = token
      ? `${iframeBase}${iframePath}?token=${encodeURIComponent(token)}`
      : `${iframeBase}${iframePath}`;
  }

  const pulseOrigin = (() => {
    try {
      return new URL(iframeBase).origin;
    } catch {
      return iframeBase;
    }
  })();

  if (import.meta.env.DEV) {
    console.log('🔗 PulseIDE iframe URL:', iframeUrl);
    console.log('🔑 JWT token present:', !!token);
  }

  const resolvedError = error || (!pulseId ? 'No pulse ID provided' : null);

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
    if (!pulseId) {
      return;
    }

    let iframeLoadTimeout;

    // Initialize messenger when iframe loads
    const handleIframeLoad = () => {
      clearTimeout(iframeLoadTimeout);

      try {
        // Get messenger instance
        const messenger = getPulseMessenger();
        messengerRef.current = messenger;

        // postMessage targetOrigin must be a normalized origin, not a full URL with path.
        // When using NodePort direct URL the iframe is cross-origin; messenger init may
        // fail — that's OK, VS Code still loads, postMessage integration is just disabled.
        try {
          messenger.init(iframeRef.current, pulseOrigin);
        } catch (messengerErr) {
          if (import.meta.env.DEV) {
            console.warn('[PulseIDE] Messenger unavailable (cross-origin):', messengerErr.message);
          }
          // Don't propagate — iframe is still usable without postMessage
          setLoading(false);
          return;
        }

        // Subscribe to VS Code events
        const unsubscribers = [];

        // File opened event
        unsubscribers.push(
          messenger.on(MESSAGE_TYPES.FILE_OPENED, (payload) => {
            console.log('[PulseIDE] File opened:', payload);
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
            console.log('[PulseIDE] File closed:', payload);
            if (activeFile === payload.filePath) {
              setActiveFile(null);
            }
          })
        );

        // Active editor changed
        unsubscribers.push(
          messenger.on(MESSAGE_TYPES.EDITOR_CHANGED, (payload) => {
            console.log('[PulseIDE] Editor changed:', payload);
            setActiveFile(payload.filePath);
          })
        );

        // Diagnostics updated
        unsubscribers.push(
          messenger.on(MESSAGE_TYPES.DIAGNOSTICS_UPDATED, (payload) => {
            console.log('[PulseIDE] Diagnostics updated:', payload);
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
        setLoading(false);
        setError(null);

        if (import.meta.env.DEV) {
          console.log('[PulseIDE] Messenger initialized successfully');
        }
      } catch (err) {
        console.error('[PulseIDE] Failed to initialize messenger:', err);
        setError(err.message);
        setLoading(false);
      }
    };

    // Set timeout for iframe loading (30 seconds)
    iframeLoadTimeout = setTimeout(() => {
      setError('VS Code failed to load (timeout)');
      setLoading(false);
    }, 30000);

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

      // Note: We don't destroy the messenger singleton here
      // as it may be reused by other instances
    };
  }, [pulseId, pulseOrigin, onFileOpened, onError]);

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
            <p className="text-sm text-muted-foreground">Loading VS Code workspace...</p>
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
              <strong>Code-Server Password:</strong> Your JWT token is used as the password. It will
              be auto-filled on first load.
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
        title={`VS Code Workspace - ${pulseId}`}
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
  pulseId: PropTypes.string.isRequired,
  proxyMode: PropTypes.bool,
  nodePort: PropTypes.number,
  onFileOpened: PropTypes.func,
  onError: PropTypes.func,
};

export default PulseIDE;
