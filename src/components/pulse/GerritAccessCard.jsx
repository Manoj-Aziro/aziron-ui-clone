import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Search, Server } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getErrorMessage } from '@/lib/getErrorMessage';
import { pulseApi } from '@/services/pulseApiService';

import { GERRIT_EMAIL_PATTERN, GERRIT_EMAIL_STORAGE_KEY } from './gerritConstants';

function readStoredEmail() {
  try {
    return window.localStorage.getItem(GERRIT_EMAIL_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

// GerritAccessCard is the per-user Gerrit entry point on the integrations page: the user types the
// email they sign in to Gerrit with (often different from their Pulse/SSO email), and Pulse resolves
// that identity's accessible projects server-side via RunAs and auto-links them. Self-contained (talks
// to pulseApi directly) so it can live on the integrations page without the full repositories hook.
//
// onLinked fires after a successful fetch+sync so a parent can refresh any linked-repos view.
export default function GerritAccessCard({ onLinked }) {
  const stored = readStoredEmail();
  const [value, setValue] = useState(stored);
  const [savedEmail, setSavedEmail] = useState(stored);
  const [configured, setConfigured] = useState(true); // assume yes until the probe says otherwise
  const [status, setStatus] = useState({ accountRequired: false, runAsUnavailable: false });
  const [count, setCount] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fetched, setFetched] = useState(Boolean(stored));
  const [emailError, setEmailError] = useState('');
  const mounted = useRef(true);

  // run queries the picker as `email` (server resolves access via RunAs). link=true also auto-links
  // the accessible projects as the caller's own per-user connections (idempotent server-side).
  // notify=true surfaces a toast on a real fetch failure (used for user-initiated fetches); the
  // background mount probe keeps it quiet and only logs.
  const run = useCallback(
    async (email, { link, notify } = {}) => {
      setLoading(true);
      try {
        const res = await pulseApi.gerritProjects(email);
        if (!mounted.current) return res;
        setConfigured(res?.gerrit_connection_required !== true);
        setStatus({
          accountRequired: Boolean(res?.gerrit_account_required),
          runAsUnavailable: Boolean(res?.gerrit_runas_unavailable),
        });
        const n = typeof res?.count === 'number' ? res.count : (res?.repositories?.length ?? 0);
        setCount(n);
        if (link && email && n > 0) {
          try {
            await pulseApi.syncGerritProjects(email);
            onLinked?.();
          } catch (syncErr) {
            // Auto-link is best-effort (the projects still show under Add repos), but log so a
            // repeatedly failing link is diagnosable instead of fully silent.
            console.warn('[GerritAccessCard] Auto-link of Gerrit projects failed:', syncErr);
          }
        }
        return res;
      } catch (err) {
        // A real fetch failure (network/backend/auth) — distinct from "no server configured", which
        // the success path handles via gerrit_connection_required. Log it and, for user-initiated
        // fetches, tell the user rather than silently collapsing to the "not configured" empty state.
        console.error('[GerritAccessCard] Failed to load Gerrit projects:', err);
        if (mounted.current) setConfigured(false);
        if (notify) toast.error(getErrorMessage(err, 'Could not load Gerrit projects'));
        return null;
      } finally {
        if (mounted.current) setLoading(false);
      }
    },
    [onLinked]
  );

  // Probe on mount: detects whether a Gerrit server is configured and, if an email was previously
  // saved, restores its result state. Runs once.
  useEffect(() => {
    mounted.current = true;
    // Restoring a previously saved email is state the user cares about, so notify on failure; a bare
    // config probe (no saved email) stays quiet and only logs.
    run(stored, { notify: Boolean(stored) });
    return () => {
      mounted.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    const trimmed = value.trim();
    // Validate before persisting/sending: a malformed value is round-tripped to the server and comes
    // back as a confusing empty result the user can't self-diagnose. Empty is allowed (clears it).
    if (trimmed && !GERRIT_EMAIL_PATTERN.test(trimmed)) {
      setEmailError('Enter a valid email address.');
      return;
    }
    setEmailError('');
    try {
      window.localStorage.setItem(GERRIT_EMAIL_STORAGE_KEY, trimmed);
    } catch {
      /* ignore storage failures (private mode) */
    }
    setSavedEmail(trimmed);
    setFetched(Boolean(trimmed));
    const res = await run(trimmed, { link: true, notify: true });
    if (trimmed && res) toast.success('Gerrit access refreshed');
  };

  // No Gerrit server configured by an admin yet — nothing for a user to do here.
  if (!configured) {
    return (
      <div className="rounded-lg border border-border/70 bg-muted/20 p-6 text-sm text-muted-foreground">
        No Gerrit server is configured yet. Ask your administrator to connect one.
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-lg border bg-card">
      <div className="flex items-start gap-3 border-b bg-muted/25 p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border bg-background text-sky-600">
          <Server className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <div className="text-sm font-semibold">Gerrit access</div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Enter the email you sign in to Gerrit with — Pulse loads the projects you can access and
            links them automatically.
          </div>
        </div>
      </div>
      <div className="p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Server className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="email"
              className="pl-9"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (emailError) setEmailError('');
              }}
              placeholder="you@example.com"
              disabled={loading}
              aria-invalid={emailError ? true : undefined}
            />
          </div>
          <Button type="submit" size="sm" disabled={loading} className="h-9 shrink-0">
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            Fetch my repos
          </Button>
        </div>
        {emailError ? (
          <p className="mt-2 text-xs text-red-600 dark:text-red-400">{emailError}</p>
        ) : fetched && status.accountRequired ? (
          <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
            No Gerrit account matches <span className="font-medium">{savedEmail}</span>. Check the
            email, or ask an admin to confirm your Gerrit account uses it.
          </p>
        ) : status.runAsUnavailable ? (
          <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
            Gerrit is configured but the bot can&apos;t resolve per-user access yet (missing the
            &quot;Run As&quot; capability). Ask an admin to grant it.
          </p>
        ) : fetched && !loading && count !== null ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {count > 0
              ? `Linked ${count} Gerrit ${count === 1 ? 'project' : 'projects'} you can access — open Repositories to manage them.`
              : `No Gerrit projects are accessible to ${savedEmail}.`}
          </p>
        ) : null}
      </div>
    </form>
  );
}
