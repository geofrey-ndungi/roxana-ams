import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import "./Dialog.css";

// A window over the page. The browser keeps the focus inside it, closes it
// with Escape and gives the focus back to the button that opened it.
// size: "normal", "wide", "full", or "small" for a short question with two answers
function Dialog({
  title,
  subtitle,
  size = "normal",
  className = "",
  describedBy,
  role,
  canClose = true,
  closeOnBackdrop = true,
  footer,
  onClose,
  children,
}) {
  const dialogRef = useRef(null);
  const pressedBackdrop = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    if (!dialog.open) dialog.showModal();
    return () => {
      dialog.close();
      opener?.focus?.();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={`dialog is-${size} ${className}`.trim()}
      role={role}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      onCancel={(event) => {
        // The parent decides when to close, by not rendering the dialog.
        event.preventDefault();
        if (canClose) onClose();
      }}
      // Only a press that also starts outside counts, so dragging to select
      // text in a field can't close the window.
      onPointerDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        const isBackdrop =
          pressedBackdrop.current && event.target === event.currentTarget;
        if (isBackdrop && canClose && closeOnBackdrop) onClose();
      }}
    >
      <div className="dialog-body">
        <header className="dialog-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            type="button"
            className="dialog-close"
            aria-label="Close"
            disabled={!canClose}
            onClick={onClose}
          >
            <X size={18} strokeWidth={2.25} aria-hidden="true" />
          </button>
        </header>
        {children}
        {footer && <footer className="dialog-foot">{footer}</footer>}
      </div>
    </dialog>
  );
}

export default Dialog;
