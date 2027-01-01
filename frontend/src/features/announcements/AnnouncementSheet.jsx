import { useEffect, useId, useState } from "react";
import { CalendarDays, Paperclip, X } from "lucide-react";
import api from "../../api/axios";
import AlertDialog from "../../components/AlertDialog";
import DatePicker from "../../components/DatePicker";
import Dialog from "../../components/Dialog";
import Segments from "../../components/Segments";
import { formatDate, plural } from "../../utils/format";
import {
  FILE_TYPES,
  MAX_FILE_MB,
  audienceOf,
  byName,
  isoToday,
  joinNames,
  problemOf,
} from "./announcement";
import "./AnnouncementSheet.css";

const AUDIENCES = [
  { value: "EVERYONE", label: "Everyone" },
  { value: "TEACHERS", label: "Teachers" },
  { value: "STUDENTS", label: "Students" },
  { value: "CLASSES", label: "Classes" },
];

// Writes a new announcement, or changes "item".
// ownClasses: a class teacher's classes, or null for the office, which can pick anyone.
function AnnouncementSheet({ item = null, ownClasses = null, onClose, onSaved }) {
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
      setError(`The file is larger than ${MAX_FILE_MB} MB`);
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
      let message = "Sent";
      if (item) message = "Saved";
      else if (ownClasses) message = `Sent to ${joinNames(chosen.map(({ name }) => name))}`;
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

  const students = plural(
    chosen.reduce((sum, one) => sum + one.students, 0),
    "student",
  );
  const sendTo = {
    EVERYONE: "everyone",
    TEACHERS: plural(recipients?.teachers ?? 0, "teacher"),
    STUDENTS: plural(recipients?.students ?? 0, "student"),
    CLASSES: ownClasses ? students : joinNames(chosen.map(({ name }) => name)),
  }[audience];

  const heading = item ? "Edit announcement" : "New announcement";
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
              Cancel
            </button>
            <h2>{heading}</h2>
            <button type="submit" className="ui-link" disabled={!canSave}>
              {item ? (busy ? "Saving" : "Save") : "Send"}
            </button>
          </header>

          <div className="an-body">
            <div className="sheet-group">
              <div className="sheet-row an-to">
                <span>To</span>
                {fixedTo ? (
                  <strong>{fixedTo}</strong>
                ) : (
                  !ownClasses && (
                    <Segments
                      label="To"
                      options={AUDIENCES}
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
                <label htmlFor={`${formId}-title`}>Title</label>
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
                aria-label="Message"
                placeholder="Message"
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
                  <button type="button" aria-label="Remove file" onClick={removeFile}>
                    <X size={16} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                </span>
              ) : (
                <label className="an-tool">
                  <Paperclip size={18} strokeWidth={1.8} aria-hidden="true" />
                  <span>Add file</span>
                  <input type="file" accept={FILE_TYPES} onChange={addFile} />
                </label>
              )}
              <span className={`an-tool ${until ? "is-set" : ""}`}>
                <DatePicker
                  align="start"
                  value={until}
                  min={today}
                  today={today}
                  label={until ? `Shown until ${formatDate(until)}` : "Show until"}
                  onChange={setUntil}
                >
                  <CalendarDays size={18} strokeWidth={1.8} aria-hidden="true" />
                  {until ? `Until ${formatDate(until, "short")}` : "Show until"}
                </DatePicker>
                {until && (
                  <button type="button" aria-label="Remove date" onClick={() => setUntil("")}>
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
          title={`Send to ${sendTo}?`}
          text={byClass && !ownClasses ? students : title.trim()}
          left={{ label: "Cancel", onClick: () => setAsking("") }}
          right={{ label: busy ? "Sending" : "Send", onClick: save }}
          busy={busy}
          onClose={() => setAsking("")}
        />
      )}
      {asking === "discard" && (
        <AlertDialog
          title={item ? "Discard changes?" : "Discard this announcement?"}
          left={{ label: "Keep editing", onClick: () => setAsking("") }}
          right={{ label: "Discard", onClick: onClose, isDanger: true }}
          onClose={() => setAsking("")}
        />
      )}
    </>
  );
}

function ClassPicker({ classes, picked, onToggle }) {
  return (
    <div className="an-chips" role="group" aria-label="Classes">
      {classes.map(({ id, name, students }) => (
        <button
          key={id}
          type="button"
          aria-pressed={picked.includes(id)}
          disabled={!students}
          title={students ? undefined : "No students yet"}
          onClick={() => onToggle(id)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

export default AnnouncementSheet;
