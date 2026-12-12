"use client";

import { useEffect, useState } from "react";

/** The iPhone app's web pages say "SuperYouApp" in their user agent. */
export const isApp = () => typeof navigator !== "undefined" && /SuperYouApp/.test(navigator.userAgent);

/** Site chrome (header, footer, tab bar, pop-ups…) that the app hides: the page HTML is the same for everyone
 *  (so it can be cached), an inline script marks <html data-app> before paint (CSS hides it at once), and here
 *  the parts are removed after hydration so their timers and pop-ups never start inside the app. */
export function WebOnly({ children }: { children: React.ReactNode }) {
  const [app, setApp] = useState(false);
  useEffect(() => setApp(isApp()), []);
  return app ? null : <div className="web-only contents">{children}</div>;
}
