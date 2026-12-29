function ConfirmDialog({
  title,
  message,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}) {
  return (
    <div
      className="ex-dialog-overlay ex-confirmation-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onCancel();
        }
      }}
    >
      <section
        className="ex-dialog ex-confirmation-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ex-confirmation-title"
        aria-describedby="ex-confirmation-message"
      >
        <header className="ex-dialog-header">
          <div>
            <h2 id="ex-confirmation-title">{title}</h2>
            <p id="ex-confirmation-message">{message}</p>
          </div>
        </header>
        <p className="ex-confirmation-warning">
          This action cannot be undone.
        </p>
        <footer className="ex-dialog-actions">
          <button
            type="button"
            className="ex-button ex-cancel-button"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="ex-button ex-delete-button"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </footer>
      </section>
    </div>
  );
}

export default ConfirmDialog;
