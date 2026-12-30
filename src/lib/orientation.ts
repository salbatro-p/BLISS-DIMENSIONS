import { Capacitor, registerPlugin } from '@capacitor/core';

interface BlissOrientationPlugin {
  lockLandscape(): Promise<void>;
  lockPortrait(): Promise<void>;
  hideTransitionCover(): Promise<void>;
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
    // Native cover is up (shown before rotation); drop it only once
    // the portrait viewport is really stable, never mid-rotation.
    void waitStable(false).then(() => hideTransitionCover());
    return;
  }
  try { window.screen?.orientation?.unlock?.(); } catch { /* no-op */ }
}

/**
 * v3.8: the in-WebView cover alone could not fix the split screen —
 * during rotation the WebView still had portrait width, so the cover
 * painted only the left half and its logo sat bottom-left (owner
 * screenshot, twice). The native Android overlay now covers the
 * whole window BEFORE rotation and resizes with it; JS hides it
 * only after the new orientation is stable.
 */
export async function hideTransitionCover(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try { await BlissOrientation.hideTransitionCover(); } catch { /* gone */ }
}

function waitStable(landscape: boolean): Promise<void> {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      const isLand = window.innerWidth > window.innerHeight;
      if (isLand === landscape || Date.now() - started > 2500) {
        window.setTimeout(resolve, 320);
        return;
      }
      window.setTimeout(tick, 60);
    };
    tick();
  });
}
