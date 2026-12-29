import { useState, useEffect } from "react";
import api from "../../api/axios";
import AttendanceRing from "../../components/AttendanceRing";
import CustomDropdown from "../../components/CustomDropdown";
import DayChart from "../../components/DayChart";
import SearchField from "../../components/SearchField";
import { downloadCsv, formatDayFull, formatWeekdayShort } from "../../utils/format";
import "./AdminDashboard.css";

// Django's own admin site, where classes and teachers are managed for now.
const ADMIN_URL = `http://${window.location.hostname}:8000/admin/`;

const classStatus = {
  RECORDED: { label: "Recorded", tone: "is-green" },
  PARTLY_RECORDED: { label: "Partly recorded", tone: "is-orange" },
  NOT_MARKED: { label: "Not marked", tone: "" },
  NO_STUDENTS: { label: "No students", tone: "" },
};

const statusOptions = [
  { value: "ALL", label: "All statuses" },
  ...Object.entries(classStatus).map(([value, { label }]) => ({ value, label })),
];

function DashboardSkeleton() {
  return (
    <div className="ui-page" role="status" aria-label="Loading dashboard">
      <div className="ui-header">
        <span className="ui-bone is-title" />
      </div>
      <div className="ui-stack">
        <span className="ui-bone is-card" style={{ "--height": "110px" }} />
        <span className="ui-bone is-card" style={{ "--height": "300px" }} />
        <span className="ui-bone is-card" style={{ "--height": "360px" }} />
      </div>
    </div>
  );
}

function AdminDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const loadDashboard = async () => {
    setError("");
    setData(null);
    try {
      const response = await api.get("/admin/dashboard/");
      setData(response.data);
    } catch (err) {
      if (err.response?.status === 403) {
        setError("This dashboard is for administrators only.");
      } else {
        setError("Failed to load the dashboard.");
      }
      console.error(err);
    }
  };

  useEffect(() => {
    let cancelled = false;

    const loadInitialDashboard = async () => {
      try {
        const response = await api.get("/admin/dashboard/");
        if (!cancelled) setData(response.data);
      } catch (err) {
        if (cancelled) return;
        if (err.response?.status === 403) {
          setError("This dashboard is for administrators only.");
        } else {
          setError("Failed to load the dashboard.");
        }
        console.error(err);
      }
    };

    loadInitialDashboard();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <div className="ui-page">
        <div className="ui-message" role="alert">
          <h2>{error}</h2>
          <button type="button" className="ui-button" onClick={loadDashboard}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!data) return <DashboardSkeleton />;

  // A school with no classes at all
  if (data.classes.length === 0) {
    return (
      <div className="ui-page">
        <div className="ui-message">
          <h2>No classes yet</h2>
          <p>Create a class and give it a teacher so attendance can be recorded.</p>
          <div className="ad-empty-actions">
            <a
              className="ui-button is-primary"
              href={`${ADMIN_URL}academics/schoolclass/add/`}
              target="_blank"
              rel="noreferrer"
            >
              Create a class
            </a>
            <button type="button" className="ui-button" onClick={loadDashboard}>
              Check again
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { totals, attendance, trend, classes, attention } = data;
  const missing = attention.missing_attendance;
  const noTeacher = attention.no_teacher;

  const figures = [
    ["Students", totals.students],
    ["Teachers", totals.teachers],
    ["Classes", totals.classes],
    ["Subjects", totals.subjects],
  ];
  const trendDays = trend
    .filter((day) => day.rate !== null)
    .map((day) => ({
      key: day.date,
      label:
        day.date === data.today
          ? "Today"
          : `${formatWeekdayShort(day.date)} ${Number(day.date.slice(-2))}`,
      value: day.rate,
    }));

  // Search and status filter for the classes table
  const query = search.trim().toLowerCase();
  const visibleClasses = classes.filter((c) => {
    const matchesQuery =
      !query ||
      c.name.toLowerCase().includes(query) ||
      (c.teacher || "unassigned").toLowerCase().includes(query);
    const matchesStatus = statusFilter === "ALL" || c.status === statusFilter;
    return matchesQuery && matchesStatus;
  });

  const exportReport = () => {
    const rows = [
      ["Class", "Class teacher", "Students", "Recorded today", "Status", "Present rate"],
    ];
    classes.forEach((c) => {
      rows.push([
        c.name,
        c.teacher || "Unassigned",
        c.student_count,
        c.recorded,
        classStatus[c.status].label,
        c.rate !== null ? `${c.rate}%` : "",
      ]);
    });
    downloadCsv(`school-overview-${data.today}.csv`, rows);
  };

  return (
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <p className="ui-kicker">{formatDayFull(data.today)}</p>
          <h1 className="ui-title">School overview</h1>
        </div>
        <div className="ui-actions">
          <button type="button" className="ui-button" onClick={exportReport}>
            Export report
          </button>
        </div>
      </header>

      <div className="ui-stack">
        <section className="ui-card" aria-label="Totals">
          <dl className="ui-figures">
            {figures.map(([label, value]) => (
              <div key={label}>
                <dd>{value}</dd>
                <dt>{label}</dt>
              </div>
            ))}
          </dl>
        </section>

        <div className="ui-row">
          <section className="ui-card ad-side ad-today">
            <h2 className="ui-heading">Today</h2>
            <AttendanceRing
              counts={attendance.counts}
              total={totals.students || 1}
              value={attendance.counts.PRESENT}
              caption={`of ${totals.students}`}
            />
            <p className="ui-soft">
              {attendance.classes_recorded} of {attendance.classes_total} classes marked
            </p>
          </section>
          <section className="ui-card ad-main">
            <h2 className="ui-heading">Attendance, last 7 school days</h2>
            {trendDays.length < 3 ? (
              <p className="ui-empty">This fills in after three recorded days</p>
            ) : (
              <DayChart
                items={trendDays}
                max={100}
                unit={5}
                format={(rate) => `${Math.round(rate)}%`}
              />
            )}
          </section>
        </div>

        <div className="ui-row ad-lower">
          <section className="ui-card has-rows ad-main">
            <div className="ui-card-head">
              <h2 className="ui-heading">Classes</h2>
              <div className="ad-filters">
                <SearchField
                  label="Search class or teacher"
                  placeholder="Class or teacher"
                  value={search}
                  onChange={setSearch}
                />
                <CustomDropdown
                  label="Status"
                  value={statusFilter}
                  options={statusOptions}
                  onChange={setStatusFilter}
                />
              </div>
            </div>
            <div className="ui-table-wrap">
              <table className="ui-table ad-classes">
                <thead>
                  <tr>
                    <th scope="col">Class</th>
                    <th scope="col">Class teacher</th>
                    <th scope="col" className="is-number">Students</th>
                    <th scope="col">Today</th>
                    <th scope="col" className="is-number">Present</th>
                    <th scope="col">
                      <span className="ui-hidden">Manage</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleClasses.map((c) => (
                    <tr key={c.id}>
                      <th scope="row">{c.name}</th>
                      <td>{c.teacher || <span className="ui-soft">None</span>}</td>
                      <td className="is-number">{c.student_count}</td>
                      <td>
                        <span className={`ui-status ${classStatus[c.status].tone}`}>
                          {classStatus[c.status].label}
                        </span>
                      </td>
                      <td className="is-number">
                        {c.rate === null ? "" : `${c.rate}%`}
                      </td>
                      <td className="is-end">
                        <a
                          className="ui-link"
                          href={`${ADMIN_URL}academics/schoolclass/${c.id}/change/`}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Manage ${c.name}`}
                        >
                          Manage
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {visibleClasses.length === 0 && <p className="ui-empty">No results</p>}
          </section>

          <section className="ui-card has-rows ad-side">
            <h2 className="ui-heading">Needs attention</h2>
            {missing.length + noTeacher.length === 0 ? (
              <p className="ui-empty">Nothing today</p>
            ) : (
              <ul className="ad-attention">
                {missing.map((c) => (
                  <li key={`attendance-${c.id}`}>
                    <b>{c.name}</b>
                    Attendance not marked{c.teacher && `, ${c.teacher}`}
                  </li>
                ))}
                {noTeacher.map((c) => (
                  <li key={`teacher-${c.id}`}>
                    <b>{c.name}</b>
                    No class teacher
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default AdminDashboard;
