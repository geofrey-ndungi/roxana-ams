import { useEffect, useRef, useState } from "react";
import { errorMessage } from "./examHelpers";

const NOTICE_DURATION = 5000;

// Runs saves, releases and deletes: `busy` while one is going, a short success
// notice, and an error message when it fails.
function useExamAction(setError) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const noticeTimer = useRef(null);

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const showNotice = (message) => {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), NOTICE_DURATION);
  };

  const runAction = async (failureMessage, action) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (requestError) {
      setError(errorMessage(requestError, failureMessage));
    } finally {
      setBusy(false);
    }
  };

  return { busy, notice, showNotice, runAction };
}

export default useExamAction;
