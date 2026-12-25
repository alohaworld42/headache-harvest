import React from 'react';
import { Download, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApp } from '@/store/app-store';
import { INSTALL_CHANGE, pendingInstall, takeInstall } from '@/lib/install-prompt';

const DISMISS_KEY = 'sv-install-dismissed';
const installed = () => window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function dismissed() { try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; } }

export function InstallPrompt({ settingsPage = false }: { settingsPage?: boolean }) {
  const { t } = useApp();
  const [, refresh] = React.useReducer((n: number) => n + 1, 0);
  const [hidden, setHidden] = React.useState(false);
  const [complete, setComplete] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    const update = () => refresh();
    const onInstalled = () => setComplete(true);
    const media = window.matchMedia('(display-mode: standalone)');
    window.addEventListener(INSTALL_CHANGE, update);
    window.addEventListener('appinstalled', onInstalled);
    media.addEventListener('change', update);
    update();
    return () => { window.removeEventListener(INSTALL_CHANGE, update); window.removeEventListener('appinstalled', onInstalled); media.removeEventListener('change', update); };
  }, []);
  const native = pendingInstall();
  const apple = ios();
  if (complete || installed() || (!settingsPage && (hidden || dismissed() || (!native && !apple)))) return null;
  const dismiss = () => { setHidden(true); try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* hide for this mount only */ } };
  const install = async () => {
    const prompt = takeInstall();
    if (!prompt) return;
    setBusy(true);
    try { await prompt.prompt(); const choice = await prompt.userChoice; if (choice.outcome === 'accepted') setComplete(true); else dismiss(); }
    catch { /* Settings retains manual directions if native prompt fails. */ dismiss(); }
    finally { setBusy(false); }
  };
  return (
    <section aria-label={t('install.title')} className="mb-5 rounded-2xl border bg-card p-4 shadow-sm print-hidden">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Download className="h-[1.15rem] w-[1.15rem]" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{apple && !native ? t('install.iosTitle') : t('install.title')}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{native ? t('install.body') : apple ? t('install.iosBody') : t('install.manualBody')}</p>
          {native && <Button size="sm" className="mt-3 gap-1.5" disabled={busy} onClick={install}><Download className="h-4 w-4" />{t('install.button')}</Button>}
        </div>
        {!settingsPage && <Button variant="ghost" size="icon" className="-mr-1 -mt-1 h-8 w-8 shrink-0 text-muted-foreground" aria-label={t('install.later')} onClick={dismiss}><X className="h-4 w-4" /></Button>}
      </div>
    </section>
  );
}
