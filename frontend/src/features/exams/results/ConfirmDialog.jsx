import Dialog from "../../../components/Dialog";

function ConfirmDialog({ title, message, confirmLabel, busy, onConfirm, onCancel }) {
  return (
    <Dialog
      title={title}
      role="alertdialog"
      canClose={!busy}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="ui-button" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="ui-button is-danger"
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p>{message} This can’t be undone.</p>
    </Dialog>
  );
}

export default ConfirmDialog;
