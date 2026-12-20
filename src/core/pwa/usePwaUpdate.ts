import { useCallback, useEffect, useState } from 'react';

interface UsePwaUpdateOptions {
  versionUrl?: string;
  intervalMs?: number;
  onBeforeReload?: () => void;
}

export function usePwaUpdate(options: UsePwaUpdateOptions = {}) {
  const {
    versionUrl = `${import.meta.env.BASE_URL}version.json`,
    intervalMs = 15 * 60 * 1000,
    onBeforeReload
  } = options;

  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [remoteVersion, setRemoteVersion] = useState<string | null>(null);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  const checkForUpdate = useCallback(async () => {
    try {
      const res = await fetch(`${versionUrl}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { version?: string; buildId?: string };
      const candidate = data.buildId ?? data.version ?? null;
      const current = (import.meta.env.VITE_APP_BUILD_ID as string | undefined) ?? null;

      if (candidate && current && candidate !== current) {
        setRemoteVersion(candidate);
        setUpdateAvailable(true);
      }
    } catch {
      // Offline nebo chybějící version.json – tichý fallback
    }
  }, [versionUrl]);

  useEffect(() => {
    let mounted = true;

    const handleSwRegistration = (reg: ServiceWorkerRegistration) => {
      if (!mounted) return;
      if (reg.waiting) {
        setWaitingWorker(reg.waiting);
        setUpdateAvailable(true);
      }
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller && mounted) {
            setWaitingWorker(installing);
            setUpdateAvailable(true);
          }
        });
      });
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (reg) handleSwRegistration(reg);
      });
    }

    const onCustomSwEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ registration?: ServiceWorkerRegistration }>).detail;
      if (detail?.registration) handleSwRegistration(detail.registration);
    };
    window.addEventListener('buddy:sw-registration', onCustomSwEvent);

    checkForUpdate();
    const timer = window.setInterval(checkForUpdate, intervalMs);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdate();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mounted = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('buddy:sw-registration', onCustomSwEvent);
    };
  }, [checkForUpdate, intervalMs]);

  const applyUpdate = useCallback(() => {
    setIsApplying(true);
    try {
      onBeforeReload?.();
    } catch {
      // Nenecháme selhání zálohy zablokovat reload
    }

    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      navigator.serviceWorker?.addEventListener(
        'controllerchange',
        () => {
          window.location.reload();
        },
        { once: true }
      );
      window.setTimeout(() => window.location.reload(), 1200);
      return;
    }

    const url = new URL(window.location.href);
    url.searchParams.set('v', String(Date.now()));
    window.location.replace(url.toString());
  }, [onBeforeReload, waitingWorker]);

  return {
    updateAvailable,
    remoteVersion,
    isApplying,
    checkForUpdate,
    applyUpdate
  };
}
