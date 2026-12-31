import { useEffect, useState } from "react";
import api from "../../api/axios";

const PAUSE = 250; // ms after the last letter

// Searches the ones the page hasn't loaded. "isNeeded" is false when it has them all.
function useOlderMatches(query, isNeeded) {
  const [answer, setAnswer] = useState({ query: "", items: [], failed: false });
  const isOn = isNeeded && query !== "";

  useEffect(() => {
    if (!isOn) return undefined;
    let isCurrent = true;
    const timer = setTimeout(() => {
      api
        .get("/announcements/", { params: { q: query } })
        .then(({ data }) => isCurrent && setAnswer({ query, items: data.items, failed: false }))
        .catch(() => isCurrent && setAnswer({ query, items: [], failed: true }));
    }, PAUSE);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [query, isOn]);

  const isAnswered = isOn && answer.query === query;
  return {
    matches: isAnswered ? answer.items : [],
    isSearching: isOn && !isAnswered,
    searchFailed: isAnswered && answer.failed,
  };
}

export default useOlderMatches;
