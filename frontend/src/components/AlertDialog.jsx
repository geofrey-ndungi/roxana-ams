import { useEffect, useId, useRef } from "react";
import Dialog from "./Dialog";
import "./AlertDialog.css";

// A short question with two answers. The safe one is bold, and is also what
// Enter and Escape do.
function AlertDialog({ title, text, leaveLabel, stayLabel, danger = false, onLeave, onStay }) {
  const stayRef = useRef(null);
  const textId = useId();

  // The dialog opens on its first button, but this is the one people want.
  // The blue ring around it waits until someone moves with the Tab key.
  useEffect(() => stayRef.current.focus({ focusVisible: false }), []);

  return (
    <Dialog
      bare
      title={title}
      role="alertdialog"
      className="alert"
      describedBy={text ? textId : undefined}
      onClose={onStay}
    >
      <div className="alert-text">
        <h2>{title}</h2>
        {text && <p id={textId}>{text}</p>}
      </div>
      <div className="alert-buttons">
        <button type="button" className={danger ? "is-danger" : undefined} onClick={onLeave}>
          {leaveLabel}
        </button>
        <button ref={stayRef} type="button" onClick={onStay}>
          {stayLabel}
        </button>
      </div>
    </Dialog>
  );
}

export default AlertDialog;
