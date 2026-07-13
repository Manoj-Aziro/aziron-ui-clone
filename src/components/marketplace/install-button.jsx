import { Check, Copy, Loader2, Terminal } from 'lucide-react';
import PropTypes from 'prop-types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { useLocalCliInstall } from '@/components/marketplace/hooks/useLocalCliInstall';

const COPY_RESET_MS = 1800;

/**
 * InstallButton drives the browser→CLI install handoff for a skill.
 *
 *  - The copy-command path always works: it copies `aziron skill install <slug>`.
 *  - When the local `aziron skill serve` helper is detected (loopback ping), it
 *    additionally offers a one-click install that streams progress over SSE.
 */
export function InstallButton({ slug, version }) {
  const { t } = useTranslation('marketplace');
  const { helperState, tools, ping, install } = useLocalCliInstall();
  const [copied, setCopied] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [phase, setPhase] = useState('');
  const [toolResults, setToolResults] = useState([]);
  const [installError, setInstallError] = useState('');

  const command = useMemo(
    () => `aziron skill install ${slug}${version ? `@${version}` : ''}`,
    [slug, version]
  );

  useEffect(() => {
    // Detect the helper when the component mounts (e.g. detail sheet opens).
    ping();
  }, [ping]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPY_RESET_MS);
    } catch {
      setCopied(false);
    }
  }, [command]);

  const handleInstall = useCallback(async () => {
    setInstalling(true);
    setInstallError('');
    setToolResults([]);
    setPhase('starting');
    try {
      await install({
        slug,
        version,
        onEvent: ({ event, payload }) => {
          if (event === 'phase') setPhase(payload?.phase || '');
          else if (event === 'tool') setToolResults((prev) => [...prev, payload]);
          else if (event === 'summary') setPhase('summary');
          else if (event === 'done') setPhase('done');
          else if (event === 'error') setInstallError(payload?.message || 'Install failed');
        },
      });
    } catch (err) {
      setInstallError(err?.message || 'Could not reach the Aziron CLI helper');
    } finally {
      setInstalling(false);
    }
  }, [install, slug, version]);

  return (
    <div className="flex flex-col gap-3" data-testid="skill-install">
      {/* Copy-command path — always available. */}
      <div className="rounded-lg border border-border bg-muted/30 p-3">
        <div className="flex items-center justify-between gap-2">
          <code
            className="truncate font-mono text-[11px] text-muted-foreground"
            data-testid="install-command"
          >
            {command}
          </code>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 shrink-0 gap-1"
            onClick={handleCopy}
            data-testid="copy-install-command"
          >
            {copied ? (
              <Check className="size-3.5 text-emerald-600" aria-hidden />
            ) : (
              <Copy className="size-3.5" aria-hidden />
            )}
            {copied ? t('install.copied', 'Copied') : t('install.copy', 'Copy')}
          </Button>
        </div>
      </div>

      {/* Helper-detected one-click path. */}
      {helperState === 'available' ? (
        <div className="space-y-2" data-testid="helper-available">
          <p className="text-[11px] text-muted-foreground">
            {t('install.helperDetected', 'Aziron CLI detected')}
            {tools.length > 0 ? ` · ${tools.join(', ')}` : ''}
          </p>
          <Button
            type="button"
            size="sm"
            className="w-full gap-1.5"
            onClick={handleInstall}
            disabled={installing}
            data-testid="install-via-cli"
          >
            {installing ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Terminal className="size-3.5" aria-hidden />
            )}
            {installing
              ? t('install.installing', 'Installing…')
              : t('install.installToTools', 'Install to my tools')}
          </Button>

          {phase ? (
            <p className="text-[11px] text-muted-foreground" data-testid="install-phase">
              {t('install.phase', 'Status')}: {phase}
            </p>
          ) : null}

          {toolResults.length > 0 ? (
            <ul className="space-y-1" data-testid="install-summary">
              {toolResults.map((r) => (
                <li
                  key={r?.tool}
                  className="flex items-center justify-between text-[11px]"
                  data-testid={`tool-result-${r?.tool}`}
                >
                  <span className="font-medium text-foreground">{r?.tool}</span>
                  <span
                    className={
                      r?.status === 'installed'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-muted-foreground'
                    }
                  >
                    {r?.status}
                    {r?.version ? ` v${r.version}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}

          {installError ? (
            <p className="text-[11px] text-destructive" data-testid="install-error">
              {installError}
            </p>
          ) : null}
        </div>
      ) : helperState === 'unavailable' ? (
        <p className="text-[11px] text-muted-foreground" data-testid="helper-unavailable">
          {t(
            'install.helperHint',
            'Run `aziron skill serve` for one-click install, or copy the command above.'
          )}
        </p>
      ) : null}
    </div>
  );
}

InstallButton.propTypes = {
  slug: PropTypes.string.isRequired,
  version: PropTypes.string,
};
