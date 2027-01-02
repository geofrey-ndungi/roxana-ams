import { useEffect, useId, useState } from "react";
import { CalendarDays, Paperclip, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Busy from "../../components/Busy";
import AlertDialog from "../../components/AlertDialog";
import DatePicker from "../../components/DatePicker";
import Dialog from "../../components/Dialog";
import Segments from "../../components/Segments";
import { formatDate } from "../../utils/format";
import {
  FILE_TYPES,
  MAX_FILE_MB,
  audienceOf,
  byName,
  isoToday,
  joinNames,
  problemOf,
} from "./announcement";
import { withWords } from "../../i18n/words";
import "./AnnouncementSheet.css";

const AUDIENCES = [
  { value: "EVERYONE", label: "announcements.audience.EVERYONE" },
  { value: "TEACHERS", label: "announcements.audience.TEACHERS" },
  { value: "STUDENTS", label: "announcements.audience.STUDENTS" },
  { value: "CLASSES", label: "nav.classes" },
];

// Writes a new announcement, or changes "item".
// ownClasses: a class teacher's classes, or null for the office, which can pick anyone.
function AnnouncementSheet({ item = null, ownClasses = null, onClose, onSaved }) {
  const { t } = useTranslation();
  const formId = useId();
  const [title, setTitle] = useState(item?.title ?? "");
  const [text, setText] = useState(item?.text ?? "");
  const [until, setUntil] = useState(item?.until ?? "");
  const [file, setFile] = useState(null); // a new one from this computer
  const [oldFile, setOldFile] = useState(item?.file ?? "");
  const [audience, setAudience] = useState(ownClasses ? "CLASSES" : "EVERYONE");
  const [picked, setPicked] = useState(
    ownClasses?.length === 1 ? [ownClasses[0].id] : [],
  );
  const [recipients, setRecipients] = useState(null); // { teachers, students, classes }
  const [asking, setAsking] = useState(""); // "send", "discard" or ""
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const today = isoToday();

  const needsRecipients = !item && !ownClasses;
  useEffect(() => {
    if (!needsRecipients) return undefined;
    let isCurrent = true;
    api
      .get("/announcements/recipients/")
      .then(({ data }) => isCurrent && setRecipients(data))
      .catch((requestError) => isCurrent && setError(problemOf(requestError)));
    return () => {
      isCurrent = false;
    };
  }, [needsRecipients]);

  const classes = [...(ownClasses ?? recipients?.classes ?? [])].sort(byName);
  const chosen = classes.filter(({ id }) => picked.includes(id));
  const byClass = audience === "CLASSES";
  const fileName = file?.name ?? oldFile;
  const isChanged = item
    ? title.trim() !== item.title ||
      text.trim() !== item.text ||
      until !== (item.until ?? "") ||
      fileName !== item.file ||
      Boolean(file)
    : Boolean(title.trim() || text.trim() || file);
  const canSave =
    Boolean(title.trim() && text.trim()) &&
    !busy &&
    (item ? isChanged : byClass ? chosen.length > 0 : Boolean(recipients));

  const addFile = (event) => {
    const [next] = event.target.files;
    event.target.value = ""; // so the same file can be chosen again
    if (!next) return;
    if (next.size > MAX_FILE_MB * 1024 * 1024) {
      setError(t("announcements.fileTooBig", { size: MAX_FILE_MB }));
      return;
    }
    setError("");
    setFile(next);
  };

  const removeFile = () => {
    setFile(null);
    setOldFile("");
  };

  const toggleClass = (id) =>
    setPicked(picked.includes(id) ? picked.filter((one) => one !== id) : [...picked, id]);

  const save = async () => {
    setBusy(true);
    setError("");
    const form = new FormData();
    form.append("title", title.trim());
    form.append("text", text.trim());
    form.append("until", until);
    if (file) form.append("file", file);
    else if (item?.file && !oldFile) form.append("remove_file", "true");
    if (!item) {
      form.append("audience", audience);
      if (byClass) chosen.forEach(({ id }) => form.append("classes", id));
    }
    try {
      const { data } = item
        ? await api.patch(`/announcements/${item.id}/`, form)
        : await api.post("/announcements/", form);
      let message = t("announcements.sent");
      if (item) message = t("common.saved");
      else if (ownClasses)
        message = t("announcements.sentToNames", {
          names: joinNames(chosen.map(({ name }) => name)),
        });
      onSaved(data, message);
    } catch (requestError) {
      setAsking("");
      setError(problemOf(requestError));
      setBusy(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    if (!canSave) return;
    if (item) save();
    else setAsking("send");
  };

  const close = () => (isChanged ? setAsking("discard") : onClose());

  const studentsIn = { count: chosen.reduce((sum, one) => sum + one.students, 0) };
  const sendTo = {
    EVERYONE: t("announcements.everyone"),
    TEACHERS: t("common.teacherCountIn", { count: recipients?.teachers ?? 0 }),
    STUDENTS: t("common.studentCountIn", { count: recipients?.students ?? 0 }),
    CLASSES: ownClasses
      ? t("common.studentCountIn", studentsIn)
      : joinNames(chosen.map(({ name }) => name)),
  }[audience];

  const heading = item ? t("announcements.edit") : t("announcements.new");
  // Who it goes to is settled after sending, and for a teacher with one class
  const fixedTo = item ? audienceOf(item) : ownClasses?.length === 1 && ownClasses[0].name;

  return (
    <>
      <Dialog
        bare
        size="sheet"
        className="an-sheet"
        title={heading}
        canClose={!busy}
        closeOnBackdrop={false}
        onClose={close}
      >
        <form noValidate aria-busy={busy} onSubmit={submit}>
          <header className="sheet-head">
            <button type="button" className="ui-link" disabled={busy} onClick={close}>
              {t("common.cancel")}
            </button>
            <h2>{heading}</h2>
            <button type="submit" className="ui-link" disabled={!canSave}>
              <Busy on={busy && Boolean(item)} text={t("common.savingShort")}>
                {t(item ? "common.save" : "announcements.send")}
              </Busy>
            </button>
          </header>

          <div className="an-body">
            <div className="sheet-group">
              <div className="sheet-row an-to">
                <span>{t("announcements.toLabel")}</span>
                {fixedTo ? (
                  <strong>{fixedTo}</strong>
                ) : (
                  !ownClasses && (
                    <Segments
                      label={t("announcements.toLabel")}
                      options={withWords(AUDIENCES)}
                      value={audience}
                      onChange={setAudience}
                    />
                  )
                )}
                {!fixedTo && ownClasses && (
                  <ClassPicker classes={classes} picked={picked} onToggle={toggleClass} />
                )}
              </div>
              {!fixedTo && !ownClasses && byClass && (
                <div className="sheet-row an-classes">
                  <ClassPicker classes={classes} picked={picked} onToggle={toggleClass} />
                </div>
              )}
              <div className="sheet-row">
                <label htmlFor={`${formId}-title`}>{t("printing.pageTitle")}</label>
                <input
                  id={`${formId}-title`}
                  type="text"
                  maxLength={80}
                  autoComplete="off"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </div>
              <textarea
                aria-label={t("announcements.message")}
                placeholder={t("announcements.message")}
                maxLength={5000}
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
            </div>

            {error && (
              <p className="ui-error" role="alert">
                {error}
              </p>
            )}

            <div className="an-tools">
              {fileName ? (
                <span className="an-tool is-set">
                  <Paperclip size={18} strokeWidth={1.8} aria-hidden="true" />
                  <span>{fileName}</span>
                  <button
                    type="button"
                    aria-label={t("announcements.removeFile")}
                    onClick={removeFile}
                  >
                    <X size={16} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                </span>
              ) : (
                <label className="an-tool">
                  <Paperclip size={18} strokeWidth={1.8} aria-hidden="true" />
                  <span>{t("announcements.addFile")}</span>
                  <input type="file" accept={FILE_TYPES} onChange={addFile} />
                </label>
              )}
              <span className={`an-tool ${until ? "is-set" : ""}`}>
                <DatePicker
                  align="start"
                  value={until}
                  min={today}
                  today={today}
                  label={
                    until
                      ? t("announcements.shownUntil", { date: formatDate(until) })
                      : t("announcements.showUntil")
                  }
                  onChange={setUntil}
                >
                  <CalendarDays size={18} strokeWidth={1.8} aria-hidden="true" />
                  {until
                    ? t("announcements.until", { date: formatDate(until, "short") })
                    : t("announcements.showUntil")}
                </DatePicker>
                {until && (
                  <button
                    type="button"
                    aria-label={t("announcements.removeDate")}
                    onClick={() => setUntil("")}
                  >
                    <X size={16} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                )}
              </span>
            </div>
          </div>
        </form>
      </Dialog>

      {asking === "send" && (
        <AlertDialog
          title={t("announcements.askSend", { who: sendTo })}
          text={byClass && !ownClasses ? t("common.studentCount", studentsIn) : title.trim()}
          left={{ label: t("common.cancel"), onClick: () => setAsking("") }}
          right={{
            label: (
              <Busy on={busy} text={t("announcements.sending")}>
                {t("announcements.send")}
              </Busy>
            ),
            onClick: save,
          }}
          busy={busy}
          onClose={() => setAsking("")}
        />
      )}
      {asking === "discard" && (
        <AlertDialog
          title={item ? t("announcements.askDiscardChanges") : t("announcements.askDiscard")}
          left={{ label: t("announcements.keepEditing"), onClick: () => setAsking("") }}
          right={{ label: t("announcements.discard"), onClick: onClose, isDanger: true }}
          onClose={() => setAsking("")}
        />
      )}
    </>
  );
}

function ClassPicker({ classes, picked, onToggle }) {
  const { t } = useTranslation();
  return (
    <div className="an-chips" role="group" aria-label={t("nav.classes")}>
      {classes.map(({ id, name, students }) => (
        <button
          key={id}
          type="button"
          aria-pressed={picked.includes(id)}
          disabled={!students}
          title={students ? undefined : t("announcements.noStudents")}
          onClick={() => onToggle(id)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

export default AnnouncementSheet;
