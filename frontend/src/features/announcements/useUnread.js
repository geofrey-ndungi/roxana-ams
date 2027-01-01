import { useCallback, useEffect, useRef, useState } from "react";
import api from "../../api/axios";

const EVERY = 60 * 1000;

// Counts the new announcements, and says when one comes in. It asks once a minute
// while someone is looking at the page. Asking doesn't count as being active, so it
// never keeps an empty desk signed in.
function useUnread(role) {
  const [unread, setUnread] = useState(0);
  const [arrival, setArrival] = useState(null);
  // The newest one so far. null until the first answer, which is what was
  // already waiting: the number in the sidebar is enough for those.
  const newest = useRef(null);
  const receives = role === "TEACHER" || role === "STUDENT";

  const refreshUnread = useCallback(async () => {
    if (!receives) return;
    try {
      const { data } = await api.get("/announcements/unread/");
      setUnread(data.count);
      const latest = data.latest?.id ?? 0;
      if (newest.current !== null && latest > newest.current) {
        setArrival({ ...data.latest, isShown: true });
      }
      newest.current = Math.max(newest.current ?? 0, latest);
    } catch {
      // No connection right now. It asks again in a minute.
    }
  }, [receives]);

  useEffect(() => {
    if (!receives) return undefined;
    const ask = () => {
      if (document.visibilityState === "visible") refreshUnread();
    };
    ask();
    const timer = setInterval(ask, EVERY);
    document.addEventListener("visibilitychange", ask);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [receives, refreshUnread]);

  const dismissArrival = useCallback(
    () => setArrival((current) => current && { ...current, isShown: false }),
    [],
  );

  return { unread, arrival, refreshUnread, dismissArrival };
}

export default useUnread;
