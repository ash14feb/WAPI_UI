import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { UnreadCounts } from "../api/types";

const POLL_MS = 30000;
const REFRESH_EVENT = "unread:refresh";

/** Ask every mounted badge counter to re-fetch immediately (e.g. after opening a chat). */
export function refreshUnreadCounts(): void {
  window.dispatchEvent(new Event(REFRESH_EVENT));
}

export function useUnreadCounts(): UnreadCounts | null {
  const [counts, setCounts] = useState<UnreadCounts | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      api<UnreadCounts>("/api/v1/dashboard/unread")
        .then((data) => {
          if (active) setCounts(data);
        })
        .catch(() => undefined);
    };
    load();
    const timer = setInterval(load, POLL_MS);
    window.addEventListener("focus", load);
    window.addEventListener(REFRESH_EVENT, load);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener(REFRESH_EVENT, load);
    };
  }, []);

  return counts;
}
