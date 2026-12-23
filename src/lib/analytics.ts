export function trackEvent(
  eventName: string,
  props?: Record<string, string | number>
): void {
  if (typeof window === 'undefined') return;
  try {
    if (typeof window.plausible === 'function') {
      window.plausible(eventName, props ? { props } : undefined);
    }
  } catch {}
  try {
    if (window.umami && typeof window.umami.track === 'function') {
      window.umami.track(eventName, props);
    }
  } catch {}
}
