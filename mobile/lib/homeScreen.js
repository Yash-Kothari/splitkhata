import { isIosHomeScreenApp } from './googleRedirect.js';

// iOS 26 and later blur a strip at the top of a website opened from a Home Screen icon, even though the status bar is solid
// and the page starts below it. Nothing readable goes there: the app leaves this many points empty at the top.
export const TOP_BLUR_GAP = 28;
// Running as an installed Home Screen app (iPhone or Android) rather than in a browser tab. A link to another address opens
// in a cramped in-app view there, so the Shared link is left out and the shared app is installed as its own icon instead.
export const isInstalledApp = (win) =>
  isIosHomeScreenApp(win) || Boolean(win?.matchMedia?.('(display-mode: standalone)').matches);

export const topBlurGap = (win) => (isIosHomeScreenApp(win) ? TOP_BLUR_GAP : 0);
