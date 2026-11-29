import React from 'react';
import { Download, Share, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApp } from '@/store/app-store';

/**
 * A home-screen install nudge that works on both platforms:
 *  - Android / desktop Chromium fire `beforeinstallprompt`; we capture it (in main.tsx,
 *    because it can fire before React mounts) and trigger the native prompt on tap.
 *  - iOS Safari has no such event, so there we show the manual Share → "Add to Home
 *    Screen" instruction instead.
 * It hides itself once the app runs standalone, and remembers a dismissal so it does
 * not nag on every visit.
 */

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

declare global {
  interface Window {
    __deferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

const DISMISS_KEY = 'sv-install-dismissed';

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    // iOS Safari exposes installed state here, not via display-mode.
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const iPhoneOrPad = /iphone|ipad|ipod/i.test(ua);
  // iPadOS 13+ masquerades as macOS; a touch-capable "Mac" is really an iPad.
  const iPadOnMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return iPhoneOrPad || iPadOnMac;
}

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export function InstallPrompt() {
  const { t } = useApp();
  const [deferred, setDeferred] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    if (isStandalone() || wasDismissed()) return;

    const ios = isIos();

    const adopt = () => {
      const pending = window.__deferredInstallPrompt ?? null;
      if (pending) {
        setDeferred(pending);
        setVisible(true);
      }
    };

    // The event may already have been captured before this component mounted.
    adopt();
    if (ios) setVisible(true);

    const onReady = () => adopt();
    const onInstalled = () => {
      setVisible(false);
      window.__deferredInstallPrompt = null;
    };

    window.addEventListener('sv:installready', onReady);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('sv:installready', onReady);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* storage blocked – just hide for this session */
    }
  };

  const install = async () => {
    if (!deferred) return;
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } catch {
      /* user closed the native sheet */
    }
    window.__deferredInstallPrompt = null;
    setDeferred(null);
    setVisible(false);
  };

  if (!visible) return null;

  const ios = !deferred && isIos();

  return (
    <div className="mb-5 rounded-2xl border bg-card p-4 shadow-sm print-hidden">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Download className="h-[1.15rem] w-[1.15rem]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{ios ? t('install.iosTitle') : t('install.title')}</p>
          {ios ? (
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {t('install.iosBody').split('{0}')[0]}
              <Share
                className="mx-1 inline-block h-4 w-4 align-text-bottom"
                aria-label={t('install.iosShareA11y')}
              />
              {t('install.iosBody').split('{0}')[1] ?? ''}
            </p>
          ) : (
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t('install.body')}</p>
          )}

          {!ios && (
            <div className="mt-3 flex items-center gap-2">
              <Button size="sm" className="gap-1.5" onClick={install}>
                <Download className="h-4 w-4" />
                {t('install.button')}
              </Button>
              <Button size="sm" variant="ghost" onClick={dismiss}>
                {t('install.later')}
              </Button>
            </div>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-1 -mt-1 h-8 w-8 shrink-0 text-muted-foreground"
          aria-label={t('install.later')}
          onClick={dismiss}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
