import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Busy from "../../components/Busy";
import AlertDialog from "../../components/AlertDialog";
import Avatar from "../../components/Avatar";
import Dialog from "../../components/Dialog";
import { PhotoButtons } from "./StudentRows";
import { readErrors } from "./studentForm";
import "./EditPersonDialog.css";

// The sheet of "Edit student" and "Edit teacher": Cancel and Save on top, the
// photo, and then the rows.
// form: what useStudentForm gives. before: what it started with.
// onSave: sends the form, and gives back the request.
function EditPersonDialog({ title, savedPhoto, before, form, onSave, onClose, children }) {
  const { t } = useTranslation();
  const { student: person, errors, formRef, change, check, fail } = form;
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);

  // The browser keeps the picture in memory until its address is given back
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const choosePhoto = (file) => {
    // Taking away a photo that was never saved is the same as not touching it
    change({ photo: file ?? (savedPhoto ? null : undefined) });
    setPreview(file ? URL.createObjectURL(file) : null);
  };

  const isSame =
    person.photo === undefined && JSON.stringify(person) === JSON.stringify(before);
  const photo = person.photo === undefined ? savedPhoto : preview;

  const leave = () => {
    if (saving) return;
    if (isSame) onClose();
    else setAsking(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving || isSame || !check()) return;

    setSaving(true);
    try {
      await onSave();
    } catch (requestError) {
      fail(readErrors(requestError, person.guardians, t("common.changesNotSaved")));
      setSaving(false);
    }
  };

  return (
    <>
      <Dialog
        bare
        size="sheet"
        title={title}
        className="edit-person"
        canClose={!saving}
        closeOnBackdrop={false}
        onClose={leave}
      >
        <form className="ns-form" ref={formRef} noValidate onSubmit={handleSubmit}>
          <header className="sheet-head">
            <button type="button" className="ui-link" disabled={saving} onClick={leave}>
              {t("common.cancel")}
            </button>
            <h2>{title}</h2>
            <button
              type="submit"
              className="ui-link"
              disabled={isSame || saving}
              aria-busy={saving}
            >
              <Busy on={saving} text={t("common.saving")}>
                {t("common.save")}
              </Busy>
            </button>
          </header>
          {errors.form && (
            <p className="ui-error ep-error" role="alert">
              {errors.form}
            </p>
          )}

          <div className="ep-body">
            <div className="ep-photo">
              <Avatar
                name={`${person.first_name} ${person.last_name}`}
                photo={photo}
                size="large"
              />
              <PhotoButtons hasPhoto={Boolean(photo)} onChange={choosePhoto} />
              {errors.photo && (
                <p className="ui-error" role="alert">
                  {errors.photo}
                </p>
              )}
            </div>
            {children}
          </div>
        </form>
      </Dialog>

      {asking && (
        <AlertDialog
          title={t("announcements.askDiscardChanges")}
          left={{ label: t("students.discard"), onClick: onClose, isDanger: true }}
          right={{ label: t("announcements.keepEditing"), onClick: () => setAsking(false) }}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}

export default EditPersonDialog;
