import { useState, useEffect, useRef } from "react";
import logo from "../../assets/logo.png"; // the same logo file the sidebar uses
import CustomDropdown from "../../components/CustomDropdown";
import Dialog from "../../components/Dialog";
import "./PrintTimetableDialog.css";

const STORAGE_KEY = "timetable-print-options";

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

// The choices from last time are remembered on this computer
const loadOptions = () => {
  try {
    return { ...DEFAULT_OPTIONS, ...JSON.parse(localStorage.getItem(STORAGE_KEY)) };
  } catch {
    return DEFAULT_OPTIONS;
  }
};

const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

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
  const [classId, setClassId] = useState(
    currentClassId ?? (classes[0] ? classes[0].id : "")
  );
  const [teacherId, setTeacherId] = useState(teachers[0] ? teachers[0].id : "");
  const [step, setStep] = useState("options"); // "options" or "preview"
  const [pdf, setPdf] = useState(null); // { url, filename }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const frameRef = useRef(null);

  const setOption = (key, value) =>
    setOptions((previous) => ({ ...previous, [key]: value }));

  // Free the browser's copy of the PDF when it is replaced or the window closes
  useEffect(() => {
    return () => {
      if (pdf) URL.revokeObjectURL(pdf.url);
    };
  }, [pdf]);

  // Works out the pages to print from the choices made
  const buildPages = () => {
    const withTerm = (name) => (termLabel ? `${name} - ${termLabel}` : name);

    const classPage = (name, classLessons) => ({
      view: "class",
      title: options.title || "Class Timetable",
      subtitle: withTerm(name),
      lessons: classLessons,
    });

    const teacherPage = (name, teacherLessons) => ({
      view: "teacher",
      title: options.title || "Teacher Timetable",
      subtitle: withTerm(name),
      lessons: teacherLessons,
    });

    if (mode === "student") return [classPage(ownerName, lessons)];
    if (mode === "teacher") return [teacherPage(ownerName, lessons)];

    // An administrator
    if (scope === "class") {
      const chosen = classes.find((c) => c.id === Number(classId));
      return chosen
        ? [classPage(chosen.name, lessons.filter((l) => l.school_class === chosen.id))]
        : [];
    }

    if (scope === "teacher") {
      const chosen = teachers.find((t) => t.id === Number(teacherId));
      return chosen
        ? [teacherPage(chosen.name, lessons.filter((l) => l.teacher === chosen.id))]
        : [];
    }

    // "All": one page each, skipping any with no lessons at all
    if (scope === "allClasses") {
      return classes
        .map((c) => classPage(c.name, lessons.filter((l) => l.school_class === c.id)))
        .filter((page) => page.lessons.length > 0);
    }

    return teachers
      .map((t) => teacherPage(t.name, lessons.filter((l) => l.teacher === t.id)))
      .filter((page) => page.lessons.length > 0);
  };

  const handleCreate = async () => {
    const pages = buildPages();

    if (pages.length === 0) {
      setError("There are no lessons to print yet.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(options));
      } catch {
        // Remembering the choices is a bonus, so a failure here is fine
      }

      // The PDF code is loaded only now, so it doesn't slow the rest of the app
      const { buildTimetablePdf } = await import("./timetablePdf");
      const blob = await buildTimetablePdf({
        periods,
        pages,
        options,
        logoUrl: logo,
      });

      const base =
        pages.length === 1
          ? pages[0].subtitle
          : `all ${scope === "allTeachers" ? "teachers" : "classes"} ${termLabel}`;

      setPdf({
        url: URL.createObjectURL(blob),
        filename: `timetable-${slug(base)}.pdf`,
      });
      setStep("preview");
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

  const checkbox = (key, label) => (
    <label className="ui-check">
      <input
        type="checkbox"
        checked={options[key]}
        onChange={(event) => setOption(key, event.target.checked)}
      />
      {label}
    </label>
  );

  if (step === "preview") {
    return (
      <Dialog
        title="Timetable PDF"
        size="full"
        closeOnBackdrop={false}
        onClose={onClose}
        footer={
          <>
            <button
              type="button"
              className="ui-button is-start"
              onClick={() => setStep("options")}
            >
              Change options
            </button>
            <a className="ui-button" href={pdf.url} target="_blank" rel="noreferrer">
              Open in new tab
            </a>
            <a className="ui-button" href={pdf.url} download={pdf.filename}>
              Download
            </a>
            <button type="button" className="ui-button is-primary" onClick={handlePrint}>
              Print
            </button>
          </>
        }
      >
        <iframe
          ref={frameRef}
          className="pd-frame"
          src={pdf.url}
          title="Timetable preview"
        />
        <p className="pd-hint">No preview on this phone? Use Download.</p>
      </Dialog>
    );
  }

  return (
    <Dialog
      title="Print timetable"
      size="wide"
      canClose={!busy}
      closeOnBackdrop={false}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="ui-button"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className="ui-button is-primary"
            onClick={handleCreate}
            disabled={busy}
            aria-busy={busy}
          >
            {busy ? "Creating…" : "Create PDF"}
          </button>
        </>
      }
    >
      <div className="dialog-fields">
        {mode === "admin" && (
          <div className="pd-grid">
            <div className="ui-label">
              <label htmlFor="pd-scope">What to print</label>
              <CustomDropdown
                id="pd-scope"
                label="What to print"
                value={scope}
                onChange={setScope}
                options={[
                  { value: "class", label: "One class" },
                  { value: "allClasses", label: "All classes" },
                  { value: "teacher", label: "One teacher" },
                  { value: "allTeachers", label: "All teachers" },
                ]}
              />
            </div>

            {scope === "class" && (
              <div className="ui-label">
                <label htmlFor="pd-class">Class</label>
                <CustomDropdown
                  id="pd-class"
                  label="Class to print"
                  value={classId}
                  onChange={setClassId}
                  placeholder="No classes available"
                  options={classes.map((schoolClass) => ({
                    value: String(schoolClass.id),
                    label: schoolClass.name,
                  }))}
                />
              </div>
            )}

            {scope === "teacher" && (
              <div className="ui-label">
                <label htmlFor="pd-teacher">Teacher</label>
                <CustomDropdown
                  id="pd-teacher"
                  label="Teacher to print"
                  value={teacherId}
                  onChange={setTeacherId}
                  placeholder="No teachers available"
                  options={teachers.map((teacher) => ({
                    value: String(teacher.id),
                    label: teacher.name,
                  }))}
                />
              </div>
            )}
          </div>
        )}

        <div className="pd-grid">
          <label className="ui-label">
            School name
            <input
              type="text"
              className="ui-field"
              maxLength={60}
              value={options.schoolName}
              onChange={(e) => setOption("schoolName", e.target.value)}
            />
          </label>
          <label className="ui-label">
            Title
            <input
              type="text"
              className="ui-field"
              maxLength={60}
              placeholder="Automatic"
              value={options.title}
              onChange={(e) => setOption("title", e.target.value)}
            />
          </label>
        </div>

        <div className="pd-checks">
          {checkbox("showLogo", "School logo")}
          {checkbox("showTeacher", "Teacher names on class timetables")}
          {checkbox("showRoom", "Rooms")}
          {checkbox("merge", "Join double lessons")}
          {checkbox("showDate", "Date printed")}
        </div>

        <div className="pd-grid">
          <div className="ui-label">
            <label htmlFor="pd-paper">Paper</label>
            <CustomDropdown
              id="pd-paper"
              label="Paper"
              value={options.paper}
              onChange={(value) => setOption("paper", value)}
              options={[
                { value: "a4", label: "A4" },
                { value: "a3", label: "A3" },
                { value: "letter", label: "Letter" },
              ]}
            />
          </div>
          <div className="ui-label">
            <label htmlFor="pd-orientation">Direction</label>
            <CustomDropdown
              id="pd-orientation"
              label="Direction"
              value={options.orientation}
              onChange={(value) => setOption("orientation", value)}
              options={[
                { value: "landscape", label: "Landscape" },
                { value: "portrait", label: "Portrait" },
              ]}
            />
          </div>
          <div className="ui-label">
            <label htmlFor="pd-colour">Colours</label>
            <CustomDropdown
              id="pd-colour"
              label="Colours"
              value={options.colour ? "colour" : "bw"}
              onChange={(value) => setOption("colour", value === "colour")}
              options={[
                { value: "colour", label: "Colour" },
                { value: "bw", label: "Black and white" },
              ]}
            />
          </div>
        </div>

        <label className="ui-label">
          Footer note (optional)
          <input
            type="text"
            className="ui-field"
            maxLength={120}
            placeholder="Timetable subject to change"
            value={options.note}
            onChange={(e) => setOption("note", e.target.value)}
          />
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

export default PrintTimetableDialog;
