import { useState, useEffect } from "react";
import { Printer } from "lucide-react";
import { Navigate, useOutletContext } from "react-router-dom";
import api from "../../api/axios";
import TimetableCalendar from "./TimetableCalendar";
import { plural } from "../../utils/format";
import PrintTimetableDialog from "./PrintTimetableDialog";
import { placeLabel } from "./timetable";
import "./Timetable.css";

function MyTimetable() {
  const { user } = useOutletContext();
  const isTeacher = user?.role === "TEACHER";
  const isStudent = user?.role === "STUDENT";

  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!isTeacher && !isStudent) return;

    const loadTimetable = async () => {
      try {
        const response = await api.get("/timetable/me/");
        setData(response.data);
      } catch (err) {
        setError("Failed to load your timetable.");
        console.error(err);
      }
    };

    loadTimetable();
  }, [isTeacher, isStudent]);

  // Administrators use the editor, not this page
  if (!isTeacher && !isStudent) return <Navigate to="/" replace />;

  if (error) {
    return (
      <div className="ui-page">
        <div className="ui-message" role="alert">
          <h2>{error}</h2>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="ui-page" role="status" aria-label="Loading timetable">
        <div className="ui-header">
          <span className="ui-bone is-title" />
        </div>
        <span className="ui-bone is-card" style={{ "--height": "560px" }} />
      </div>
    );
  }

  const { term, school_class: className, periods, lessons } = data;

  // The line under the title
  const subtitle = [isStudent && (className || "No class yet"), term?.label]
    .filter(Boolean)
    .join(", ");

  // Why there might be nothing to show
  let emptyTitle = "";
  let emptyText = "";

  if (!term) {
    emptyTitle = "No term has been set up yet";
    emptyText = "The timetable will appear here once the school has set up its terms.";
  } else if (isStudent && !className) {
    emptyTitle = "You aren't in a class yet";
    emptyText = "Your timetable will appear here once you have been enrolled in a class.";
  } else if (periods.length === 0) {
    emptyTitle = "The school day hasn't been set up yet";
    emptyText = "The timetable will appear here once the periods have been added.";
  } else if (lessons.length === 0) {
    emptyTitle = `No lessons for ${term.label} yet`;
    emptyText = isTeacher
      ? "You haven't been given any lessons in this term."
      : "Your class timetable hasn't been set up for this term yet.";
  }

  // A teacher sees which class each lesson is in, a student sees the teacher
  const metaFor = (lesson) =>
    placeLabel(isTeacher ? lesson.class_name : lesson.teacher_name, lesson);

  const classCount = new Set(lessons.map((l) => l.school_class)).size;

  return (
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">Timetable</h1>
          {subtitle && <p className="ui-sub">{subtitle}</p>}
        </div>
        {!emptyTitle && (
          <div className="ui-actions">
            <span className="ui-soft">
              {plural(lessons.length, "lesson")} a week
              {isTeacher && ` in ${plural(classCount, "class", "classes")}`}
            </span>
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
