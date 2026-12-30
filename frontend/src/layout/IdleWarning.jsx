import { useEffect, useId, useRef, useState } from "react";
import Dialog from "../components/Dialog";
import { WARN_BEFORE, staySignedIn, timeLeft } from "../utils/session";
import "./IdleWarning.css";

function Warning({ seconds, onStay, onLogout }) {
  const stayRef = useRef(null);
  const textId = useId();

  // The dialog opens on its first button, but this is the one people want.
  // The blue ring around it waits until someone moves with the Tab key.
  useEffect(() => stayRef.current.focus({ focusVisible: false }), []);

  return (
    <Dialog
      title="Are you still there?"
      role="alertdialog"
      size="small"
      className="idle-warning"
      describedBy={textId}
      onClose={onStay}
      footer={
        <>
          <button type="button" className="idle-warning-button" onClick={onLogout}>
            Sign out
          </button>
          <button
            ref={stayRef}
            type="button"
            className="idle-warning-button"
            onClick={onStay}
          >
            Stay signed in
          </button>
        </>
      }
    >
      <p id={textId} className="idle-warning-text">
        You’ll be signed out in {seconds} {seconds === 1 ? "second" : "seconds"}.
      </p>
    </Dialog>
  );
}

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

  return (
    <Warning
      seconds={seconds}
      onStay={() => {
        staySignedIn();
        setSeconds(null);
      }}
      onLogout={onLogout}
    />
  );
}

export default IdleWarning;
