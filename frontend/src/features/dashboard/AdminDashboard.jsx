import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api/axios";
import { downloadCsv, formatDayFull } from "../../utils/format";
import { retryPause } from "../../utils/retry";
import { isWeekend } from "../attendance/schoolDay";
import { AttendanceToday, LastDays, News, OverviewSkeleton } from "./Overview";
import { percent } from "./attendance";

// Django's own admin site, where classes are created for now.
const ADMIN_URL = `http://${window.location.hostname}:8000/admin/`;

const CLASS_STATUS = {
  RECORDED: "Recorded",
  PARTLY_RECORDED: "Partly recorded",
  NOT_MARKED: "Not marked",
  NO_STUDENTS: "No students",
};

function PresentToday({ schoolClass, index, hasSchool }) {
  const { status, rate, recorded, student_count: students } = schoolClass;
  if (status === "NO_STUDENTS") return <span className="ui-soft">No students</span>;
  if (!hasSchool) return <span className="ui-soft">No school</span>;
  if (status === "NOT_MARKED") return <span className="ov-waiting">Not marked</span>;
  return (
    <span className="ov-present">
      <span className="ov-track" aria-hidden="true">
        <span style={{ "--rate": rate, "--index": index }} />
      </span>
      <b>{percent(rate)}</b>
      {status === "PARTLY_RECORDED" && (
        <span className="ov-waiting">
          {recorded} of {students} marked
        </span>
      )}
    </span>
  );
}

function ClassTable({ classes, hasSchool }) {
  return (
    <table className="ov-table">
      <thead>
        <tr>
          <th scope="col">Class</th>
          <th scope="col">Class teacher</th>
          <th scope="col">Students</th>
          <th scope="col">Present today</th>
        </tr>
      </thead>
      <tbody>
        {classes.map((schoolClass, index) => (
          <tr key={schoolClass.id}>
            <th scope="row">
              <Link to={`/classes/${schoolClass.id}`}>{schoolClass.name}</Link>
            </th>
            <td>
              {schoolClass.teacher || (
                <Link
                  to={`/classes/${schoolClass.id}`}
                  state={{ edit: true }}
                  aria-label={`Add class teacher to ${schoolClass.name}`}
                >
                  Add class teacher
                </Link>
              )}
            </td>
            <td>{schoolClass.student_count}</td>
            <td>
              <PresentToday schoolClass={schoolClass} index={index} hasSchool={hasSchool} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SchoolTotals({ totals }) {
  const rows = [
    ["Students", totals.students, "/students"],
    ["Teachers", totals.teachers, "/teachers"],
    ["Classes", totals.classes, "/classes"],
    ["Subjects", totals.subjects, "/subjects"],
  ];
  return (
    <section className="ov-totals">
      <header>
        <h2>School</h2>
      </header>
      {rows.map(([label, count, to]) => (
        <Link key={to} to={to}>
          <span>{label}</span>
          <b>{count}</b>
        </Link>
      ))}
    </section>
  );
}

function AdminDashboard() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0); // goes up to load it again

  useEffect(() => {
    let isCurrent = true;
    Promise.all([
      api.get("/admin/dashboard/"),
      // The page still opens without them
      api.get("/announcements/", { params: { take: 2 } }).catch(() => null),
      retryPause(asked),
    ])
      .then(
        ([dashboard, news]) =>
          isCurrent && setData({ ...dashboard.data, news: news?.data.items }),
      )
      .catch((error) => {
        console.error(error);
        if (isCurrent) setFailed(true);
      });
    return () => {
      isCurrent = false;
    };
  }, [asked]);

  const loadAgain = () => {
    setFailed(false);
    setData(null);
    setAsked(asked + 1);
  };

  if (failed) {
    return (
      <div className="ui-panes ov-page">
        <div className="ui-message ov-message" role="alert">
          <h2>The overview didn’t load</h2>
          <button type="button" className="ui-button is-small" onClick={loadAgain}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!data) return <OverviewSkeleton />;

  const { today, totals, attendance, trend, classes, news } = data;

  if (classes.length === 0) {
    return (
      <div className="ui-panes ov-page">
        <div className="ui-message ov-message">
          <h2>No classes yet</h2>
          <p>Create a class and give it a teacher so attendance can be recorded.</p>
          <div className="ov-message-actions">
            <a
              className="ui-button is-small is-primary"
              href={`${ADMIN_URL}academics/schoolclass/add/`}
              target="_blank"
              rel="noreferrer"
            >
              Create a class
            </a>
            <button type="button" className="ui-button is-small" onClick={loadAgain}>
              Check again
            </button>
          </div>
        </div>
      </div>
    );
  }

  const exportReport = () =>
    downloadCsv(`school-overview-${today}.csv`, [
      ["Class", "Class teacher", "Students", "Recorded today", "Status", "Present rate"],
      ...classes.map((c) => [
        c.name,
        c.teacher || "Unassigned",
        c.student_count,
        c.recorded,
        CLASS_STATUS[c.status],
        c.rate === null ? "" : `${c.rate}%`,
      ]),
    ]);

  const hasSchool = !isWeekend(today);
  // Only when every class is marked in full
  const isTodayDone = classes.every(({ status }) =>
    ["RECORDED", "NO_STUDENTS"].includes(status),
  );

  return (
    <div className="ui-panes ov-page is-loaded">
      <div className="ov-main">
        <header className="ov-head">
          <div>
            <h1>School overview</h1>
            <p className="ui-soft">{formatDayFull(today)}</p>
          </div>
          <button type="button" className="ui-button is-beside-new" onClick={exportReport}>
            Export report
          </button>
        </header>
        <div className="ov-attendance">
          <AttendanceToday
            counts={attendance.counts}
            rate={attendance.rate}
            note={
              hasSchool
                ? `${attendance.classes_recorded} of ${attendance.classes_total} classes marked`
                : "No school today"
            }
          />
          <LastDays days={trend} today={today} isTodayDone={isTodayDone} />
        </div>
        <section className="ov-classes">
          <h2>Classes</h2>
          <ClassTable classes={classes} hasSchool={hasSchool} />
        </section>
      </div>
      <aside className="ov-side" aria-label="School">
        {news && <News items={news} isOffice />}
        <SchoolTotals totals={totals} />
      </aside>
    </div>
  );
}

export default AdminDashboard;
