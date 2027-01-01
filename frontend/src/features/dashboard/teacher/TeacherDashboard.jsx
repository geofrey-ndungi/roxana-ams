import { useEffect, useState } from "react";
import api from "../../../api/axios";
import { downloadCsv, formatDayFull } from "../../../utils/format";
import useLeaveQuestion from "../../../components/useLeaveQuestion";
import { isWeekend } from "../../attendance/schoolDay";
import { AttendanceToday, LastDays, News, OverviewSkeleton } from "../Overview";
import { STATUSES, countStatuses, rateOf } from "../attendance";
import FollowUp from "./FollowUp";
import LessonsToday from "./LessonsToday";
import StudentList from "./StudentList";
import "./TeacherDashboard.css";

// Loaded together, so the announcements don't push the lessons down when they come
const getDashboard = async () => {
  const [dashboard, news] = await Promise.all([
    api.get("/teacher/dashboard/"),
    api.get("/announcements/", { params: { take: 2 } }).catch(() => null),
  ]);
  return { ...dashboard.data, news: news?.data.items };
};

const loadError = (error) => {
  console.error(error);
  return error.response?.status === 403
    ? "This dashboard is for teachers only"
    : "The dashboard didn’t load";
};

function ClassDashboard({ data, onStudentsChange }) {
  const { school_class: className, students, today } = data;
  const [changes, setChanges] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const isEditing = changes !== null;
  const hasSchool = !isWeekend(today);
  const [question] = useLeaveQuestion(
    students.some(({ enrollment_id: id, status }) => {
      const change = changes?.[id];
      return change && (change.status !== status || change.reason);
    }),
  );
  // While editing, the numbers and the lists already show the new choices.
  // Anyone still unmarked counts as present, as on the attendance page.
  const shown = isEditing
    ? students.map((student) => ({
        ...student,
        status:
          changes[student.enrollment_id]?.status ?? student.status ?? "PRESENT",
      }))
    : students;
  const counts = countStatuses(shown);
  const marked = shown.filter(({ status }) => status).length;
  const isMarked = students.length > 0 && students.every(({ status }) => status);

  const size = `${students.length} ${students.length === 1 ? "student" : "students"}`;
  let note = size;
  if (!hasSchool) note = "No school today";
  else if (marked === 0 && students.length > 0) note = `${size}, not marked`;
  else if (marked < students.length) note = `${marked} of ${students.length} marked`;

  // Today's bar follows the list, so it is right straight after saving
  const days = data.history
    .filter((day) => day.date !== today)
    .map((day) => ({ date: day.date, rate: rateOf(day.counts) }));
  if (marked > 0) days.push({ date: today, rate: rateOf(counts) });

  const stopEditing = () => {
    setChanges(null);
    setSaveError("");
  };

  const save = async () => {
    // Only what changed is sent, so reasons saved earlier stay as they are.
    const records = shown
      .filter((student, index) => student.status !== students[index].status)
      .map((student) => ({
        enrollment: student.enrollment_id,
        status: student.status,
        reason: changes[student.enrollment_id]?.reason ?? "",
      }));

    if (records.length === 0) {
      stopEditing();
      return;
    }
    setSaving(true);
    setSaveError("");
    try {
      await api.post("/attendance/bulk/", { date: today, records });
      onStudentsChange(shown);
      stopEditing();
    } catch (error) {
      console.error(error);
      setSaveError(
        error.response?.data?.detail || "Couldn't save. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const exportReport = () =>
    downloadCsv(`${className}-attendance-${today}.csv`, [
      ["Student", "Status"],
      ...students.map((student) => [
        student.name,
        STATUSES[student.status]?.label || "Not marked",
      ]),
    ]);

  return (
    <div className="ui-panes ov-page is-loaded">
      <div className="ov-main">
        <header className="ov-head">
          <div>
            <h1>{className}</h1>
            <p className="ui-soft">{formatDayFull(today)}</p>
          </div>
          <div className="cd-actions">
            {saveError && (
              <p className="ui-error" role="alert">
                {saveError}
              </p>
            )}
            {isEditing ? (
              <>
                <button
                  type="button"
                  className="ui-button is-beside-new"
                  disabled={saving}
                  onClick={stopEditing}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="ui-button is-primary is-beside-new"
                  disabled={saving}
                  aria-busy={saving}
                  onClick={save}
                >
                  {saving ? "Saving…" : "Done"}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="ui-button is-beside-new"
                  onClick={exportReport}
                >
                  Export report
                </button>
                {hasSchool && (
                  <button
                    type="button"
                    className="ui-button is-primary is-beside-new"
                    disabled={students.length === 0}
                    onClick={() => setChanges({})}
                  >
                    {isMarked ? "Edit attendance" : "Mark attendance"}
                  </button>
                )}
              </>
            )}
          </div>
        </header>
        <div className="ov-attendance">
          <AttendanceToday counts={counts} rate={rateOf(counts)} note={note} />
          <LastDays days={days} today={today} isTodayDone={isMarked && !isEditing} />
        </div>
        <StudentList
          className={className}
          students={students}
          changes={changes}
          hasSchool={hasSchool}
          onChange={(id, change) =>
            setChanges((current) => ({ ...current, [id]: change }))
          }
        />
      </div>
      <aside className="ov-side" aria-label="Today">
        {data.news && <News items={data.news} />}
        <FollowUp students={shown} today={today} />
        <LessonsToday />
      </aside>
      {question}
    </div>
  );
}

function TeacherDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getDashboard()
      .then((dashboard) => active && setData(dashboard))
      .catch((requestError) => active && setError(loadError(requestError)));
    return () => {
      active = false;
    };
  }, []);

  const reload = async () => {
    setError("");
    setData(null);
    try {
      setData(await getDashboard());
    } catch (requestError) {
      setError(loadError(requestError));
    }
  };

  if (error) {
    return (
      <div className="ui-panes ov-page">
        <div className="ui-message ov-message" role="alert">
          <h2>{error}</h2>
          <button type="button" className="ui-button is-small" onClick={reload}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!data) return <OverviewSkeleton />;

  if (!data.school_class) {
    return (
      <div className="ui-panes ov-page is-loaded">
        <div className="ov-main">
          <div className="ui-message ov-message">
            <h2>No class yet</h2>
            <p>The school administrator hasn’t made you a class teacher.</p>
            <button type="button" className="ui-button is-small" onClick={reload}>
              Check again
            </button>
          </div>
        </div>
        <aside className="ov-side" aria-label="Today">
          {data.news && <News items={data.news} />}
          <LessonsToday />
        </aside>
      </div>
    );
  }

  return (
    <ClassDashboard
      data={data}
      onStudentsChange={(students) => setData({ ...data, students })}
    />
  );
}

export default TeacherDashboard;
