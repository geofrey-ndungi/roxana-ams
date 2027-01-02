import { useEffect, useState } from "react";
import { useBlocker } from "react-router-dom";
import { useTranslation } from "react-i18next";
import AlertDialog from "./AlertDialog";

// Asks before changes that aren't saved are lost: by a link, the browser's Back
// button, or closing the tab. Returns the question to show, or null, and a function
// for what loses them without leaving the page, such as choosing another day.
// keeps(to): whether the changes are still there at that address.
function useLeaveQuestion(hasChanges, keeps = () => false) {
  const { t } = useTranslation();
  const [next, setNext] = useState(null);

  const blocker = useBlocker(
    ({ currentLocation: from, nextLocation: to }) =>
      hasChanges &&
      // Logged out, so there is nothing to save with any more
      to.pathname !== "/login" &&
      !keeps(to) &&
      (to.pathname !== from.pathname || to.search !== from.search),
  );
  const isBlocked = blocker.state === "blocked";

  useEffect(() => {
    // The link already started the loading bar
    if (isBlocked) window.dispatchEvent(new Event("navigation-stopped"));
  }, [isBlocked]);

  useEffect(() => {
    if (!hasChanges) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasChanges]);

  const stay = () => {
    setNext(null);
    if (isBlocked) blocker.reset();
  };
  const go = () => {
    setNext(null);
    if (isBlocked) blocker.proceed();
    else next();
  };

  const question = (isBlocked || next) && (
    <AlertDialog
      title={t("common.leaveTitle")}
      left={{ label: t("common.stay"), onClick: stay }}
      right={{ label: t("common.leave"), isDanger: true, onClick: go }}
      onClose={stay}
    />
  );
  return [question, (action) => (hasChanges ? setNext(() => action) : action())];
}

export default useLeaveQuestion;
