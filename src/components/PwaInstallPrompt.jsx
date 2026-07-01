import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { usePwaDismissal } from '@/hooks/usePwaDismissal';
import { cn } from '@/lib/utils';
import { Download, Share, X } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { toast } from 'sonner';

const INSTALL_PROMPT_COOLDOWN_MS = 1000 * 60 * 60 * 24 * 30; // 30 days for mobile snooze

const isMobileDevice = () => {
  if (typeof globalThis.window === 'undefined') return false;
  return /android|iphone|ipad/i.test(globalThis.window.navigator.userAgent);
};

const isStandaloneMode = () => {
  if (typeof globalThis.window === 'undefined') {
    return false;
  }

  return (
    globalThis.window.matchMedia?.('(display-mode: standalone)')?.matches ||
    globalThis.window.navigator.standalone === true
  );
};

const isIosSafari = () => {
  if (typeof globalThis.window === 'undefined') {
    return false;
  }

  const userAgent = globalThis.window.navigator.userAgent;
  const isIosDevice =
    /iphone|ipad|ipod/i.test(userAgent) ||
    (globalThis.window.navigator.platform === 'MacIntel' &&
      globalThis.window.navigator.maxTouchPoints > 1);
  const isSafariBrowser =
    /safari/i.test(userAgent) && !/chrome|crios|fxios|edgios|android/i.test(userAgent);

  return isIosDevice && isSafariBrowser;
};

const shouldRespectDismissal = (permanentlyDismissed, dismissedAt) => {
  if (permanentlyDismissed) return true;
  return Date.now() - dismissedAt < INSTALL_PROMPT_COOLDOWN_MS;
};

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(() => isStandaloneMode());
  const [isInstalling, setIsInstalling] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const {
    dismissedAt,
    permanentlyDismissed,
    isLoading,
    dismissTemporarily,
    dismissPermanently,
    clearDismissal,
  } = usePwaDismissal();

  const canShowPrompt = useMemo(() => {
    if (isLoading) {
      return false;
    }

    if (isInstalled) {
      return false;
    }

    return !shouldRespectDismissal(permanentlyDismissed, dismissedAt);
  }, [dismissedAt, permanentlyDismissed, isInstalled, isLoading]);

  const handleAppInstallEvent = useEffectEvent(() => {
    setIsInstalled(true);
    setDeferredPrompt(null);
    clearDismissal();
    toast.success('Aziron installed successfully.');
  });

  useEffect(() => {
    if (typeof globalThis.window === 'undefined') {
      return undefined;
    }

    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredPrompt(event);
    };

    globalThis.window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    globalThis.window.addEventListener('appinstalled', handleAppInstallEvent);

    return () => {
      globalThis.window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      globalThis.window.removeEventListener('appinstalled', handleAppInstallEvent);
    };
  }, []);

  const dismissPrompt = useCallback(async () => {
    if (isMobileDevice()) {
      await dismissTemporarily();
    } else {
      await dismissPermanently();
    }
  }, [dismissTemporarily, dismissPermanently]);

  const handleInstall = async () => {
    if (!deferredPrompt) {
      return;
    }

    setIsInstalling(true);

    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;

      if (outcome !== 'accepted') {
        dismissPrompt();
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
    canShowPrompt &&
    !deferredPrompt &&
    !isInstalled &&
    isIosSafari() &&
    !shouldRespectDismissal(permanentlyDismissed, dismissedAt);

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

  const handlePromptEnter = () => setIsHovered(true);
  const handlePromptLeave = () => setIsHovered(false);

  return (
    <div
      role="region"
      aria-label="Install app prompt"
      onMouseEnter={handlePromptEnter}
      onMouseLeave={handlePromptLeave}
      onFocus={handlePromptEnter}
      onBlur={handlePromptLeave}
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
