import { useEffect, useState } from "react";
import AlertDialog from "../components/AlertDialog";
import { WARN_BEFORE, staySignedIn, timeLeft } from "../utils/session";

// Counts down the last minute before someone who is idle is logged out.
// session.js does the logging out.
function IdleWarning({ onLogout }) {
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
      title="Are you still there?"
      text={`You’ll be signed out in ${seconds} ${seconds === 1 ? "second" : "seconds"}.`}
      left={{ label: "Sign out", onClick: onLogout }}
      right={{ label: "Stay signed in", onClick: stay }}
      onClose={stay}
    />
  );
}

export default IdleWarning;
