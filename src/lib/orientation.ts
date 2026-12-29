import { Capacitor, registerPlugin } from '@capacitor/core';

interface BlissOrientationPlugin {
  lockLandscape(): Promise<void>;
  lockPortrait(): Promise<void>;
}

const BlissOrientation = registerPlugin<BlissOrientationPlugin>(
  'BlissOrientation',
);

/**
 * v3.5: after pressing Play the game is landscape, locked, exactly
 * like the reference HUD. Title and menus stay portrait. On the
 * web build this degrades to the Screen Orientation API where the
 * browser allows it; failure is silent (CSS still lays the HUD out
 * landscape-first and shows a rotate hint in portrait).
 */
export async function lockGameplayLandscape(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try { await BlissOrientation.lockLandscape(); } catch { /* keep playing */ }
    return;
  }
  try {
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (o: string) => Promise<void> })
      | undefined;
    await orientation?.lock?.('landscape');
  } catch { /* browser refused: rotate hint covers it */ }
}

export async function lockMenuPortrait(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try { await BlissOrientation.lockPortrait(); } catch { /* keep playing */ }
    return;
  }
  try { window.screen?.orientation?.unlock?.(); } catch { /* no-op */ }
}
