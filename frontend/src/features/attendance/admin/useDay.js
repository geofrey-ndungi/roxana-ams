import { useEffect, useState } from "react";
import api from "../../../api/axios";
import { retryPause } from "../../../utils/retry";

// Loads what url says about one day. The day before stays in `data` until the new
// one is here, so the page can fade instead of going empty. url: null to wait.
function useDay(url, date) {
  const [state, setState] = useState({ key: null, data: null, failed: null });
  const [asked, setAsked] = useState(0); // goes up to load it again
  const key = `${url} ${date}`;

  useEffect(() => {
    if (!url) return undefined;
    let isCurrent = true;
    Promise.all([api.get(url, { params: { date } }), retryPause(asked)])
      .then(([{ data }]) => isCurrent && setState({ key, data, failed: null }))
      .catch((error) => {
        console.error(error);
        if (!isCurrent) return;
        const problem = error.response?.status === 404 ? "missing" : "offline";
        setState((current) => ({ ...current, failed: { key, problem } }));
      });
    return () => {
      isCurrent = false;
    };
  }, [url, date, key, asked]);

  const problem = state.failed?.key === key ? state.failed.problem : null;
  return {
    data: state.data,
    problem,
    isLoading: state.key !== key && !problem,
    change: (update) =>
      setState((current) => ({ ...current, data: update(current.data) })),
    loadAgain: () => {
      setState((current) => ({ ...current, failed: null }));
      setAsked(asked + 1);
    },
  };
}

export default useDay;
