import { useSyncExternalStore } from "react";

// The same width as in Announcements.css
const query = window.matchMedia("(max-width: 900px)");

const subscribe = (onChange) => {
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

// Whether there is only room for the list or for one announcement
const useNarrow = () => useSyncExternalStore(subscribe, () => query.matches);

export default useNarrow;
