import { X } from "lucide-react";

// Asks before publishing results, for one class or a whole examination.
function ReleaseDialog({
  title,
  name,
  description,
  summary,
  term,
  includeRankings,
  onIncludeRankingsChange,
  error,
  busy,
  canRelease = true,
  onConfirm,
  onClose,
}) {
  return (
    <div
      className="ex-dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <section
        className="ex-dialog ex-release-confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ex-release-dialog-title"
      >
        <header className="ex-dialog-header">
          <div>
            <h2 id="ex-release-dialog-title">{title}</h2>
            <p className="ex-release-confirm-name">{name}</p>
          </div>
          <button
            type="button"
            className="ex-dialog-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>
        </header>
        <p className="ex-release-confirm-description">{description}</p>
        <div className="ex-release-confirm-summary">
          <strong>{summary}</strong>
          <span>{term}</span>
        </div>
        <label className="ex-release-confirm-rankings">
          <input
            type="checkbox"
            checked={includeRankings}
            onChange={(event) => onIncludeRankingsChange(event.target.checked)}
          />
          Include student rankings in released results
        </label>
        {error && <p className="ex-dialog-error" role="alert">{error}</p>}
        <footer className="ex-dialog-actions">
          <button
            type="button"
            className="ex-button ex-cancel-button"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="ex-button ex-create-button"
            onClick={onConfirm}
            disabled={busy || !canRelease}
          >
            {busy ? "Releasing…" : "Release results"}
          </button>
        </footer>
      </section>
    </div>
  );
}

export default ReleaseDialog;
