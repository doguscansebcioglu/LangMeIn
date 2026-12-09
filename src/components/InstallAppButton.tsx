import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(display-mode: standalone)').matches;
  }
  return false;
}

function isIosBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod/.test(ua);
}

export function InstallAppButton() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState<boolean>(() => isStandaloneMode());
  const [showIosGuide, setShowIosGuide] = useState(false);

  const iosSafari = !installed && isIosBrowser();

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalled(true);
      setShowIosGuide(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (installed || (!deferredPrompt && !iosSafari)) {
    return null;
  }

  async function handleClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      try {
        await deferredPrompt.userChoice;
      } finally {
        setDeferredPrompt(null);
      }
      return;
    }
    if (iosSafari) {
      setShowIosGuide((v) => !v);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="Install app"
        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Install app</span>
      </button>

      {showIosGuide && (
        <div
          role="dialog"
          aria-label="Install LangMeIn on iOS"
          className="absolute right-0 top-10 z-30 w-64 rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg text-xs text-slate-700 space-y-2"
        >
          <div className="flex items-center justify-between font-semibold text-slate-900">
            <span>Install on iPhone / iPad</span>
            <button
              type="button"
              aria-label="Close install instructions"
              onClick={() => setShowIosGuide(false)}
              className="rounded p-0.5 hover:bg-slate-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="leading-relaxed">
            Tap the <Share className="inline w-3.5 h-3.5 text-indigo-600" />{' '}
            <strong>Share</strong> button in Safari, then choose{' '}
            <strong>Add to Home Screen</strong>.
          </p>
        </div>
      )}
    </div>
  );
}
