import Dialog from "../../../components/Dialog";

// Asks before publishing results, for one class or a whole examination.
function ReleaseDialog({
  name,
  message,
  includeRankings,
  onIncludeRankingsChange,
  error,
  busy,
  canRelease = true,
  onConfirm,
  onClose,
}) {
  return (
    <Dialog
      title="Release results?"
      subtitle={name}
      canClose={!busy}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ui-button" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="ui-button is-primary"
            onClick={onConfirm}
            disabled={busy || !canRelease}
          >
            {busy ? "Releasing…" : "Release results"}
          </button>
        </>
      }
    >
      <div className="dialog-fields">
        <p>{message}</p>
        <label className="ui-check">
          <input
            type="checkbox"
            checked={includeRankings}
            onChange={(event) => onIncludeRankingsChange(event.target.checked)}
          />
          Show students their rankings
        </label>
        {error && (
          <p className="ui-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

export default ReleaseDialog;
