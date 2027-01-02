import { useState, useEffect } from "react";
import { ChevronsUpDown, Printer } from "lucide-react";
import { Navigate, useOutletContext } from "react-router-dom";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import CustomDropdown from "../../components/CustomDropdown";
import Toast from "../../components/Toast";
import CopyTimetableSheet from "./CopyTimetableSheet";
import LessonSheet from "./LessonSheet";
import PrintTimetableDialog from "./PrintTimetableDialog";
import TimetableCalendar from "./TimetableCalendar";
import { placeLabel } from "./timetable";
import api from "../../api/axios";
import { currentOf } from "../../utils/years";
import "./Timetable.css";

// Django's own admin site, where terms, classes and subjects are created for now.
const ADMIN_URL = `http://${window.location.hostname}:8000/admin/`;

// "TERM_1" becomes "Term 1"
const prettyTermName = (name) => {
  const text = name.replace("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

function Timetable() {
  const { t } = useTranslation();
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
  const [sources, setSources] = useState([]); // terms an empty one can be filled from
  const [copying, setCopying] = useState(false);
  const [toast, setToast] = useState("");
  const [justCopied, setJustCopied] = useState(false); // the new lessons fade in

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

        const current = currentOf(terms.data);

        setTermId(current ? current.id : null);
        setClassId(classes.data.length ? classes.data[0].id : null);
      } catch (err) {
        setSetupError(i18next.t("timetable.setupFailed"));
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
      setSources([]);
      setJustCopied(false);

      try {
        const response = await api.get(`/lessons/?term=${termId}`);
        if (cancelled) return;
        setLessons(response.data);
        if (!response.data.length) {
          // The page works without this, only the copy button stays away
          const found = await api.get(`/lessons/copy/?to=${termId}`).catch(() => null);
          if (!cancelled && found) setSources(found.data);
        }
      } catch (err) {
        if (!cancelled) setLessonsError(i18next.t("timetable.lessonsFailed"));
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
      <div className="ui-page" role="status" aria-label={t("timetable.loading")}>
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
  // "Term 1 2027"
  const termName = (id) => {
    const term = terms.find((t) => t.id === id);
    if (!term) return "";
    return [prettyTermName(term.name), yearById[term.academic_year]].filter(Boolean).join(" ");
  };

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
        busy[l.teacher] = classById[l.school_class]?.name || t("timetable.anotherClass");
      }
    });
    return busy;
  };

  // Things the admin still has to create before a timetable is possible
  const missing = [];
  if (terms.length === 0) missing.push(t("needs.term"));
  if (classes.length === 0) missing.push(t("needs.class"));
  if (lessonPeriods.length === 0) missing.push(t("needs.periods"));
  if (subjects.length === 0) missing.push(t("needs.subjects"));
  if (teachers.length === 0) missing.push(t("needs.teachers"));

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

  // Who teaches a subject in this class: as in its other lessons, or on the Subjects page
  const teacherOf = (subjectId) =>
    classLessons.find(({ subject }) => subject === subjectId)?.teacher ??
    subjects
      .find(({ id }) => id === subjectId)
      ?.classes.find(({ id }) => id === classId)?.teacher;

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
          <h1 className="ui-title">{t("nav.timetable")}</h1>
        </div>
        {canShowGrid && (
          <div className="ui-actions tt-actions">
            {!lessonsLoading && !lessons.length && sources.length > 0 && (
              <button
                type="button"
                className="ui-button is-primary"
                aria-label={t("timetable.importFromOther")}
                onClick={() => setCopying(true)}
              >
                {t("timetable.import")}
              </button>
            )}
            <div className="tt-group">
              <CustomDropdown
                fits
                Icon={ChevronsUpDown}
                label={t("attendance.term")}
                value={termId ?? ""}
                onChange={(value) => setTermId(Number(value))}
                options={terms.map((term) => ({
                  value: String(term.id),
                  label: termName(term.id),
                }))}
              />
              <CustomDropdown
                fits
                Icon={ChevronsUpDown}
                label={t("common.class")}
                value={classId ?? ""}
                onChange={(value) => {
                  setClassId(Number(value));
                  setJustCopied(false);
                }}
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
              <Printer size={17} strokeWidth={2} aria-hidden="true" />
              {t("common.print")}
            </button>
          </div>
        )}
      </header>

      {missing.length > 0 && (
        <div className="ui-message tt-notice">
          <h2>{t("timetable.needsFirst")}</h2>
          <p>{t("timetable.addThese", { things: missing.join(", ") })}</p>
          <a className="ui-button" href={ADMIN_URL} target="_blank" rel="noreferrer">
            {t("timetable.openDjango")}
          </a>
        </div>
      )}

      {lessonsError && (
        <p className="ui-error tt-notice" role="alert">
          {lessonsError}
        </p>
      )}

      {canShowGrid && (
        <section
          className={`ui-card tt-card ${lessonsLoading ? "is-loading" : ""} ${
            justCopied ? "is-copied" : ""
          }`}
        >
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
        <LessonSheet
          key={`${editing.day}-${editing.period.id}`}
          slot={editing}
          className={classById[classId]?.name}
          termId={termId}
          classId={classId}
          subjects={subjects}
          teachers={teachers}
          teacherOf={teacherOf}
          busy={busyAt(editing.day, editing.period.id)}
          nextPeriod={editingNextPeriod}
          isNextTaken={Boolean(editingNextPeriodLesson)}
          busyNext={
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
          termLabel={termName(termId)}
          onClose={() => setPrinting(false)}
        />
      )}
      {copying && (
        <CopyTimetableSheet
          term={currentTerm}
          terms={terms}
          sources={sources}
          nameOf={termName}
          onClose={() => setCopying(false)}
          onCopied={(copied) => {
            setLessons(copied);
            setCopying(false);
            setJustCopied(true);
            setToast(t("timetable.imported", { count: copied.length }));
          }}
        />
      )}
      <div role="status">
        {toast && <Toast onDone={() => setToast("")}>{toast}</Toast>}
      </div>
    </div>
  );
}

export default Timetable;
