import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import AlertDialog from "../components/AlertDialog";
import { WARN_BEFORE, staySignedIn, timeLeft } from "../utils/session";

// Counts down the last minute before someone who is idle is logged out.
// session.js does the logging out.
function IdleWarning({ onLogout }) {
  const { t } = useTranslation();
  const [seconds, setSeconds] = useState(null);

  useEffect(() => {
    const read = () => {
      const left = timeLeft();
      setSeconds(left > 0 && left <= WARN_BEFORE ? Math.ceil(left / 1000) : null);
    };
    const timer = setInterval(read, 1000);
    return () => clearInterval(timer);
  }, []);

  if (seconds === null) return null;

  const stay = () => {
    staySignedIn();
    setSeconds(null);
  };

  return (
    <AlertDialog
      title={t("idle.title")}
      text={t("idle.text", { count: seconds })}
      left={{ label: t("idle.signOut"), onClick: onLogout }}
      right={{ label: t("idle.stay"), onClick: stay }}
      onClose={stay}
    />
  );
}

export default IdleWarning;
