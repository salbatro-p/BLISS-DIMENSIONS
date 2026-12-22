/**
 * Tactile feedback via the Web Vibration API.
 * Deliberately NOT @capacitor/haptics: that plugin merges the Android
 * VIBRATE permission, which would break the zero-permission guarantee.
 * Without the permission navigator.vibrate is a silent no-op in the
 * WebView; on devices/browsers that allow it, it buzzes. Never throws.
 */
function buzz(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  } catch {
    // tactile feedback is optional; ignore failures
  }
}

export const haptics = {
  correct() { buzz(30); },
  wrong() { buzz([60, 40, 60]); },
  timeout() { buzz(120); },
  victory() { buzz([40, 60, 40, 60, 90]); },
  cast() { buzz(18); },
  explosion() { buzz([30, 30, 70]); },
  hurt() { buzz([80, 40, 80]); },
};
