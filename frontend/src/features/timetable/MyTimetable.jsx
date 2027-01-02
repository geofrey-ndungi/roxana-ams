import { useState, useEffect } from "react";
import { Printer } from "lucide-react";
import { Navigate, useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import TimetableCalendar from "./TimetableCalendar";
import PrintTimetableDialog from "./PrintTimetableDialog";
import { placeLabel } from "./timetable";
import "./Timetable.css";

function MyTimetable() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const isTeacher = user?.role === "TEACHER";
  const isStudent = user?.role === "STUDENT";

  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!isTeacher && !isStudent) return;

    const loadTimetable = async () => {
      try {
        const response = await api.get("/timetable/me/");
        setData(response.data);
      } catch (err) {
        setFailed(true);
        console.error(err);
      }
    };

    loadTimetable();
  }, [isTeacher, isStudent]);

  // Administrators use the editor, not this page
  if (!isTeacher && !isStudent) return <Navigate to="/" replace />;

  if (failed) {
    return (
      <div className="ui-page">
        <div className="ui-message" role="alert">
          <h2>{t("timetable.failed")}</h2>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="ui-page" role="status" aria-label={t("timetable.loading")}>
        <div className="ui-header">
          <span className="ui-bone is-title" />
        </div>
        <span className="ui-bone is-card" style={{ "--height": "560px" }} />
      </div>
    );
  }

  const { term, school_class: className, periods, lessons } = data;

  // The line under the title
  const subtitle = [isStudent && (className || t("account.noClass")), term?.label]
    .filter(Boolean)
    .join(", ");

  // Why there might be nothing to show
  let emptyTitle = "";
  let emptyText = "";

  if (!term) {
    emptyTitle = t("timetable.noTerm");
    emptyText = t("timetable.noTermText");
  } else if (isStudent && !className) {
    emptyTitle = t("timetable.noClass");
    emptyText = t("timetable.noClassText");
  } else if (periods.length === 0) {
    emptyTitle = t("timetable.noPeriods");
    emptyText = t("timetable.noPeriodsText");
  } else if (lessons.length === 0) {
    emptyTitle = t("timetable.noLessons", { term: term.label });
    emptyText = t(
      isTeacher ? "timetable.noLessonsTeacher" : "timetable.noLessonsStudent"
    );
  }

  // A teacher sees which class each lesson is in, a student sees the teacher
  const metaFor = (lesson) =>
    placeLabel(isTeacher ? lesson.class_name : lesson.teacher_name, lesson);

  const classCount = new Set(lessons.map((l) => l.school_class)).size;

  return (
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">{t("timetable.title")}</h1>
          {subtitle && <p className="ui-sub">{subtitle}</p>}
        </div>
        {!emptyTitle && (
          <div className="ui-actions">
            <span className="ui-soft">
              {t("timetable.lessonsAWeek", { count: lessons.length })}
              {isTeacher && ` ${t("timetable.inClasses", { count: classCount })}`}
            </span>
            <button
              type="button"
              className="ui-button is-white"
              onClick={() => setPrinting(true)}
            >
              <Printer size={20} strokeWidth={1.8} aria-hidden="true" />
              {t("common.print")}
            </button>
          </div>
        )}
      </header>

      {emptyTitle ? (
        <div className="ui-message">
          <h2>{emptyTitle}</h2>
          <p>{emptyText}</p>
        </div>
      ) : (
        <section className="ui-card tt-card">
          <TimetableCalendar periods={periods} lessons={lessons} metaFor={metaFor} />
        </section>
      )}

      {printing && (
        <PrintTimetableDialog
          mode={isTeacher ? "teacher" : "student"}
          periods={periods}
          lessons={lessons}
          termLabel={term ? term.label : ""}
          ownerName={isTeacher ? user.full_name : className}
          onClose={() => setPrinting(false)}
        />
      )}
    </div>
  );
}

export default MyTimetable;
