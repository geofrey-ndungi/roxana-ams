import { useState, useEffect } from "react";
import { ChevronsUpDown, Printer } from "lucide-react";
import { Navigate, useOutletContext } from "react-router-dom";
import CustomDropdown from "../../components/CustomDropdown";
import Dialog from "../../components/Dialog";
import PrintTimetableDialog from "./PrintTimetableDialog";
import TimetableCalendar from "./TimetableCalendar";
import { DAYS, placeLabel, timeLabel } from "./timetable";
import api from "../../api/axios";
import "./Timetable.css";



// Django's own admin site, where terms, classes and subjects are created for now.
const ADMIN_URL = `http://${window.location.hostname}:8000/admin/`;

// "TERM_1" becomes "Term 1"
const prettyTermName = (name) => {
  const text = name.replace("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};


// The dialog that opens when you click a box
function LessonEditor({
  slot,
  className,
  termId,
  classId,
  subjects,
  teachers,
  busy,
  nextPeriod,
  nextPeriodOccupied,
  busyForDouble,
  onClose,
  onSaved,
  onCleared,
}) {
  const { day, period, lesson } = slot;

  const [subjectId, setSubjectId] = useState(lesson ? String(lesson.subject) : "");
  const [teacherId, setTeacherId] = useState(lesson ? String(lesson.teacher) : "");
  const [room, setRoom] = useState(lesson ? lesson.room : "");
  const [isDouble, setIsDouble] = useState(Boolean(lesson?.is_double));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const dayLabel = DAYS.find((d) => d.value === day).label;

  const handleSave = async () => {
    if (!subjectId || !teacherId) {
      setError("Choose a subject and a teacher.");
      return;
    }
    if (isDouble && nextPeriodOccupied) {
      setError("The next period is already assigned to this class.");
      return;
    }
    if (isDouble && busyForDouble[teacherId]) {
      const teacherName = teachers.find(
        (teacher) => String(teacher.id) === teacherId
      )?.name;
      setError(`${teacherName} is already teaching another class in the next period.`);
      return;
    }

    setSaving(true);
    setError("");

    try {
      const response = await api.post("/lessons/save-cell/", {
        term: termId,
        school_class: classId,
        day,
        period: period.id,
        subject: Number(subjectId),
        teacher: Number(teacherId),
        room,
        is_double: isDouble,
      });
      onSaved(response.data);
    } catch (err) {
      // Show the server's own message when it sent one
      setError(
        err.response?.data?.detail || "Couldn't save this lesson. Please try again."
      );
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    setError("");

    try {
      await api.delete(`/lessons/${lesson.id}/`);
      onCleared(lesson.id);
    } catch {
      setError("Couldn't clear this lesson. Please try again.");
      setSaving(false);
    }
  };

  return (
    <Dialog
      title={`${dayLabel}, ${period.name}`}
      subtitle={`${className}, ${timeLabel(period.start_time)} to ${timeLabel(period.end_time)}`}
      canClose={!saving}
      onClose={onClose}
      footer={
        <>
          {lesson && (
            <button
              type="button"
              className="ui-button is-danger is-start"
              onClick={handleClear}
              disabled={saving}
            >
              Clear lesson
            </button>
          )}
          <button
            type="button"
            className="ui-button"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="button"
            className="ui-button is-primary"
            onClick={handleSave}
            disabled={saving}
            aria-busy={saving}
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <div className="dialog-fields">
        <div className="ui-label">
          <label htmlFor="tt-subject">Subject</label>
          <CustomDropdown
            id="tt-subject"
            label="Subject"
            value={subjectId}
            onChange={setSubjectId}
            placeholder="Choose a subject"
            autoFocus
            options={subjects.map((subject) => ({
              value: String(subject.id),
              label: subject.name,
            }))}
          />
        </div>

        {nextPeriod && (
          <>
            <label className="ui-check">
              <input
                type="checkbox"
                checked={isDouble}
                onChange={(event) => setIsDouble(event.target.checked)}
                disabled={saving || (nextPeriodOccupied && !isDouble)}
              />
              Double lesson, until {timeLabel(nextPeriod.end_time)}
            </label>
            {nextPeriodOccupied && (
              <p className="tt-hint">
                {nextPeriod.name} already has a lesson for this class.
              </p>
            )}
          </>
        )}

        <div className="ui-label">
          <label htmlFor="tt-teacher">Teacher</label>
          <CustomDropdown
            id="tt-teacher"
            label="Teacher"
            value={teacherId}
            onChange={setTeacherId}
            placeholder="Choose a teacher"
            options={teachers.map((teacher) => {
              const busyIn = busy[teacher.id];
              const busyInNext = isDouble && busyForDouble[teacher.id];

              return {
                value: String(teacher.id),
                disabled: Boolean(busyIn || busyInNext),
                label: `${teacher.name}${
                  busyIn
                    ? ` (teaching ${busyIn})`
                    : busyInNext
                      ? ` (teaching ${busyInNext} next period)`
                      : ""
                }`,
              };
            })}
          />
        </div>

        <label className="ui-label">
          Room (optional)
          <input
            type="text"
            className="ui-field"
            maxLength={50}
            placeholder="Room 3"
            value={room}
            onChange={(e) => setRoom(e.target.value)}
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

function Timetable() {
  const { user } = useOutletContext();
  const isAdmin = user?.role === "ADMIN";

  const [setup, setSetup] = useState(null); // terms, classes, periods, ...
  const [setupError, setSetupError] = useState("");
  const [termId, setTermId] = useState(null);
  const [classId, setClassId] = useState(null);
  const [lessons, setLessons] = useState([]); // every lesson in the chosen term
  const [lessonsLoading, setLessonsLoading] = useState(false);
  const [lessonsError, setLessonsError] = useState("");
  const [editing, setEditing] = useState(null); // the box being edited
  const [printing, setPrinting] = useState(false);

  // 1. Load everything the page needs once: terms, classes, periods...
  useEffect(() => {
    if (!isAdmin) return;

    const loadSetup = async () => {
      try {
        const [terms, years, classes, periods, subjects, teachers] =
          await Promise.all([
            api.get("/terms/"),
            api.get("/academic-years/"),
            api.get("/school-classes/"),
            api.get("/periods/"),
            api.get("/subjects/"),
            api.get("/teachers/"),
          ]);

        setSetup({
          terms: terms.data,
          years: years.data,
          classes: classes.data,
          periods: periods.data,
          subjects: subjects.data,
          teachers: teachers.data,
        });

        // Start on the term that today falls inside, if there is one
        const today = new Date().toLocaleDateString("en-CA");
        const current =
          terms.data.find((t) => t.start_date <= today && today <= t.end_date) ||
          terms.data.find((t) => t.is_active) ||
          terms.data[0];

        setTermId(current ? current.id : null);
        setClassId(classes.data.length ? classes.data[0].id : null);
      } catch (err) {
        setSetupError("Failed to load the timetable.");
        console.error(err);
      }
    };

    loadSetup();
  }, [isAdmin]);

  // 2. Every time the term changes, load all of that term's lessons
  useEffect(() => {
    if (!isAdmin || !termId) return;

    // If you switch terms quickly, an older answer could arrive after a
    // newer one. "cancelled" makes the older answer get ignored.
    let cancelled = false;

    const loadLessons = async () => {
      setLessonsLoading(true);
      setLessonsError("");
      setLessons([]);

      try {
        const response = await api.get(`/lessons/?term=${termId}`);
        if (!cancelled) setLessons(response.data);
      } catch (err) {
        if (!cancelled) setLessonsError("Couldn't load the lessons for this term.");
        console.error(err);
      } finally {
        if (!cancelled) setLessonsLoading(false);
      }
    };

    loadLessons();

    return () => {
      cancelled = true;
    };
  }, [isAdmin, termId]);

  // Only administrators edit the timetable
  if (!isAdmin) return <Navigate to="/" replace />;

  if (setupError) {
    return (
      <div className="ui-page">
        <div className="ui-message" role="alert">
          <h2>{setupError}</h2>
        </div>
      </div>
    );
  }

  if (!setup) {
    return (
      <div className="ui-page" role="status" aria-label="Loading timetable">
        <div className="ui-header">
          <span className="ui-bone is-title" />
        </div>
        <span className="ui-bone is-card" style={{ "--height": "560px" }} />
      </div>
    );
  }

  const { terms, years, classes, periods, subjects, teachers } = setup;

  // Quick lookups
  const yearById = {};
  years.forEach((y) => {
    yearById[y.id] = y.year;
  });

  const currentTerm = terms.find((t) => t.id === termId);
  const termLabel = currentTerm
    ? `${prettyTermName(currentTerm.name)}${
        yearById[currentTerm.academic_year] ? ` ${yearById[currentTerm.academic_year]}` : ""
      }`
    : "";

  const classById = {};
  classes.forEach((c) => {
    classById[c.id] = c;
  });

  const lessonPeriods = periods.filter((p) => p.is_lesson);

  // The lessons of the class on screen, and the box at a given day and period
  const classLessons = lessons.filter((l) => l.school_class === classId);
  
  // Which teachers are teaching ANOTHER class in this slot: {teacherId: "Grade 6"}
  const busyAt = (day, periodId) => {
    const busy = {};
    lessons.forEach((l) => {
      if (l.day === day && l.period === periodId && l.school_class !== classId) {
        busy[l.teacher] = classById[l.school_class]?.name || "another class";
      }
    });
    return busy;
  };

  // Things the admin still has to create before a timetable is possible
  const missing = [];
  if (terms.length === 0) missing.push("a term");
  if (classes.length === 0) missing.push("a class");
  if (lessonPeriods.length === 0) missing.push("periods");
  if (subjects.length === 0) missing.push("subjects");
  if (teachers.length === 0) missing.push("teachers");

  const canShowGrid = terms.length > 0 && classes.length > 0 && lessonPeriods.length > 0;
  const editingNextPeriod = editing
    ? lessonPeriods.find((period) => period.start_time === editing.period.end_time)
    : null;
  const editingNextPeriodLesson =
    editingNextPeriod &&
    classLessons.find(
      (lesson) =>
        lesson.day === editing.day && lesson.period === editingNextPeriod.id
    );

  const handleSaved = (saved) => {
    // A new lesson is added. An edited one keeps its id, so it is replaced.
    setLessons((previous) => [...previous.filter((l) => l.id !== saved.id), saved]);
    setEditing(null);
  };

  const handleCleared = (id) => {
    setLessons((previous) => previous.filter((l) => l.id !== id));
    setEditing(null);
  };

  return (
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">Timetable</h1>
        </div>
        {canShowGrid && (
          <div className="ui-actions">
            <div className="tt-group">
              <CustomDropdown
                fits
                Icon={ChevronsUpDown}
                label="Term"
                value={termId ?? ""}
                onChange={(value) => setTermId(Number(value))}
                options={terms.map((term) => ({
                  value: String(term.id),
                  label: `${prettyTermName(term.name)}${
                    yearById[term.academic_year]
                      ? ` ${yearById[term.academic_year]}`
                      : ""
                  }`,
                }))}
              />
              <CustomDropdown
                fits
                Icon={ChevronsUpDown}
                label="Class"
                value={classId ?? ""}
                onChange={(value) => setClassId(Number(value))}
                options={classes.map((schoolClass) => ({
                  value: String(schoolClass.id),
                  label: schoolClass.name,
                }))}
              />
            </div>
            <button
              type="button"
              className="ui-button is-white"
              onClick={() => setPrinting(true)}
            >
              <Printer size={20} strokeWidth={1.8} aria-hidden="true" />
              Print
            </button>
          </div>
        )}
      </header>

      {missing.length > 0 && (
        <div className="ui-message tt-notice">
          <h2>The timetable needs a few things first</h2>
          <p>Add {missing.join(", ")}.</p>
          <a className="ui-button" href={ADMIN_URL} target="_blank" rel="noreferrer">
            Open Django admin
          </a>
        </div>
      )}

      {lessonsError && (
        <p className="ui-error tt-notice" role="alert">
          {lessonsError}
        </p>
      )}

      {canShowGrid && (
        <section className={`ui-card tt-card ${lessonsLoading ? "is-loading" : ""}`}>
          <TimetableCalendar
            periods={periods}
            lessons={classLessons}
            metaFor={(lesson) => placeLabel(lesson.teacher_name, lesson)}
            onSlotClick={(day, period, lesson) =>
              setEditing({ day, period, lesson })
            }
          />
        </section>
      )}

      {editing && (
        <LessonEditor
          key={`${editing.day}-${editing.period.id}`}
          slot={editing}
          className={classById[classId]?.name}
          termId={termId}
          classId={classId}
          subjects={subjects}
          teachers={teachers}
          busy={busyAt(editing.day, editing.period.id)}
          nextPeriod={editingNextPeriod}
          nextPeriodOccupied={Boolean(editingNextPeriodLesson)}
          busyForDouble={
            editingNextPeriod
              ? busyAt(editing.day, editingNextPeriod.id)
              : {}
          }
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
          onCleared={handleCleared}
        />
      )}
      {printing && (
        <PrintTimetableDialog
          mode="admin"
          periods={periods}
          lessons={lessons}
          classes={classes}
          teachers={teachers}
          currentClassId={classId}
          termLabel={termLabel}
          onClose={() => setPrinting(false)}
        />
      )}
    </div>
  );
}

export default Timetable;
