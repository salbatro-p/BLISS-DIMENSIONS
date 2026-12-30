/**
 * v3.8 owner report: pressing the quest tab / phone back exited the
 * app. Android back must close ONE open layer at a time and only
 * leave the world when nothing is open. The world registers its
 * layer handler here; App asks it before doing any navigation.
 * Handler returns true when it consumed the back press.
 */
type BackHandler = () => boolean;

const handlers: BackHandler[] = [];

export function registerBackHandler(handler: BackHandler): () => void {
  handlers.push(handler);
  return () => {
    const i = handlers.indexOf(handler);
    if (i >= 0) handlers.splice(i, 1);
  };
}

/** True when an open layer consumed the press (stay in the world). */
export function consumeBack(): boolean {
  for (let i = handlers.length - 1; i >= 0; i -= 1) {
    if ((handlers[i] as BackHandler)()) return true;
  }
  return false;
}
