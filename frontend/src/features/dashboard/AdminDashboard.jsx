import { useState, useEffect, useRef } from "react";
import {
  Download,
  TriangleAlert,
  Search,
  ExternalLink,
  Plus,
  RotateCw,
  Users,
  GraduationCap,
  Building2,
  BookOpen,
} from "lucide-react";
import api from "../../api/axios";
import { downloadCsv } from "../../utils/format";
import "./AdminDashboard.css";

// Django's own admin site, where classes and teachers are managed for now.
const ADMIN_URL = `http://${window.location.hostname}:8000/admin/`;

const classStatus = {
  RECORDED: { label: "Recorded", cls: "ad-chip-ok" },
  PARTLY_RECORDED: { label: "Partly recorded", cls: "ad-chip-warn" },
  NOT_MARKED: { label: "Not marked", cls: "ad-chip-warn" },
  NO_STUDENTS: { label: "No students", cls: "ad-chip-none" },
};

// "2026-12-18" -> "Fri, Dec 18" (UTC so the day never shifts)
const formatDay = (date, options) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    ...options,
    timeZone: "UTC",
  });

function DashboardShell({ children }) {
  return (
    <div className="ad-bg">
      <div className="ad-page">{children}</div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <div className="ad-skeleton">
        <div className="ad-skel-bar" style={{ width: 220, height: 28 }}></div>
        <div className="ad-skel-bar" style={{ width: 280, marginTop: 12 }}></div>
      </div>
      <div className="ad-card ad-skeleton">
        <div className="ad-skel-block" style={{ height: 100 }}></div>
      </div>
      <div className="ad-card ad-skeleton">
        <div className="ad-skel-block" style={{ height: 320 }}></div>
      </div>
      <div className="ad-card ad-skeleton">
        <div className="ad-skel-block" style={{ height: 400 }}></div>
      </div>
    </>
  );
}

// The chart itself. It measures its own width, so the SVG always fills the
// card (a fixed viewBox with a fixed CSS height leaves empty space at the sides).
function TrendPlot({ points, today }) {
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(700);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(300, Math.round(entry.contentRect.width)));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const W = width;
  const H = 240;
  const pad = { left: 44, right: 18, top: 16, bottom: 36 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const rates = points.map((p) => p.rate);
  let low = Math.max(0, Math.floor((Math.min(...rates) - 2) / 5) * 5);
  let high = Math.min(100, Math.ceil((Math.max(...rates) + 2) / 5) * 5);
  if (high - low < 10) low = Math.max(0, high - 10);

  const step = high - low <= 20 ? 5 : high - low <= 50 ? 10 : 20;
  low = Math.floor(low / step) * step;
  high = Math.min(100, Math.ceil(high / step) * step);

  const ticks = [];
  for (let t = low; t <= high; t += step) ticks.push(t);

  const xFor = (i) => pad.left + plotW * (i / (points.length - 1));
  const yFor = (rate) => pad.top + plotH * (1 - (rate - low) / (high - low));

  // Smooth curve: each segment leaves and enters flat, so it never overshoots.
  const coords = points.map((p, i) => [xFor(i), yFor(p.rate)]);
  let curve = `M${coords[0][0]},${coords[0][1]}`;
  for (let i = 1; i < coords.length; i++) {
    const [x0, y0] = coords[i - 1];
    const [x1, y1] = coords[i];
    const mx = (x0 + x1) / 2;
    curve += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  const baseline = pad.top + plotH;
  const last = coords[coords.length - 1];
  const area = `${curve} L${last[0]},${baseline} L${coords[0][0]},${baseline} Z`;

  const lowestRate = Math.min(...rates);
  const activeIndex = hover ?? points.length - 1;
  const active = points[activeIndex];
  const [ax, ay] = coords[activeIndex];

  const handleMove = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round((e.clientX - box.left - pad.left) / (plotW / (points.length - 1)));
    setHover(Math.min(Math.max(i, 0), points.length - 1));
  };

  return (
    <div className="ad-chart-wrap" ref={wrapRef}>
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="ad-chart"
        role="img"
        aria-label="Present rate trend"
        onPointerMove={handleMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="adGrad" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--ad-line)", stopOpacity: 0.2 }} />
            <stop offset="100%" style={{ stopColor: "var(--ad-line)", stopOpacity: 0 }} />
          </linearGradient>
        </defs>

        {ticks.map((t) => (
          <g key={t}>
            <line className="ad-chart-grid" x1={pad.left} x2={W - pad.right} y1={yFor(t)} y2={yFor(t)} />
            <text className="ad-chart-tick" x={pad.left - 8} y={yFor(t) + 4} textAnchor="end">
              {t}%
            </text>
          </g>
        ))}

        <path d={area} fill="url(#adGrad)" />
        <path className="ad-chart-line" d={curve} />

        {points.map((p, i) => (
          <g key={p.date}>
            {p.rate === lowestRate && (
              <circle className="ad-chart-pt-low" cx={coords[i][0]} cy={coords[i][1]} r="4" />
            )}
            <text className="ad-chart-xlabel" x={coords[i][0]} y={H - 12} textAnchor="middle">
              {formatDay(p.date, { day: "numeric", month: "short" })}
            </text>
          </g>
        ))}

        <line className="ad-chart-guide" x1={ax} x2={ax} y1={pad.top} y2={baseline} />
        <circle className="ad-chart-pt-active" cx={ax} cy={ay} r="5" />
      </svg>

      <div
        className={`ad-tip ${ay < 90 ? "ad-tip-below" : "ad-tip-above"}`}
        style={{ left: Math.min(Math.max(ax, 52), W - 52), top: ay }}
      >
        <span>
          {formatDay(active.date, { weekday: "short", day: "numeric", month: "short" })}
          {active.date === today ? " (today)" : ""}
        </span>
        <strong>{active.rate}%</strong>
      </div>
    </div>
  );
}

// Present rate over the last recorded days.
function RateTrendChart({ trend, today }) {
  const points = trend.filter((day) => day.rate !== null);

  if (points.length < 3) {
    return (
      <div className="ad-chart-empty">
        <div className="ad-chart-empty-title">Not enough days recorded yet</div>
        <p>The trend will appear here as soon as there are at least 3 recorded school days.</p>
      </div>
    );
  }

  return <TrendPlot points={points} today={today} />;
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
      <DashboardShell>
        <p className="ad-error">{error}</p>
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

  // A school with no classes at all
  if (data.classes.length === 0) {
    return (
      <DashboardShell>
        <div className="ad-card ad-empty-card">
          <div className="ad-empty-icon"><Plus size={26} strokeWidth={1.5} /></div>
          <h2 className="ad-empty-title">No classes yet</h2>
          <p className="ad-empty-text">
            Create your first class and assign a teacher so attendance can be recorded.
          </p>
          <div className="ad-empty-actions">
            <a className="ad-btn ad-btn-dark" href={`${ADMIN_URL}academics/schoolclass/add/`} target="_blank" rel="noreferrer">
              <Plus size={16} strokeWidth={1.75} /> Create first class
            </a>
            <button type="button" className="ad-btn ad-btn-light" onClick={loadDashboard}>
              <RotateCw size={16} strokeWidth={1.75} /> Check again
            </button>
          </div>
        </div>
      </DashboardShell>
    );
  }

  const { totals, attendance, trend, classes, attention } = data;
  const missing = attention.missing_attendance;
  const noTeacher = attention.no_teacher;
  const needsAttention = missing.length > 0 || noTeacher.length > 0;

  const recordedShare = attendance.classes_total
    ? (attendance.classes_recorded / attendance.classes_total) * 100
    : 0;

  const totalTiles = [
    { label: "Students", value: totals.students, icon: Users, tone: "blue" },
    { label: "Teachers", value: totals.teachers, icon: GraduationCap, tone: "green" },
    { label: "Classes", value: totals.classes, icon: Building2, tone: "amber" },
    { label: "Subjects", value: totals.subjects, icon: BookOpen, tone: "violet" },
  ];

  const fullDate = formatDay(data.today, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const shortDate = formatDay(data.today, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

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
    <DashboardShell>
      {/* Title and export */}
      <div className="ad-top">
        <div>
          <h1 className="ad-title">School overview</h1>
          <p className="ad-subtitle">{fullDate}</p>
        </div>
        <button type="button" className="ad-btn ad-btn-light" onClick={exportReport}>
          <Download size={16} strokeWidth={1.75} /> Export report
        </button>
      </div>

      {/* Totals */}
      <div className="ad-totals">
        {totalTiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <div className="ad-total" key={tile.label}>
              <div className={`ad-total-icon ad-total-icon-${tile.tone}`}>
                <Icon size={20} strokeWidth={1.75} />
              </div>
              <div className="ad-total-copy">
                <span className="ad-total-label">{tile.label}</span>
                <div className="ad-total-value">{tile.value}</div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="ad-mid">
        <div className="ad-card ad-attendance-card">
          <div className="ad-card-head">
            <h2 className="ad-card-title">Today's attendance</h2>
            <span className="ad-attendance-date">{shortDate}</span>
          </div>
          {attendance.recorded === 0 ? (
            <div className="ad-attendance-empty">
              <strong>Nothing recorded yet</strong>
              <span>{attendance.classes_recorded} of {attendance.classes_total} classes have been marked today.</span>
            </div>
          ) : (
            <div className="ad-present-total">
              <span className="ad-present-value">{attendance.counts.PRESENT}</span>
              <span className="ad-present-label">Present</span>
            </div>
          )}
          <div className="ad-attendance-counts">
            <div><strong>{attendance.counts.PRESENT}</strong><span><i className="ad-status-dot ad-status-present" />Present</span></div>
            <div><strong>{attendance.counts.ABSENT}</strong><span><i className="ad-status-dot ad-status-absent" />Absent</span></div>
            <div><strong>{attendance.counts.LATE}</strong><span><i className="ad-status-dot ad-status-late" />Late</span></div>
            <div><strong>{attendance.counts.EXCUSED}</strong><span><i className="ad-status-dot ad-status-excused" />Excused</span></div>
          </div>
          <div className="ad-classes-recorded">
            <div className="ad-classes-recorded-row">
              <span>Classes recorded</span>
              <strong>{attendance.classes_recorded} / {attendance.classes_total}</strong>
            </div>
            <div className="ad-progress">
              <div className="ad-progress-fill" style={{ width: `${recordedShare}%` }} />
            </div>
          </div>
        </div>
        <div className="ad-card ad-trend-card">
          <div className="ad-card-head">
            <h2 className="ad-card-title">Attendance trend</h2>
            <span className="ad-month">Last 7 school days</span>
          </div>
          <RateTrendChart trend={trend} today={data.today} />
        </div>
      </div>

      {/* Classes table */}
      <div className="ad-card ad-table-card">
        <div className="ad-table-head">
          <div className="ad-table-title">
            <h2 className="ad-card-title">Classes</h2>
            <span className="ad-count">{classes.length}</span>
          </div>
          <div className="ad-filters">
            <div className="ad-search">
              <Search size={14} strokeWidth={1.75} />
              <input
                type="text"
                placeholder="Search class or teacher..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select className="ad-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All statuses</option>
              <option value="RECORDED">Recorded</option>
              <option value="PARTLY_RECORDED">Partly recorded</option>
              <option value="NOT_MARKED">Not marked</option>
              <option value="NO_STUDENTS">No students</option>
            </select>
          </div>
        </div>

        {needsAttention && (
          <div className="ad-attention-summary">
            <TriangleAlert size={18} strokeWidth={1.75} />
            <span>
              {missing.length > 0 && (
                <>
                  {missing.length} {missing.length === 1 ? "class needs" : "classes need"} attendance
                </>
              )}
              {missing.length > 0 && noTeacher.length > 0 && " · "}
              {noTeacher.length > 0 && <>{noTeacher.map((c) => c.name).join(", ")} needs a class teacher</>}
            </span>
          </div>
        )}

        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Class teacher</th>
                <th>Students</th>
                <th>Today's status</th>
                <th>Present rate</th>
                <th className="ad-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {visibleClasses.map((c) => (
                <tr key={c.id}>
                  <td className="ad-strong">{c.name}</td>
                  <td>
                    {c.teacher ? (
                      c.teacher
                    ) : (
                      <span className="ad-chip ad-chip-warn">Unassigned</span>
                    )}
                  </td>
                  <td>{c.student_count}</td>
                  <td>
                    <span className={`ad-chip ${classStatus[c.status].cls}`}>
                      {classStatus[c.status].label}
                    </span>
                  </td>
                  <td>
                    {c.rate === null ? (
                      <span className="ad-faint">—</span>
                    ) : (
                      <span className="ad-rate-value">{c.rate}%</span>
                    )}
                  </td>
                  <td className="ad-right">
                    <a className="ad-action" href={`${ADMIN_URL}academics/schoolclass/${c.id}/change/`} target="_blank" rel="noreferrer">
                      Manage <ExternalLink size={12} strokeWidth={1.75} />
                    </a>
                  </td>
                </tr>
              ))}

              {visibleClasses.length === 0 && (
                <tr>
                  <td colSpan="6" className="ad-no-match">No classes match your search.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardShell>
  );
}

export default AdminDashboard;