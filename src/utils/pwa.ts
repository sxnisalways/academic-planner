export interface PwaReadinessSummary {
  hasManifestLink: boolean;
  isStandalone: boolean;
  serviceWorkerSupported: boolean;
  serviceWorkerRegistered: boolean;
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  const standaloneMedia =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;

  const iosStandalone =
    'standalone' in window.navigator &&
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);

  return standaloneMedia || iosStandalone;
}

export function isServiceWorkerSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}

export async function getPwaReadinessSummary(): Promise<PwaReadinessSummary> {
  const hasManifestLink =
    typeof document !== 'undefined' &&
    Boolean(document.querySelector('link[rel="manifest"]'));
  const serviceWorkerSupported = isServiceWorkerSupported();
  let serviceWorkerRegistered = false;

  if (serviceWorkerSupported) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      serviceWorkerRegistered = registrations.length > 0;
    } catch {
      serviceWorkerRegistered = false;
    }
  }

  return {
    hasManifestLink,
    isStandalone: isStandalonePWA(),
    serviceWorkerSupported,
    serviceWorkerRegistered,
  };
}
