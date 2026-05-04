import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { Download, Share, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

const INSTALL_PROMPT_DISMISS_KEY = 'aziron:pwa-install-dismissed-at';
const INSTALL_PROMPT_DISMISSED_PERMANENTLY_KEY = 'aziron:pwa-install-dismissed-permanently';
const INSTALL_PROMPT_COOLDOWN_MS = 1000 * 60 * 60 * 24 * 30; // 30 days for mobile snooze

const isMobileDevice = () => {
  if (typeof window === 'undefined') return false;
  return /android|iphone|ipad/i.test(window.navigator.userAgent);
};

const getDismissedAt = () => {
  if (typeof window === 'undefined') {
    return 0;
  }

  return Number(window.localStorage.getItem(INSTALL_PROMPT_DISMISS_KEY) || 0);
};

const isPermanentlyDismissed = () => {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(INSTALL_PROMPT_DISMISSED_PERMANENTLY_KEY) === 'true';
};

const shouldRespectDismissal = () => {
  if (isPermanentlyDismissed()) return true;
  return Date.now() - getDismissedAt() < INSTALL_PROMPT_COOLDOWN_MS;
};

const isStandaloneMode = () => {
  if (typeof window === 'undefined') {
    return false;
  }

  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true
  );
};

const isIosSafari = () => {
  if (typeof window === 'undefined') {
    return false;
  }

  const userAgent = window.navigator.userAgent;
  const isIosDevice =
    /iphone|ipad|ipod/i.test(userAgent) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const isSafariBrowser =
    /safari/i.test(userAgent) && !/chrome|crios|fxios|edgios|android/i.test(userAgent);

  return isIosDevice && isSafariBrowser;
};

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [dismissedAt, setDismissedAt] = useState(() => getDismissedAt());
  const [isInstalled, setIsInstalled] = useState(() => isStandaloneMode());
  const [isInstalling, setIsInstalling] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const canShowPrompt = useMemo(() => {
    if (isInstalled) {
      return false;
    }

    if (isPermanentlyDismissed()) {
      return false;
    }

    return !dismissedAt || Date.now() - dismissedAt >= INSTALL_PROMPT_COOLDOWN_MS;
  }, [dismissedAt, isInstalled]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      window.localStorage.removeItem(INSTALL_PROMPT_DISMISS_KEY);
      setDismissedAt(0);
      toast.success('Aziron installed successfully.');
    };

    setIsInstalled(isStandaloneMode());

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const dismissPrompt = useCallback(() => {
    const dismissedAtNow = Date.now();
    if (isMobileDevice()) {
      window.localStorage.setItem(INSTALL_PROMPT_DISMISS_KEY, String(dismissedAtNow));
      setDismissedAt(dismissedAtNow);
    } else {
      window.localStorage.setItem(INSTALL_PROMPT_DISMISSED_PERMANENTLY_KEY, 'true');
      setDismissedAt(dismissedAtNow);
    }
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) {
      return;
    }

    setIsInstalling(true);

    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;

      if (outcome !== 'accepted') {
        if (isMobileDevice()) {
          window.localStorage.setItem(INSTALL_PROMPT_DISMISS_KEY, String(Date.now()));
        } else {
          window.localStorage.setItem(INSTALL_PROMPT_DISMISSED_PERMANENTLY_KEY, 'true');
        }
        setDismissedAt(Date.now());
      }
    } catch (error) {
      toast.error('Unable to open the install prompt right now.');
      if (import.meta.env.DEV) {
        console.error('PWA install prompt failed:', error);
      }
    } finally {
      setDeferredPrompt(null);
      setIsInstalling(false);
    }
  };

  const showNativeInstallPrompt = canShowPrompt && deferredPrompt;
  const showIosInstallHint =
    canShowPrompt && !deferredPrompt && !isInstalled && isIosSafari() && !shouldRespectDismissal();

  useEffect(() => {
    if (!showNativeInstallPrompt && !showIosInstallHint && isHovered) {
      return;
    }

    const timer = setTimeout(dismissPrompt, 30_000);

    return () => clearTimeout(timer);
  }, [isHovered, showNativeInstallPrompt, showIosInstallHint, dismissPrompt]);

  if (!showNativeInstallPrompt && !showIosInstallHint) {
    return null;
  }

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[220] flex justify-center sm:justify-end"
    >
      <Card className="pointer-events-auto w-full max-w-sm border-border/80 bg-background shadow-xl backdrop-blur supports-[backdrop-filter]:bg-background/85">
        <CardHeader className="space-y-3 p-4 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                {showNativeInstallPrompt ? (
                  <Download className="h-5 w-5" />
                ) : (
                  <Share className="h-5 w-5" />
                )}
              </div>
              <CardTitle className="text-base">
                {showNativeInstallPrompt ? 'Install Aziron app' : 'Add Aziron to Home Screen'}
              </CardTitle>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 rounded-full"
              onClick={dismissPrompt}
              aria-label="Dismiss install prompt"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 px-4 pb-4 pt-0">
          <p className="text-sm leading-6 text-muted-foreground">
            {showNativeInstallPrompt
              ? 'Install Aziron for faster access, an app-like experience, and quick launch from your device.'
              : 'On iPhone or iPad, tap Share in Safari and choose Add to Home Screen to install Aziron like an app.'}
          </p>

          <div
            className={cn(
              'flex gap-2',
              showNativeInstallPrompt ? 'flex-col sm:flex-row' : 'flex-row justify-end'
            )}
          >
            {showNativeInstallPrompt ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full sm:w-auto"
                  onClick={dismissPrompt}
                >
                  Maybe later
                </Button>
                <Button
                  type="button"
                  className="w-full sm:w-auto"
                  onClick={handleInstall}
                  disabled={isInstalling}
                >
                  {isInstalling ? 'Opening...' : 'Install app'}
                </Button>
              </>
            ) : (
              <Button type="button" variant="outline" onClick={dismissPrompt}>
                Dismiss
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
