import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Download, SquareArrowOutUpRight } from "lucide-react";
import logo from "../../assets/logo.png"; // the same logo file the sidebar uses
import CustomDropdown from "../../components/CustomDropdown";
import Dialog from "../../components/Dialog";
import Segments from "../../components/Segments";
import Switch from "../../components/Switch";
import { readPreference, savePreference } from "../../utils/preferences";
import SheetPreview from "./SheetPreview";
import "./PrintTimetableDialog.css";

const DEFAULT_OPTIONS = {
  schoolName: "Roxana School",
  title: "", // blank = "Class Timetable" or "Teacher Timetable"
  note: "",
  showLogo: true,
  showTeacher: true,
  showRoom: true,
  merge: true,
  colour: true,
  paper: "a4",
  orientation: "landscape",
  showDate: true,
};

const SCOPES = [
  { value: "class", label: "One class" },
  { value: "allClasses", label: "All classes" },
  { value: "teacher", label: "One teacher" },
  { value: "allTeachers", label: "All teachers" },
];

const PAPERS = [
  { value: "a4", label: "A4" },
  { value: "a3", label: "A3" },
  { value: "letter", label: "Letter" },
];

const DIRECTIONS = [
  { value: "landscape", label: "Landscape" },
  { value: "portrait", label: "Portrait" },
];

const COLOURS = [
  { value: "colour", label: "Colour" },
  { value: "black", label: "Black" },
];

// The choices from last time are remembered on this computer
const loadOptions = () => {
  try {
    return { ...DEFAULT_OPTIONS, ...JSON.parse(readPreference("printing")) };
  } catch {
    return DEFAULT_OPTIONS;
  }
};

const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const toOptions = (list) =>
  list.map(({ id, name }) => ({ value: String(id), label: name }));

function ChoiceRow({ label, ...dropdown }) {
  const id = useId();
  return (
    <div className="sheet-row">
      <label htmlFor={id}>{label}</label>
      <CustomDropdown id={id} label={label} {...dropdown} />
    </div>
  );
}

function SegmentRow({ label, ...segments }) {
  return (
    <div className="sheet-row">
      <span>{label}</span>
      <Segments label={label} {...segments} />
    </div>
  );
}

function SwitchRow({ label, ...input }) {
  return (
    <div className="sheet-row is-switch">
      <span>{label}</span>
      <Switch label={label} {...input} />
    </div>
  );
}

function TextRow({ label, onChange, ...input }) {
  const id = useId();
  return (
    <div className="sheet-row">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        autoComplete="off"
        placeholder="Optional"
        onChange={(event) => onChange(event.target.value)}
        {...input}
      />
    </div>
  );
}

// mode: "admin" can choose what to print. "teacher" and "student" print their own.
function PrintTimetableDialog({
  mode,
  periods,
  lessons,
  termLabel,
  classes = [],
  teachers = [],
  currentClassId = null,
  ownerName = "",
  onClose,
}) {
  const [options, setOptions] = useState(loadOptions);
  const [scope, setScope] = useState("class"); // admin only
  const [classId, setClassId] = useState(currentClassId ?? classes[0]?.id ?? "");
  const [teacherId, setTeacherId] = useState(teachers[0]?.id ?? "");
  const [pdf, setPdf] = useState(null); // { url, filename } once it is made
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const frameRef = useRef(null);

  const isAdmin = mode === "admin";
  const isAll = isAdmin && scope.startsWith("all");
  const isForTeacher = isAdmin ? /teacher/i.test(scope) : mode === "teacher";
  const view = isForTeacher ? "teacher" : "class";

  // Free the browser's copy of the PDF when it is replaced or the window closes
  useEffect(() => {
    return () => {
      if (pdf) URL.revokeObjectURL(pdf.url);
    };
  }, [pdf]);

  // Whose timetables to print, one page each
  const owners = useMemo(() => {
    if (!isAdmin) return [{ name: ownerName, lessons }];
    const people = view === "class" ? classes : teachers;
    const chosenId = Number(view === "class" ? classId : teacherId);
    const key = view === "class" ? "school_class" : "teacher";
    return people
      .filter((person) => isAll || person.id === chosenId)
      .map((person) => ({
        name: person.name,
        lessons: lessons.filter((lesson) => lesson[key] === person.id),
      }))
      .filter((owner) => !isAll || owner.lessons.length > 0);
  }, [isAdmin, isAll, view, classes, teachers, classId, teacherId, ownerName, lessons]);

  const autoTitle = isForTeacher ? "Teacher Timetable" : "Class Timetable";
  const pages = owners.map((owner) => ({
    view,
    title: options.title.trim() || autoTitle,
    subtitle: [owner.name, termLabel].filter(Boolean).join(" - "),
    lessons: owner.lessons,
  }));

  // Changes one thing. A message about the last try no longer applies.
  const change = (setValue) => (value) => {
    setValue(value);
    setError("");
  };
  const bind = (key) => ({
    value: options[key],
    onChange: change((value) =>
      setOptions((previous) => ({ ...previous, [key]: value }))
    ),
  });
  const bindSwitch = (key) => {
    const { value, onChange } = bind(key);
    return { checked: value, onChange };
  };

  const handleCreate = async () => {
    if (!owners.some((owner) => owner.lessons.length > 0)) {
      setError("There are no lessons to print yet.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      try {
        savePreference("printing", JSON.stringify(options));
      } catch {
        // Remembering the choices is a bonus, so a failure here is fine
      }

      // The PDF code is loaded only now, so it doesn't slow the rest of the app
      const { buildTimetablePdf } = await import("./timetablePdf");
      const blob = await buildTimetablePdf({ periods, pages, options, logoUrl: logo });

      const name = isAll
        ? `all ${view === "teacher" ? "teachers" : "classes"}`
        : owners[0].name;
      setPdf({
        url: URL.createObjectURL(blob),
        filename: `timetable-${slug(`${name} ${termLabel}`)}.pdf`,
      });
    } catch (err) {
      setError("Couldn't create the PDF. Please try again.");
      console.error(err);
    } finally {
      setBusy(false);
    }
  };

  const handlePrint = () => {
    const frame = frameRef.current?.contentWindow;
    if (frame) {
      frame.focus();
      frame.print();
    }
  };

  if (pdf) {
    return (
      <Dialog
        key="pdf"
        bare
        size="sheet"
        className="print-timetable"
        title="Timetable PDF"
        closeOnBackdrop={false}
        onClose={onClose}
      >
        <header className="sheet-head">
          <button type="button" className="ui-link" onClick={() => setPdf(null)}>
            Back
          </button>
          <h2>Timetable PDF</h2>
          <button type="button" className="ui-link" onClick={handlePrint}>
            Print
          </button>
        </header>
        <iframe
          ref={frameRef}
          className="pd-frame"
          src={pdf.url}
          title="Timetable preview"
        />
        <footer className="pd-foot">
          <a className="ui-button is-white" href={pdf.url} target="_blank" rel="noreferrer">
            <SquareArrowOutUpRight size={18} strokeWidth={1.8} aria-hidden="true" />
            Open in new tab
          </a>
          <a className="ui-button is-white" href={pdf.url} download={pdf.filename}>
            <Download size={18} strokeWidth={1.8} aria-hidden="true" />
            Download
          </a>
        </footer>
      </Dialog>
    );
  }

  const paperName = PAPERS.find(({ value }) => value === options.paper)?.label;

  return (
    <Dialog
      key="options"
      bare
      size="sheet"
      className="print-timetable"
      title="Print timetable"
      canClose={!busy}
      closeOnBackdrop={false}
      onClose={onClose}
    >
      <header className="sheet-head">
        <button type="button" className="ui-link" disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <h2>Print timetable</h2>
        <button
          type="button"
          className="ui-link"
          disabled={busy}
          aria-busy={busy}
          onClick={handleCreate}
        >
          {busy ? "Creating…" : "Create PDF"}
        </button>
      </header>

      <div className={`pd-body ${isAdmin ? "is-admin" : ""}`}>
        <div className="pd-view">
          {pages.length > 0 ? (
            <SheetPreview
              page={pages[0]}
              pageCount={pages.length}
              periods={periods}
              options={options}
              logo={logo}
              label={`Preview: ${pages[0].subtitle}, ${paperName}, ${options.orientation}, ${
                options.colour ? "colour" : "black and white"
              }`}
            />
          ) : (
            <p>No lessons yet</p>
          )}
          {isAll && pages.length > 0 && <p>Page 1 of {pages.length}</p>}
        </div>

        <div className="pd-options">
          {error && (
            <p className="ui-error" role="alert">
              {error}
            </p>
          )}

          {isAdmin && (
            <section className="sheet-group" aria-label="What to print">
              <ChoiceRow
                label="Print"
                options={SCOPES}
                value={scope}
                onChange={change(setScope)}
              />
              {scope === "class" && (
                <ChoiceRow
                  label="Class"
                  placeholder="No classes yet"
                  options={toOptions(classes)}
                  value={classId}
                  onChange={change(setClassId)}
                />
              )}
              {scope === "teacher" && (
                <ChoiceRow
                  label="Teacher"
                  placeholder="No teachers yet"
                  options={toOptions(teachers)}
                  value={teacherId}
                  onChange={change(setTeacherId)}
                />
              )}
            </section>
          )}

          <section className="sheet-group" aria-label="Page">
            <ChoiceRow label="Paper" options={PAPERS} {...bind("paper")} />
            <SegmentRow label="Direction" options={DIRECTIONS} {...bind("orientation")} />
            <SegmentRow
              label="Colours"
              options={COLOURS}
              value={options.colour ? "colour" : "black"}
              onChange={(value) => bind("colour").onChange(value === "colour")}
            />
          </section>

          <section className="sheet-group" aria-label="Show">
            <SwitchRow label="School logo" {...bindSwitch("showLogo")} />
            {view === "class" && (
              <SwitchRow label="Teacher names" {...bindSwitch("showTeacher")} />
            )}
            <SwitchRow label="Rooms" {...bindSwitch("showRoom")} />
            <SwitchRow label="Join double lessons" {...bindSwitch("merge")} />
            <SwitchRow label="Date printed" {...bindSwitch("showDate")} />
          </section>

          <section className="sheet-group" aria-label="Words on the page">
            <TextRow
              label="Title"
              maxLength={60}
              {...bind("title")}
              placeholder={autoTitle}
            />
            <TextRow label="School name" maxLength={60} {...bind("schoolName")} />
            <TextRow label="Footer note" maxLength={120} {...bind("note")} />
          </section>
        </div>
      </div>
    </Dialog>
  );
}

export default PrintTimetableDialog;
