/** Safely triggers device haptic vibration when supported by the browser/WebView. */
export function haptic(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore errors on unsupported or blocked environments
  }
}
