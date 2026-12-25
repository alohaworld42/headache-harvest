export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let pending: BeforeInstallPromptEvent | null = null;
export const INSTALL_CHANGE = 'sv:installchange';

// Capture before React mounts. The browser only supplies this event when its
// installability requirements are met. Never manufacture a native prompt.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  pending = event as BeforeInstallPromptEvent;
  window.dispatchEvent(new Event(INSTALL_CHANGE));
});
window.addEventListener('appinstalled', () => {
  pending = null;
  window.dispatchEvent(new Event(INSTALL_CHANGE));
});
export const pendingInstall = () => pending;
export function takeInstall() {
  const event = pending;
  pending = null;
  window.dispatchEvent(new Event(INSTALL_CHANGE));
  return event;
}
