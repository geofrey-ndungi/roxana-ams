import { useEffect, useId, useRef } from "react";
import Dialog from "./Dialog";
import "./AlertDialog.css";

// A short question with two answers. The one on the right is bold, and is what
// Enter does, unless it deletes something.
// left and right: { label, onClick, isDanger }
// onClose: what Escape and a click outside do, which has to be the safe answer
function AlertDialog({ title, text, left, right, busy = false, onClose }) {
  const enterRef = useRef(null);
  const textId = useId();

  // The dialog opens on its first button, but this is the one people want.
  // The blue ring around it waits until someone moves with the Tab key.
  useEffect(() => enterRef.current.focus({ focusVisible: false }), []);

  const button = ({ label, onClick, isDanger }, ref) => (
    <button
      ref={ref}
      type="button"
      className={isDanger ? "is-danger" : undefined}
      disabled={busy}
      onClick={onClick}
    >
      {label}
    </button>
  );

  return (
    <Dialog
      bare
      title={title}
      role="alertdialog"
      className="alert"
      describedBy={text ? textId : undefined}
      canClose={!busy}
      onClose={onClose}
    >
      <div className="alert-text">
        <h2>{title}</h2>
        {text && <p id={textId}>{text}</p>}
      </div>
      <div className="alert-buttons" aria-busy={busy}>
        {button(left, right.isDanger ? enterRef : null)}
        {button(right, right.isDanger ? null : enterRef)}
      </div>
    </Dialog>
  );
}

export default AlertDialog;
