import { useEffect, useState } from "react";
import api from "../../../api/axios";
import AttendanceRing from "../../../components/AttendanceRing";
import DayChart from "../../../components/DayChart";
import {
  downloadCsv,
  formatDayFull,
  formatWeekdayShort,
} from "../../../utils/format";
import LatestAnnouncements from "../../announcements/LatestAnnouncements";
import FollowUp from "./FollowUp";
import LessonsToday from "./LessonsToday";
import StudentList from "./StudentList";
import { STATUSES, countStatuses } from "./attendance";
import "./TeacherDashboard.css";

const DAYS_SHOWN = 5;

// Loaded together, so the announcements don't push the page down when they come
const getDashboard = async () => {
  const [dashboard, news] = await Promise.all([
    api.get("/teacher/dashboard/"),
    api.get("/announcements/", { params: { take: 2 } }).catch(() => null),
  ]);
  return { ...dashboard.data, announcements: news?.data.items ?? [] };
};

const loadError = (error) => {
  console.error(error);
  return error.response?.status === 403
    ? "This dashboard is for teachers only."
    : "Couldn't load the dashboard.";
};

function DashboardSkeleton() {
  return (
    <div className="ui-page" role="status" aria-label="Loading dashboard">
      <div className="ui-header">
        <span className="ui-bone is-title" />
      </div>
      <div className="ui-row">
        <span className="ui-bone is-card cd-side" style={{ "--height": "268px" }} />
        <span className="ui-bone is-card cd-main" style={{ "--height": "268px" }} />
        <span className="ui-bone is-card cd-main" style={{ "--height": "480px" }} />
        <span className="ui-bone is-card cd-side" style={{ "--height": "480px" }} />
      </div>
    </div>
  );
}

function RecentDays({ history, today, students, total }) {
  // Today's point follows the list, so it is right straight after saving.
  const days = history.filter((day) => day.date !== today);
  if (students.some((student) => student.status)) {
    days.push({ date: today, counts: countStatuses(students) });
  }
  const items = days.slice(-DAYS_SHOWN).map(({ date, counts }) => ({
    key: date,
    label:
      date === today
        ? "Today"
        : `${formatWeekdayShort(date)} ${Number(date.slice(-2))}`,
    detail: `${counts.ABSENT} absent`,
    value: counts.PRESENT,
  }));

  return (
    <section className="ui-card cd-main">
      <h2 className="ui-heading">Present, last {DAYS_SHOWN} days</h2>
      {items.length < 2 ? (
        <p className="ui-empty">This fills in after two days of attendance</p>
      ) : (
        <DayChart
          items={items}
          max={Math.max(total, ...items.map((item) => item.value))}
        />
      )}
    </section>
  );
}

function ClassDashboard({ data, onStudentsChange }) {
  const { school_class: className, students, today } = data;
  const [changes, setChanges] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const isEditing = changes !== null;
  // While editing, the ring and the lists already show the new choices.
  // Anyone still unmarked counts as present, as on the attendance page.
  const shown = isEditing
    ? students.map((student) => ({
        ...student,
        status:
          changes[student.enrollment_id]?.status ?? student.status ?? "PRESENT",
      }))
    : students;
  const counts = countStatuses(shown);
  const isMarked = students.length > 0 && students.every(({ status }) => status);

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
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <p className="ui-kicker">{formatDayFull(today)}</p>
          <h1 className="ui-title">{className}</h1>
        </div>
        <div className="ui-actions">
          {saveError && (
            <p className="ui-error" role="alert">
              {saveError}
            </p>
          )}
          {isEditing ? (
            <>
              <button
                type="button"
                className="ui-button"
                disabled={saving}
                onClick={stopEditing}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ui-button is-primary"
                disabled={saving}
                aria-busy={saving}
                onClick={save}
              >
                {saving ? "Saving…" : "Done"}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="ui-button" onClick={exportReport}>
                Export report
              </button>
              <button
                type="button"
                className="ui-button is-primary"
                disabled={students.length === 0}
                onClick={() => setChanges({})}
              >
                {isMarked ? "Edit attendance" : "Mark attendance"}
              </button>
            </>
          )}
        </div>
      </header>

      <LatestAnnouncements items={data.announcements} />

      <div className="ui-row">
        <section className="ui-card cd-side cd-today">
          <h2 className="ui-heading">Today</h2>
          <AttendanceRing
            counts={counts}
            total={students.length || 1}
            value={counts.PRESENT}
            caption={`of ${students.length}`}
          />
        </section>
        <RecentDays
          history={data.history}
          today={today}
          students={shown}
          total={students.length}
        />
      </div>

      <div className="ui-row cd-lower">
        <StudentList
          students={students}
          changes={changes}
          onChange={(id, change) =>
            setChanges((current) => ({ ...current, [id]: change }))
          }
        />
        <div className="ui-stack cd-side">
          <FollowUp students={shown} today={today} />
          <LessonsToday />
        </div>
      </div>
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
      <div className="ui-page">
        <div className="ui-message" role="alert">
          <h2>{error}</h2>
          <button type="button" className="ui-button" onClick={reload}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!data) return <DashboardSkeleton />;

  if (!data.school_class) {
    return (
      <div className="ui-page ui-enter">
        <header className="ui-header">
          <div>
            <p className="ui-kicker">{formatDayFull(data.today)}</p>
            <h1 className="ui-title">Dashboard</h1>
          </div>
        </header>
        <LatestAnnouncements items={data.announcements} />
        <div className="ui-stack">
          <div className="ui-message">
            <h2>No class yet</h2>
            <p>The school administrator hasn't made you a class teacher.</p>
            <button type="button" className="ui-button" onClick={reload}>
              Check again
            </button>
          </div>
          <LessonsToday />
        </div>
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
