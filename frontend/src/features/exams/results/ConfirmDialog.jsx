import Dialog from "../../../components/Dialog";

function ConfirmDialog({ title, message, confirmLabel, busy, onConfirm, onCancel }) {
  return (
    <Dialog
      title={title}
      size="small"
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
            className="ui-button is-delete"
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p>{message} You can’t undo this.</p>
    </Dialog>
  );
}

export default ConfirmDialog;
