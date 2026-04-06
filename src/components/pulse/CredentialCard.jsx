/**
 * CredentialCard — Adaptive Card-style inline credential collector.
 *
 * Splits credentials into required (always shown) and optional (collapsible).
 * Users can skip optional credentials and proceed with only required ones,
 * or expand optional fields and fill them in before connecting.
 *
 * Rendered inside the Build Stream chat panel when the pipeline emits
 * a `needs_credentials` SSE event.
 */
import { useState, useCallback } from 'react';
import { KeyRound, Send, ChevronRight, ChevronDown, Settings2, SkipForward } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

/**
 * @param {object}   props
 * @param {Array}    props.credentials  — [{key, label, description, required}]
 * @param {boolean}  props.disabled     — while pipeline is restarting
 * @param {function} props.onSubmit     — called with { KEY: value, … }
 */
export function CredentialCard({ credentials = [], disabled = false, onSubmit }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(credentials.map((c) => [c.key, '']))
  );
  const [submitted, setSubmitted] = useState(false);
  const [showOptional, setShowOptional] = useState(false);

  const required = credentials.filter((c) => c.required);
  const optional = credentials.filter((c) => !c.required);

  const set = useCallback((key, val) => {
    setValues((prev) => ({ ...prev, [key]: val }));
  }, []);

  const requiredMissing = required.some((c) => !values[c.key]?.trim());

  const submit = (skipOptional = false) => {
    if (requiredMissing || disabled || submitted) return;
    const secrets = Object.fromEntries(
      Object.entries(values).filter(([key, v]) => {
        if (skipOptional) {
          // Only include required credentials when skipping optional
          return required.some((c) => c.key === key) && v.trim();
        }
        return v.trim();
      })
    );
    setSubmitted(true);
    onSubmit?.(secrets);
  };

  const CredentialField = ({ cred }) => (
    <div key={cred.key} className="space-y-1.5">
      <Label className="text-xs font-medium flex items-center gap-1.5">
        {cred.label ?? cred.key}
        {cred.required ? (
          <span className="text-[10px] text-destructive font-semibold">required</span>
        ) : (
          <span className="text-[10px] text-muted-foreground">optional</span>
        )}
      </Label>
      <Input
        type="password"
        placeholder={cred.key}
        value={values[cred.key] ?? ''}
        onChange={(e) => set(cred.key, e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !requiredMissing) submit(false);
        }}
        disabled={disabled || submitted}
        className="h-8 text-sm font-mono"
        autoComplete="off"
      />
      {cred.description && (
        <p className="text-[11px] text-muted-foreground leading-snug">{cred.description}</p>
      )}
    </div>
  );

  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden w-full max-w-sm">
      {/* ── Header ── */}
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border bg-muted/40">
        <div className="flex items-center justify-center h-7 w-7 rounded-md bg-primary/10">
          <KeyRound className="h-3.5 w-3.5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold leading-none">API Credentials Required</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Connect live data sources to your app
          </p>
        </div>
        <Badge variant="outline" className="text-[10px] shrink-0">
          {required.length} required
        </Badge>
      </div>

      <div className="px-4 py-3 space-y-3">
        {/* ── Required fields — always visible ── */}
        {required.length > 0 ? (
          <>
            {required.map((cred) => <CredentialField key={cred.key} cred={cred} />)}
          </>
        ) : (
          <p className="text-xs text-muted-foreground italic">No required credentials for this app.</p>
        )}

        {/* ── Optional fields — collapsible ── */}
        {optional.length > 0 && (
          <div className="mt-1">
            <button
              type="button"
              onClick={() => setShowOptional((v) => !v)}
              disabled={submitted}
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors w-full"
            >
              {showOptional ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              <Settings2 className="h-3 w-3" />
              {optional.length} optional credential{optional.length !== 1 ? 's' : ''}
              <span className="text-[10px] text-muted-foreground ml-1">(can be set later)</span>
            </button>

            {showOptional && (
              <div className="mt-2 space-y-3 pl-3 border-l border-border/60">
                {optional.map((cred) => <CredentialField key={cred.key} cred={cred} />)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Actions ── */}
      <div className="px-4 pb-3 space-y-2">
        {submitted ? (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ChevronRight className="h-3.5 w-3.5 text-primary" />
            Restarting pipeline with credentials…
          </div>
        ) : (
          <>
            {/* Primary: connect with all filled values */}
            <Button
              size="sm"
              className="w-full gap-2"
              disabled={requiredMissing || disabled}
              onClick={() => submit(false)}
            >
              <Send className="h-3.5 w-3.5" />
              Connect Live Data
            </Button>

            {/* Secondary: skip optional, proceed with required only */}
            {optional.length > 0 && !requiredMissing && (
              <Button
                size="sm"
                variant="ghost"
                className="w-full gap-2 text-muted-foreground hover:text-foreground text-xs h-7"
                disabled={disabled}
                onClick={() => submit(true)}
              >
                <SkipForward className="h-3 w-3" />
                Skip optional &amp; continue
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
