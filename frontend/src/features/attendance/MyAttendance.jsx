import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Navigate, useOutletContext } from "react-router-dom";
import api from "../../api/axios";
import { formatWeekdayShort } from "../../utils/format";
import "./MyAttendance.css";

const statusInfo = {
  PRESENT: { label: "Present", tone: "is-green" },
  LATE: { label: "Late", tone: "is-orange" },
  EXCUSED: { label: "Excused", tone: "is-blue" },
  ABSENT: { label: "Absent", tone: "is-red" },
};

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const pad = (n) => String(n).padStart(2, "0");

function MyAttendance() {
  const { user } = useOutletContext();

  // Today as "2026-10-19", using this computer's own date
  const today = new Date().toLocaleDateString("en-CA");
  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7)) - 1; // months count from 0

  const [records, setRecords] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [viewMonth, setViewMonth] = useState({ year: todayYear, month: todayMonth });

  useEffect(() => {
    // Only students have an attendance record of their own
    if (user?.role !== "STUDENT") return;

    const loadRecords = async () => {
      try {
        // The server only sends a student their own records
        const response = await api.get("/attendance/");
        setRecords(response.data);
      } catch (err) {
        setError("Failed to load your attendance.");
        console.error(err);
      } finally {
        setLoaded(true);
      }
    };

    loadRecords();
  }, [user]);

  // Teachers and admins have their own pages. This one is for students.
  if (user?.role !== "STUDENT") return <Navigate to="/" replace />;

  if (error) {
    return (
      <div className="ui-page">
        <div className="ui-message" role="alert">
          <h2>{error}</h2>
        </div>
      </div>
    );
  }

  if (!loaded) {
    return (
      <div className="ui-page" role="status" aria-label="Loading your attendance">
        <div className="ui-header">
          <span className="ui-bone is-title" />
        </div>
        <div className="ui-stack">
          <span className="ui-bone is-card" style={{ "--height": "110px" }} />
          <span className="ui-bone is-card" style={{ "--height": "520px" }} />
        </div>
      </div>
    );
  }

  // Look up a day's record quickly: byDate["2026-10-16"]
  const byDate = {};
  records.forEach((record) => {
    byDate[record.date] = record;
  });

  // Totals across every recorded day
  const totals = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 };
  records.forEach((record) => {
    if (totals[record.status] !== undefined) totals[record.status] += 1;
  });
  const recorded = records.length;

  // A late student still came to school, so Late counts as attended.
  const attended = totals.PRESENT + totals.LATE;
  const rate = recorded ? Math.round((attended / recorded) * 1000) / 10 : null;

  // The month on screen
  const { year, month } = viewMonth;
  const monthKey = `${year}-${pad(month + 1)}`;
  const isCurrentMonth = year === todayYear && month === todayMonth;

  const monthLabel = new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const changeMonth = (delta) => {
    // Date.UTC rolls over by itself: month 12 becomes January of next year
    const next = new Date(Date.UTC(year, month + delta, 1));
    setViewMonth({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  };

  // Build the calendar: empty cells first, then one cell per day.
  // The week starts on Monday, so Sunday (0) becomes 6.
  const firstWeekday = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);

  // Days this month that were not "Present", for the list below
  const monthRecords = records.filter((r) => r.date.startsWith(monthKey));
  const daysToNote = monthRecords.filter((r) => r.status !== "PRESENT");

  const figures = [
    ["Days in school", `${rate}%`],
    ...Object.entries(statusInfo).map(([key, { label }]) => [label, totals[key]]),
  ];

  return (
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">My attendance</h1>
          <p className="ui-sub">
            {[user.school_class || "No class yet", user.academic_year]
              .filter(Boolean)
              .join(", ")}
          </p>
        </div>
      </header>

      {recorded === 0 ? (
        <div className="ui-message">
          <h2>No attendance recorded yet</h2>
          <p>It shows here once your class teacher marks the register.</p>
        </div>
      ) : (
        <div className="ui-stack">
          <section className="ui-card" aria-label="All days so far">
            <dl className="ui-figures">
              {figures.map(([label, value]) => (
                <div key={label}>
                  <dd>{value}</dd>
                  <dt>{label}</dt>
                </div>
              ))}
            </dl>
          </section>

          <section className="ui-card has-rows">
            <div className="ui-card-head">
              <h2 className="ui-heading">{monthLabel}</h2>
              <div className="sa-months">
                <button
                  type="button"
                  className="ui-icon-button"
                  onClick={() => changeMonth(-1)}
                  aria-label="Previous month"
                >
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="ui-icon-button"
                  onClick={() => changeMonth(1)}
                  disabled={isCurrentMonth}
                  aria-label="Next month"
                >
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="sa-calendar">
              {weekdays.map((name) => (
                <span className="sa-weekday" key={name}>
                  {name}
                </span>
              ))}
              {cells.map((day, index) => {
                if (day === null) return <span key={`blank-${index}`} />;

                const key = `${monthKey}-${pad(day)}`;
                const record = byDate[key];
                const info = record ? statusInfo[record.status] : null;
                const isQuiet = !info && (index % 7 >= 5 || key > today);

                return (
                  <div
                    className={`sa-day ${isQuiet ? "is-quiet" : ""}`}
                    key={key}
                    title={record?.reason || undefined}
                    aria-current={key === today ? "date" : undefined}
                  >
                    <b>{day}</b>
                    {info && (
                      <span className={`ui-status ${info.tone}`}>
                        <span>{info.label}</span>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {daysToNote.length > 0 && (
            <section className="ui-card has-rows">
              <h2 className="ui-heading">Late or away in {monthLabel}</h2>
              <ul className="ui-list">
                {daysToNote.map((record) => (
                  <li key={record.id}>
                    <div className="ui-list-line">
                      <p>
                        {formatWeekdayShort(record.date)} {Number(record.date.slice(-2))}
                        {record.reason && (
                          <span className="ui-soft">, {record.reason}</span>
                        )}
                      </p>
                      <span className={`ui-status ${statusInfo[record.status].tone}`}>
                        {statusInfo[record.status].label}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

export default MyAttendance;
