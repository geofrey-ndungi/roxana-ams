import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Download,
  ClipboardCheck,
  ExternalLink,
  CircleCheck,
  DoorOpen,
  RotateCw,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import api from "../api/axios";
import "./TeacherDashboard.css";

// One place that describes each status: its label, chip colour,
// and what the "Follow-up" column says for it.
const statusInfo = {
  PRESENT: { label: "Present", chip: "td-chip-present", follow: "No attendance action" },
  ABSENT: { label: "Absent", chip: "td-chip-absent", follow: "Review absence" },
  LATE: { label: "Late", chip: "td-chip-late", follow: "Arrived late" },
  EXCUSED: { label: "Excused", chip: "td-chip-excused", follow: "Excused absence" },
};

const notMarkedInfo = {
  label: "Not marked",
  chip: "td-chip-none",
  follow: "Attendance not yet recorded",
};

// "2026-10-15" becomes "Thursday, October 15".
// timeZone "UTC" stops the day from shifting by one in some browsers.
const formatDayLong = (iso) =>
  new Date(iso).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

// "2026-10-15" becomes "Thu, Oct 15".
const formatDayShort = (iso) =>
  new Date(iso).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

// "2026-10-15" becomes "Thu 15". Short enough to fit 7 labels in a row.
const formatDayTiny = (iso) => {
  const date = new Date(iso);
  const weekday = date.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  const day = date.toLocaleDateString("en-US", { day: "numeric", timeZone: "UTC" });
  return `${weekday} ${day}`;
};

const getInitials = (name) => {
  if (!name) return "?";
  const parts = name.trim().split(" ");
  const first = parts[0]?.[0] || "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
};

// plural(1, "student") gives "1 student", plural(3, "student") gives "3 students".
const plural = (n, word, pluralWord) =>
  `${n} ${n === 1 ? word : pluralWord || word + "s"}`;

// "Ann, Ben, Cara and 2 more"
const listNames = (students) => {
  const names = students.map((s) => s.name);
  if (names.length <= 3) return names.join(", ");
  return `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
};

// "08:30" becomes 510 (minutes since midnight), so times can be compared.
const toMinutes = (time) => {
  const [hours, minutes] = String(time).split(":").map(Number);
  return hours * 60 + (minutes || 0);
};

// For each lesson: "done", "now", "next" or "later", using the clock on this device.
const lessonStatuses = (lessons) => {
  const now = new Date();
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  let nextFound = false;

  return lessons.map((lesson) => {
    if (minutesNow >= toMinutes(lesson.end)) return "done";
    if (minutesNow >= toMinutes(lesson.start)) return "now";
    if (!nextFound) {
      nextFound = true;
      return "next";
    }
    return "later";
  });
};

const statusLabels = { done: "Done", now: "Now", next: "Next", later: "Later" };

// The same subject always gets the same colour bar.
const toneOf = (text) =>
  [...String(text)].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 4;

function DashboardShell({ children }) {
  return (
    <div className="td-bg">
      <div className="td-page">{children}</div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <div className="td-skeleton">
        <div className="td-skel-bar" style={{ width: 220, height: 28 }}></div>
        <div className="td-skel-bar" style={{ width: 260, marginTop: 12 }}></div>
      </div>
      <div className="td-card td-skeleton">
        <div className="td-skel-block" style={{ height: 100 }}></div>
      </div>
      <div className="td-card td-skeleton">
        <div className="td-skel-block" style={{ height: 220 }}></div>
      </div>
      <div className="td-card td-skeleton">
        <div className="td-skel-block" style={{ height: 220 }}></div>
      </div>
    </>
  );
}

// What the hover box shows for each day. To add Late, add one more line here.
const tooltipRows = [
  { key: "PRESENT", label: "Present", dot: "td-dot-present" },
  { key: "ABSENT", label: "Absent", dot: "td-dot-absent" },
  { key: "LATE", label: "Late", dot: "td-dot-late" },
  { key: "EXCUSED", label: "Excused", dot: "td-dot-excused" },
];

// The line chart: Present and Absent over time.
// "day" view compares the previous day with today.
// "week" view shows the last 7 days that have attendance recorded.
function ComparisonChart({ data, view }) {
  // Which day the mouse is on (0 = the first day). null = none.
  // Hooks go first, before any "return", so React runs them in the same order every time.
  const [hovered, setHovered] = useState(null);
  const chartRef = useRef(null);
  const [chartWidth, setChartWidth] = useState(700);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return undefined;

    const observer = new ResizeObserver(([entry]) => {
      setChartWidth(Math.max(1, Math.round(entry.contentRect.width)));
    });
    observer.observe(chart);
    return () => observer.disconnect();
  }, []);

  const { previous, counts, marked, student_count, marked_count, history } = data;
  const todayPartial = marked && marked_count < student_count;

  // Build the list of points to draw. Each point is one day.
  let points = [];

  if (view === "week") {
    points = history.map((day) => ({
      key: day.date,
      label: formatDayTiny(day.date),
      sub: day.date === data.today && todayPartial ? "Partial" : "",
      present: day.counts.PRESENT,
      absent: day.counts.ABSENT,
      counts: day.counts,
    }));

    if (points.length === 0) {
      return (
        <p className="td-chart-empty">
          No attendance has been recorded yet. Once you save attendance, the
          last 7 days will appear here.
        </p>
      );
    }
  } else {
    if (!previous) {
      return (
        <p className="td-chart-empty">
          There is no earlier day to compare with yet. Once attendance has been
          recorded on another day, it will appear here.
        </p>
      );
    }

    points = [
      {
        key: previous.date,
        label: formatDayShort(previous.date),
        sub: "",
        present: previous.counts.PRESENT,
        absent: previous.counts.ABSENT,
        counts: previous.counts,
      },
    ];

    // Today is drawn only once some attendance has been recorded
    if (marked) {
      points.push({
        key: data.today,
        label: formatDayShort(data.today),
        sub: todayPartial ? "Partial" : "",
        present: counts.PRESENT,
        absent: counts.ABSENT,
        counts: counts,
      });
    }
  }

  // Chart size and the empty space around the plotted area
  const W = chartWidth;
  const H = 240;
  const pad = { left: 44, right: 18, top: 16, bottom: 36 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  // Choose a neat top value and step for the left-hand numbers
  const maxValue = Math.max(1, ...points.flatMap((p) => [p.present, p.absent]));
  const step = maxValue <= 4 ? 1 : Math.ceil(maxValue / 4);
  const top = Math.ceil(maxValue / step) * step;
  const ticks = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);

  // Use the full plot width, matching the responsive trend chart.
  const xFor = (i) =>
    points.length === 1
      ? pad.left + plotW / 2
      : pad.left + plotW * (i / (points.length - 1));
  const yFor = (value) => pad.top + plotH * (1 - value / top);

  // A smooth curve through the points. Each piece leaves and enters flat,
  // so the line never overshoots the real numbers.
  const curvePath = (key) =>
    points
      .map((p, i) => {
        const x = xFor(i);
        const y = yFor(p[key]);
        if (i === 0) return `M ${x} ${y}`;
        const prevX = xFor(i - 1);
        const prevY = yFor(points[i - 1][key]);
        const midX = (prevX + x) / 2;
        return `C ${midX} ${prevY} ${midX} ${y} ${x} ${y}`;
      })
      .join(" ");

  // The soft fill under the Present line
  const areaPath = `${curvePath("present")} L ${xFor(points.length - 1)} ${yFor(0)} L ${xFor(0)} ${yFor(0)} Z`;

  // Show the guide and tooltip only while a point is hovered or focused.
  const activeIndex = hovered;
  const active = activeIndex !== null ? points[activeIndex] : null;

  let tooltipStyle;
  if (active) {
    const activeX = xFor(activeIndex);
    const leftPct = (activeX / W) * 100;
    const lowY = Math.max(yFor(active.present), yFor(active.absent));

    const tooltipHeight = 110;
    const below = lowY + tooltipHeight <= H - pad.bottom;
    const tooltipY = below
      ? lowY + 10
      : Math.max(pad.top, lowY - tooltipHeight - 10);

    // Near the left or right edge, slide the box sideways so it isn't cut off
    const shift = leftPct < 20 ? "-15%" : leftPct > 80 ? "-85%" : "-50%";

    tooltipStyle = {
      left: `${leftPct}%`,
      top: `${(tooltipY / H) * 100}%`,
      transform: `translate(${shift}, 0)`,
    };
  }

  const handlePointerMove = (event) => {
    if (points.length === 0) return;
    if (points.length === 1) {
      setHovered(0);
      return;
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    const chartX = ((event.clientX - bounds.left) / bounds.width) * W;
    const index = Math.round((chartX - pad.left) / (plotW / (points.length - 1)));
    setHovered(Math.min(Math.max(index, 0), points.length - 1));
  };

  return (
    <div>
      <div className="td-chart-wrap" ref={chartRef}>
        <svg
          width={W}
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          className="td-chart"
          role="img"
          aria-label="Present and absent counts over time"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHovered(null)}
        >
          <defs>
            <linearGradient id="tdFill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" style={{ stopColor: "var(--td-dark)", stopOpacity: 0.18 }} />
              <stop offset="100%" style={{ stopColor: "var(--td-dark)", stopOpacity: 0 }} />
            </linearGradient>
          </defs>

          {ticks.map((v) => (
            <g key={v}>
              <line
                className="td-chart-grid"
                x1={pad.left}
                x2={W - pad.right}
                y1={yFor(v)}
                y2={yFor(v)}
              />
              <text
                className="td-chart-tick"
                x={pad.left - 10}
                y={yFor(v) + 4}
                textAnchor="end"
              >
                {v}
              </text>
            </g>
          ))}

          {points.length > 1 && (
            <>
              <path d={areaPath} fill="url(#tdFill)" />
              <path className="td-line-absent" d={curvePath("absent")} />
              <path className="td-line-present" d={curvePath("present")} />
            </>
          )}

          {points.map((p, i) => {
            const x = xFor(i);
            const isActive = activeIndex === i;

            return (
              <g key={p.key}>
                {isActive && (
                  <>
                    <line
                      className="td-guide"
                      x1={xFor(activeIndex)}
                      x2={xFor(activeIndex)}
                      y1={pad.top}
                      y2={pad.top + plotH}
                    />
                    <circle className="td-pt-absent" cx={x} cy={yFor(p.absent)} r="5" />
                    <circle className="td-pt-present" cx={x} cy={yFor(p.present)} r="5" />
                  </>
                )}

                <text
                  className="td-chart-xlabel"
                  x={x}
                  y={H - 26}
                  textAnchor="middle"
                >
                  {p.label}
                </text>
                {p.sub && (
                  <text
                    className="td-chart-sub"
                    x={x}
                    y={H - 12}
                    textAnchor="middle"
                  >
                    {p.sub}
                  </text>
                )}

                {/* Invisible, bigger circles on top: an easy target for the mouse.
                    The present one can also be reached with the Tab key. */}
                <circle
                  className="td-hit"
                  cx={x}
                  cy={yFor(p.absent)}
                  r="14"
                />
                <circle
                  className="td-hit"
                  cx={x}
                  cy={yFor(p.present)}
                  r="14"
                  tabIndex={0}
                  aria-label={`${formatDayLong(p.key)}: ${p.counts.PRESENT} present, ${p.counts.ABSENT} absent, ${p.counts.EXCUSED} excused`}
                  onFocus={() => setHovered(i)}
                  onBlur={() => setHovered(null)}
                />
              </g>
            );
          })}
        </svg>

        {/* The hover box */}
        {active && (
          <div className="td-tooltip" style={tooltipStyle} role="tooltip">
            <div className="td-tooltip-title">
              {formatDayLong(active.key)}
              {active.sub && <span className="td-tooltip-tag">{active.sub}</span>}
            </div>
            {tooltipRows.map((row) => (
              <div className="td-tooltip-row" key={row.key}>
                <span className="td-tooltip-label">
                  <span className={`td-dot ${row.dot}`}></span>
                  {row.label}
                </span>
                <span className="td-tooltip-value">{active.counts[row.key]}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="td-legend">
        <span>
          <span className="td-legend-swatch td-swatch-present"></span> Present
        </span>
        <span>
          <span className="td-legend-swatch td-swatch-absent"></span> Absent
        </span>
      </div>
    </div>
  );
}

function TodaysClasses({ lessons, loading, error }) {
  const statuses = lessons ? lessonStatuses(lessons) : [];

  return (
    <div className="td-card td-classes-card">
      <div className="td-card-head td-classes-head">
        <h2 className="td-card-title">Today's classes</h2>
        {lessons && lessons.length > 0 && (
          <span className="td-count">{plural(lessons.length, "lesson")}</span>
        )}
      </div>

      {loading ? (
        <p className="td-classes-empty">Loading today’s timetable…</p>
      ) : error ? (
        <p className="td-classes-empty" role="alert">{error}</p>
      ) : !lessons ? (
        <p className="td-classes-empty">The timetable isn’t available yet.</p>
      ) : lessons.length === 0 ? (
        <p className="td-classes-empty">No lessons scheduled today.</p>
      ) : (
        <ul className="td-lessons">
          {lessons.map((lesson, index) => (
            <li
              key={`${lesson.start}-${lesson.subject}`}
              className={`td-lesson td-tone-${toneOf(lesson.subject)} td-lesson-${statuses[index]}`}
            >
              <time className="td-lesson-time">
                <b>{lesson.start}</b>
                {lesson.end}
              </time>
              <span className="td-lesson-bar"></span>
              <div className="td-lesson-text">
                <b className="td-lesson-subject">{lesson.subject}</b>
                <span className="td-lesson-meta">
                  {[lesson.class_name, lesson.room].filter(Boolean).join(" · ")}
                </span>
              </div>
              <span className="td-lesson-status">{statusLabels[statuses[index]]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AttentionItem({ students, title }) {
  return (
    <div className="td-attention-item">
      <div className="td-attention-title">{title}</div>
      <div className="td-attention-avatars" aria-hidden="true">
        {students.slice(0, 3).map((student) => (
          <span className="td-attention-avatar" key={student.enrollment_id}>
            {getInitials(student.name)}
          </span>
        ))}
        {students.length > 3 && (
          <span className="td-attention-avatar td-attention-more">
            +{students.length - 3}
          </span>
        )}
      </div>
      <div className="td-attention-names">{listNames(students)}</div>
    </div>
  );
}

function TeacherDashboard() {
  const [data, setData] = useState(null);
  const [timetable, setTimetable] = useState(null);
  const [timetableLoading, setTimetableLoading] = useState(true);
  const [timetableError, setTimetableError] = useState("");
  const [error, setError] = useState("");
  const [view, setView] = useState("week"); // "day" or "week"
  const [registerFilter, setRegisterFilter] = useState("ALL");
  const [pageSize, setPageSize] = useState(5);
  const [currentPage, setCurrentPage] = useState(0);

  const loadDashboard = async () => {
    setError("");
    setData(null);
    try {
      const response = await api.get("/teacher/dashboard/");
      setData(response.data);
    } catch (err) {
      if (err.response?.status === 403) {
        setError("This dashboard is for teachers only.");
      } else {
        setError("Failed to load the dashboard.");
      }
      console.error(err);
    }
  };

  useEffect(() => {
    let active = true;

    const loadInitialDashboard = async () => {
      try {
        const response = await api.get("/teacher/dashboard/");
        if (active) setData(response.data);
      } catch (err) {
        if (!active) return;
        if (err.response?.status === 403) {
          setError("This dashboard is for teachers only.");
        } else {
          setError("Failed to load the dashboard.");
        }
        console.error(err);
      }
    };

    loadInitialDashboard();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    const loadTimetable = async () => {
      try {
        const response = await api.get("/timetable/me/");
        if (active) setTimetable(response.data);
      } catch (err) {
        if (active) {
          setTimetableError("Couldn't load today's timetable.");
          console.error(err);
        }
      } finally {
        if (active) setTimetableLoading(false);
      }
    };

    loadTimetable();
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <DashboardShell>
        <p className="td-error">{error}</p>
      </DashboardShell>
    );
  }

  if (!data) {
    return (
      <DashboardShell>
        <DashboardSkeleton />
      </DashboardShell>
    );
  }

  // A teacher who has no class yet
  if (!data.school_class) {
    return (
      <DashboardShell>
        <div className="td-card td-noclass">
          <div className="td-empty-icon">
            <DoorOpen size={24} strokeWidth={1.5} />
          </div>
          <h2 className="td-card-title">No class assigned yet</h2>
          <p className="td-empty-text">
            You haven't been assigned a class yet. Please contact the school
            administrator.
          </p>
          <button type="button" className="td-btn td-btn-light" onClick={loadDashboard}>
            <RotateCw size={16} strokeWidth={1.75} />
            <span>Check again</span>
          </button>
        </div>
      </DashboardShell>
    );
  }

  const students = data.students;
  const filteredStudents = students.filter((student) => {
    if (registerFilter === "ALL") return true;
    if (registerFilter === "NOT_MARKED") return !student.status;
    return student.status === registerFilter;
  });
  const pageCount = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const pageStart = currentPage * pageSize;
  const pageStudents = filteredStudents.slice(pageStart, pageStart + pageSize);
  const shownFrom = filteredStudents.length === 0 ? 0 : pageStart + 1;
  const shownTo = Math.min(pageStart + pageSize, filteredStudents.length);
  const total = data.student_count;
  const recorded = data.marked_count;
  const fullyMarked = total > 0 && recorded === total;
  const unmarkedStudents = students.filter((s) => !s.status);
  const absentStudents = students.filter((s) => s.status === "ABSENT");
  const percentRecorded = total ? (recorded / total) * 100 : 0;
  const hasScheduledLessons = Boolean(timetable?.term && timetable.lessons.length);
  const timetableDay = timetable?.today
    ? new Date(`${timetable.today}T00:00:00Z`).getUTCDay()
    : null;
  const periodsById = new Map((timetable?.periods || []).map((period) => [period.id, period]));
  const todaysLessons = hasScheduledLessons
    ? timetable.lessons
        .filter((lesson) => lesson.day === timetableDay)
        .map((lesson) => {
          const period = periodsById.get(lesson.period);
          return {
            start: period.start_time.slice(0, 5),
            end: period.end_time.slice(0, 5),
            subject: lesson.subject_name,
            class_name: lesson.class_name,
            room: lesson.room,
          };
        })
    : null;

  // The small tag in the top right of the attendance card
  let registerTag;
  if (recorded === 0) {
    registerTag = { text: "Not recorded", cls: "td-tag-warn" };
  } else if (!fullyMarked) {
    registerTag = { text: "Partially recorded", cls: "td-tag-warn" };
  } else {
    registerTag = { text: "Fully recorded", cls: "td-tag-ok" };
  }

  // Downloads today's register as a CSV file that Excel can open.
  const exportReport = () => {
    const rows = [["Student", "Status"]];
    students.forEach((s) => {
      rows.push([s.name, s.status ? statusInfo[s.status].label : "Not marked"]);
    });

    // Every cell goes in quotes, with any quote inside it doubled,
    // so names containing commas or quotes can't break the columns.
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    // The "\uFEFF" at the start makes Excel read names in UTF-8 correctly.
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = `${data.school_class}-attendance-${data.today}.csv`
      .replace(/\s+/g, "-")
      .toLowerCase();
    link.click();

    URL.revokeObjectURL(url);
  };

  // The four cards in the attendance row.
  // (Not marked is shown in "Needs attention" and "Register completion".)
  const stats = [
    {
      key: "PRESENT",
      label: "Present",
      value: data.counts.PRESENT,
    },
    {
      key: "ABSENT",
      label: "Absent",
      value: data.counts.ABSENT,
      alert: data.counts.ABSENT > 0,
    },
    {
      key: "LATE",
      label: "Late",
      value: data.counts.LATE,
    },
    {
      key: "EXCUSED",
      label: "Excused",
      value: data.counts.EXCUSED,
    },
  ];

  return (
    <DashboardShell>
      {/* Title and buttons */}
      <div className="td-top">
        <div>
          <div className="td-crumbs">
            <span>
              {data.school_class} · {data.academic_year}
            </span>
            <span className="td-sep">/</span>
            <span>{data.first_name}</span>
          </div>
          <h1 className="td-title">Class overview</h1>
          <div className="td-date">{formatDayLong(data.today)}</div>
        </div>

        <div className="td-actions">
          <button type="button" className="td-btn td-btn-light" onClick={exportReport}>
            <Download size={16} strokeWidth={1.75} />
            <span>Export report</span>
          </button>
          <Link to="/attendance" className="td-btn td-btn-dark">
            <ClipboardCheck size={16} strokeWidth={1.75} />
            <span>{fullyMarked ? "Edit attendance" : "Mark attendance"}</span>
          </Link>
        </div>
      </div>

      {/* Today's attendance: four separate cards in one row */}
      <section className="td-today" aria-label="Today's attendance">
        <div className="td-card-head">
          <h2 className="td-card-title">Today's attendance</h2>
          <span className={`td-tag ${registerTag.cls}`}>
            {fullyMarked && <CircleCheck size={14} strokeWidth={2} />}
            {registerTag.text}
          </span>
        </div>

        <div className="td-stats">
          {stats.map((stat) => (
            <div className="td-card td-stat" key={stat.key}>
              <div className="td-stat-label">{stat.label}</div>
              <div className={`td-stat-value ${stat.alert ? "td-stat-alert" : ""}`}>
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Weekly comparison and register summary */}
      <div className="td-row2">
        <div className="td-summary-column">
          <div className="td-card td-completion-card">
            <h2 className="td-card-title">Register completion</h2>
            <div className="td-fraction">
              <span className="td-fraction-num">
                {recorded} / {total}
              </span>
              <span className="td-muted">recorded</span>
            </div>
            <div
              className="td-bar"
              role="progressbar"
              aria-label="Register completion"
              aria-valuenow={recorded}
              aria-valuemin={0}
              aria-valuemax={total}
            >
              <span
                className="td-bar-fill"
                style={{ width: `${percentRecorded}%` }}
              ></span>
            </div>
          </div>

          <div className="td-card td-attention-card">
            <h2 className="td-card-title">Needs attention</h2>
            {unmarkedStudents.length === 0 && absentStudents.length === 0 ? (
              <p className="td-clear">
                <CircleCheck size={16} strokeWidth={1.75} />
                Nothing needs attention
              </p>
            ) : (
              <div className="td-attention">
                {unmarkedStudents.length > 0 && (
                  <AttentionItem
                    students={unmarkedStudents}
                    title={`${plural(unmarkedStudents.length, "student")} not marked`}
                  />
                )}
                {absentStudents.length > 0 && (
                  <AttentionItem
                    students={absentStudents}
                    title={plural(absentStudents.length, "absence")}
                  />
                )}
              </div>
            )}
          </div>

          <TodaysClasses
            lessons={todaysLessons}
            loading={timetableLoading}
            error={timetableError}
          />
        </div>

        <div className="td-card td-chart-card">
          <div className="td-chart-head">
            <h2 className="td-card-title">
              {view === "week" ? "Weekly comparison" : "Day comparison"}
            </h2>
            <div className="td-toggle" role="tablist" aria-label="Comparison range">
              <button
                type="button"
                role="tab"
                aria-selected={view === "day"}
                className={`td-toggle-btn ${view === "day" ? "active" : ""}`}
                onClick={() => setView("day")}
              >
                Day
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "week"}
                className={`td-toggle-btn ${view === "week" ? "active" : ""}`}
                onClick={() => setView("week")}
              >
                Week
              </button>
            </div>
          </div>

          <div className="td-chart-transition" key={view}>
            <ComparisonChart data={data} view={view} />
          </div>
        </div>
      </div>

      {/* Student register */}
      <div className="td-row3">
        <div className="td-card td-card-flush">
          <div className="td-register-head">
            <div className="td-head-left">
              <h2 className="td-card-title">Student register</h2>
              <span className="td-count">{students.length}</span>
            </div>
            <label className="td-filter-wrap">
              <span className="td-visually-hidden">Filter students by attendance status</span>
              <select
                className="td-filter"
                value={registerFilter}
                onChange={(event) => {
                  setRegisterFilter(event.target.value);
                  setCurrentPage(0);
                }}
              >
                <option value="ALL">All students · Today</option>
                <option value="PRESENT">Present</option>
                <option value="ABSENT">Absent</option>
                <option value="LATE">Late</option>
                <option value="EXCUSED">Excused</option>
                <option value="NOT_MARKED">Not marked</option>
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
          </div>

          {students.length === 0 ? (
            <div className="td-empty-panel">
              <div className="td-empty-title">No students enrolled yet</div>
              <p className="td-empty-text">
                Students enrolled in {data.school_class} for {data.academic_year}{" "}
                will appear here.
              </p>
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="td-empty-panel">
              <div className="td-empty-title">No students match this filter</div>
            </div>
          ) : (
            <div className="td-table-wrap">
              <table className="td-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Status</th>
                    <th className="td-col-follow">Follow-up</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pageStudents.map((student) => {
                    const info = student.status
                      ? statusInfo[student.status]
                      : notMarkedInfo;

                    return (
                      <tr key={student.enrollment_id}>
                        <td>
                          <div className="td-student">
                            {student.photo ? (
                              <img
                                src={student.photo}
                                alt=""
                                className="td-avatar"
                              />
                            ) : (
                              <div className="td-avatar">{getInitials(student.name)}</div>
                            )}
                            <span>{student.name}</span>
                          </div>
                        </td>
                        <td>
                          <span className={`td-chip ${info.chip}`}>{info.label}</span>
                        </td>
                        <td className={`td-col-follow td-follow ${student.status === "ABSENT" ? "td-follow-alert" : ""}`}>
                          {student.status === "PRESENT" ? "—" : info.follow}
                        </td>
                        <td>
                          <Link to="/attendance" className="td-action">
                            View
                            <ExternalLink size={12} strokeWidth={1.75} />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="td-table-foot">
            <label className="td-page-size-label">
              Rows per page
              <select
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setCurrentPage(0);
                }}
                aria-label="Rows per page"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={25}>25</option>
              </select>
            </label>
            <span>{shownFrom}–{shownTo} of {filteredStudents.length}</span>
            <div className="td-pagination">
              <button
                type="button"
                aria-label="Previous page"
                disabled={currentPage === 0}
                onClick={() => setCurrentPage((page) => page - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                aria-label="Next page"
                disabled={currentPage >= pageCount - 1}
                onClick={() => setCurrentPage((page) => page + 1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </DashboardShell>
  );
}

export default TeacherDashboard;