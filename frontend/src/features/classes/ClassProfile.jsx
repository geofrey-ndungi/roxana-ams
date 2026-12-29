import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useOutletContext, useParams } from "react-router-dom";
import {
  CircleAlert,
  CircleCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  Mail,
  Mars,
  Pencil,
  Phone,
  Search,
  Users,
  Venus,
} from "lucide-react";
import api from "../../api/axios";
import Breadcrumbs from "../../components/Breadcrumbs";
import { downloadCsv } from "../../utils/format";
import "./ClassProfile.css";

// Django's own admin site, where classes and teachers are edited for now.
const ADMIN_URL = `http://${window.location.hostname}:8000/admin/`;

const hasClassTeacher = (schoolClass) =>
  schoolClass.class_teacher !== null && schoolClass.class_teacher !== undefined;

// Works whether the API sends "name" or "first_name" and "last_name".
const studentName = (student) =>
  student.name ||
  [student.first_name, student.last_name].filter(Boolean).join(" ") ||
  "Unnamed student";

const genderOf = (student) => {
  const value = String(student.gender || "").trim().toLowerCase();
  if (value === "male" || value === "m") return "Boy";
  if (value === "female" || value === "f") return "Girl";
  return "";
};

const getInitials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

// "2026-12-18" becomes "Fri". UTC stops the day from shifting in some browsers.
const weekdayOf = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    timeZone: "UTC",
  });

const fullDayOf = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

function Avatar({ name, photo, large = false }) {
  const size = large ? "cp-avatar cp-avatar-large" : "cp-avatar";
  return photo ? (
    <img src={photo} alt="" className={size} />
  ) : (
    <span className={size} aria-hidden="true">
      {getInitials(name)}
    </span>
  );
}

function StatCard({ icon: Icon, tone, label, value }) {
  return (
    <article className="cp-stat">
      <span className={`cp-stat-icon cp-tone-${tone}`}>
        <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="cp-stat-copy">
        <strong>{value}</strong>
        <span>{label}</span>
      </span>
    </article>
  );
}

function ProfileSkeleton() {
  return (
    <div className="cp-loading" role="status">
      <span className="cp-spinner" aria-hidden="true" />
      Loading class...
    </div>
  );
}

function ClassProfile() {
  const { user } = useOutletContext();
  const { id } = useParams();
  const isAdmin = user?.role === "ADMIN";

  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  // The extra numbers from /school-classes/<id>/profile/ (attendance, subjects, student rates)
  const [extras, setExtras] = useState(null);

  const [query, setQuery] = useState("");
  const [genderFilter, setGenderFilter] = useState("all");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(0);

  // Loads the same three lists as the Classes page, then picks this class.
  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;

    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const [classResponse, studentResponse, teacherResponse, extrasResponse] =
          await Promise.all([
            api.get("/school-classes/"),
            api.get("/students/"),
            api.get("/teachers/"),
            // These numbers are extra: if this call fails, the page still opens.
            api.get(`/school-classes/${id}/profile/`).catch(() => null),
          ]);

        if (
          !Array.isArray(classResponse.data) ||
          !Array.isArray(studentResponse.data?.students) ||
          !Array.isArray(teacherResponse.data)
        ) {
          throw new Error("The class page returned unexpected data.");
        }

        if (active) {
          setClasses(classResponse.data);
          setStudents(studentResponse.data.students);
          setTeachers(teacherResponse.data);
          setExtras(extrasResponse?.data || null);
        }
      } catch (requestError) {
        if (active) {
          const detail = requestError.response?.data?.detail;
          setError(
            (typeof detail === "string" && detail) ||
              requestError.message ||
              "Could not load this class. Please try again.",
          );
          console.error(requestError);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [isAdmin, id, retryKey]);

  const schoolClass = classes.find((item) => String(item.id) === String(id));

  const classTeacher =
    schoolClass && hasClassTeacher(schoolClass)
      ? teachers.find((teacher) => String(teacher.id) === String(schoolClass.class_teacher))
      : null;

  const classStudents = useMemo(() => {
    if (!schoolClass) return [];

    // Add each student's attendance_rate and today_status from the profile call
    const stats = new Map(
      (extras?.student_stats || []).map((item) => [String(item.id), item]),
    );

    return students
      .filter((student) => student.class_name === schoolClass.name)
      .map((student) => ({ ...student, ...(stats.get(String(student.id)) || {}) }))
      .sort((a, b) => studentName(a).localeCompare(studentName(b)));
  }, [students, schoolClass, extras]);

  const boys = classStudents.filter((s) => genderOf(s) === "Boy").length;
  const girls = classStudents.filter((s) => genderOf(s) === "Girl").length;

  const visibleStudents = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return classStudents.filter((student) => {
      const matchesName = !term || studentName(student).toLocaleLowerCase().includes(term);
      const matchesGender =
        genderFilter === "all" ||
        genderOf(student) === (genderFilter === "boys" ? "Boy" : "Girl");
      return matchesName && matchesGender;
    });
  }, [classStudents, query, genderFilter]);

  if (!isAdmin) return <Navigate to="/" replace />;

  const retry = () => setRetryKey((current) => current + 1);

  // ----- Loading, error and "no such class" -----
  if (loading) {
    return (
      <div className="cp-page">
        <Breadcrumbs items={[{ label: "Classes", to: "/classes" }, { label: "Class", current: true }]} />
        <ProfileSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="cp-page">
        <Breadcrumbs items={[{ label: "Classes", to: "/classes" }, { label: "Class", current: true }]} />
        <div className="cp-panel cp-empty" role="alert">
          <h2>Class unavailable</h2>
          <p>{error}</p>
          <button type="button" className="cp-btn" onClick={retry}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!schoolClass) {
    return (
      <div className="cp-page">
        <Breadcrumbs items={[{ label: "Classes", to: "/classes" }, { label: "Not found", current: true }]} />
        <div className="cp-panel cp-empty">
          <h2>Class not found</h2>
          <p>This class may have been removed, or the link is wrong.</p>
          <Link to="/classes" className="cp-btn">
            Back to classes
          </Link>
        </div>
      </div>
    );
  }

  // ----- Extra numbers from /school-classes/<id>/profile/ -----
  // attendance_week: [{ date: "2026-12-18", rate: 91.9 }, ...]  (last 7 days with attendance)
  // subjects:        [{ name: "Mathematics", teacher: "Ian Mwangi" }, ...]
  // If the call failed, both are null and the cards say they aren't available.
  const week =
    Array.isArray(extras?.attendance_week) && extras.attendance_week.length > 0
      ? extras.attendance_week
      : null;
  const subjects = Array.isArray(extras?.subjects) ? extras.subjects : null;

  const weekRates = week ? week.map((day) => Number(day.rate)) : [];
  const weekAverage = week
    ? weekRates.reduce((sum, rate) => sum + rate, 0) / weekRates.length
    : null;
  const weekMin = week ? Math.min(...weekRates) : 0;
  const weekMax = week ? Math.max(...weekRates) : 0;
  const barFloor = week ? Math.min(80, Math.floor(weekMin / 5) * 5) : 80;

  // The "Attendance this term" and "Today" columns appear when the profile call worked.
  // Each student gets attendance_rate (a number, or null) and today_status ("Present", or null).
  const hasRate = extras !== null;
  const hasToday = extras !== null;
  const columns = ["2.2fr", "0.9fr", hasRate && "1.5fr", hasToday && "1.1fr", "0.6fr"]
    .filter(Boolean)
    .join(" ");

  const pageCount = Math.max(1, Math.ceil(visibleStudents.length / pageSize));
  const safePage = Math.min(currentPage, pageCount - 1);
  const pageStart = safePage * pageSize;
  const pageStudents = visibleStudents.slice(pageStart, pageStart + pageSize);
  const shownFrom = visibleStudents.length === 0 ? 0 : pageStart + 1;
  const shownTo = Math.min(pageStart + pageSize, visibleStudents.length);

  const room = typeof schoolClass.room === "string" ? schoolClass.room.trim() : "";
  const editUrl = `${ADMIN_URL}academics/schoolclass/${schoolClass.id}/change/`;

  const exportList = () => {
    const rows = [["Student", "Gender"]];
    classStudents.forEach((student) => {
      rows.push([studentName(student), genderOf(student)]);
    });
    downloadCsv(
      `${schoolClass.name}-students.csv`.replace(/\s+/g, "-").toLowerCase(),
      rows,
    );
  };

  return (
    <div className="cp-page">
      <Breadcrumbs
        items={[
          { label: "Classes", to: "/classes" },
          { label: schoolClass.name, current: true },
        ]}
      />

      <header className="cp-heading">
        <div>
          <h1>{schoolClass.name}</h1>
          <p className="cp-meta">
            <span>
              Class teacher: {classTeacher ? classTeacher.name : "Unassigned"}
            </span>
            <span>{room ? `Room ${room}` : "Room not set"}</span>
          </p>
        </div>
        <div className="cp-actions">
          <button type="button" className="cp-btn" onClick={exportList}>
            <Download size={16} strokeWidth={1.75} aria-hidden="true" />
            Export list
          </button>
          <a className="cp-btn cp-btn-dark" href={editUrl} target="_blank" rel="noreferrer">
            <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
            Edit class
          </a>
        </div>
      </header>

      <section className="cp-stats" aria-label="Class numbers">
        <StatCard icon={Users} tone="0" label="Students" value={classStudents.length} />
        <StatCard icon={Mars} tone="3" label="Boys" value={boys} />
        <StatCard icon={Venus} tone="2" label="Girls" value={girls} />
        <StatCard
          icon={CircleCheck}
          tone="1"
          label="Attendance this week"
          value={weekAverage === null ? "—" : `${weekAverage.toFixed(1)}%`}
        />
      </section>

      <div className="cp-layout">
        {/* Students */}
        <section className="cp-panel" aria-label="Students">
          <div className="cp-panel-head">
            <div className="cp-title-row">
              <h2>Students</h2>
              <span className="cp-count">{visibleStudents.length}</span>
            </div>
            <div className="cp-tools">
              <label className="cp-find">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setCurrentPage(0);
                  }}
                  placeholder="Search students"
                  aria-label="Search students"
                />
              </label>
              <div className="cp-seg" role="group" aria-label="Gender">
                {[
                  ["all", "All"],
                  ["boys", "Boys"],
                  ["girls", "Girls"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={genderFilter === value}
                    onClick={() => {
                      setGenderFilter(value);
                      setCurrentPage(0);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {classStudents.length === 0 ? (
            <div className="cp-empty cp-empty-inline">
              <h3>No students in this class yet</h3>
              <p>Students enrolled in {schoolClass.name} will appear here.</p>
            </div>
          ) : visibleStudents.length === 0 ? (
            <div className="cp-empty cp-empty-inline">
              <h3>No students match</h3>
              <p>Try a different name or change the filter.</p>
            </div>
          ) : (
            <div className="cp-scroll">
              <div className="cp-table" style={{ "--cp-cols": columns }}>
                <div className="cp-row cp-row-head" aria-hidden="true">
                  <span>Student</span>
                  <span>Gender</span>
                  {hasRate && <span>Attendance this term</span>}
                  {hasToday && <span>Today</span>}
                  <span />
                </div>
                {pageStudents.map((student) => (
                  <div className="cp-row" key={student.id}>
                    <Link
                      className="cp-student cp-student-link"
                      to={`/students/${student.id}`}
                      aria-label={`View ${studentName(student)}'s profile`}
                    >
                      <Avatar name={studentName(student)} photo={student.photo} />
                      {studentName(student)}
                    </Link>
                    <span className="cp-muted">{genderOf(student) || "—"}</span>
                    {hasRate && (
                      <span className="cp-rate">
                        {typeof student.attendance_rate === "number" ? (
                          <>
                            <strong>{student.attendance_rate}%</strong>
                            <i>
                              <s
                                className={student.attendance_rate < 88 ? "is-low" : ""}
                                style={{ width: `${student.attendance_rate}%` }}
                              />
                            </i>
                          </>
                        ) : (
                          "—"
                        )}
                      </span>
                    )}
                    {hasToday && (
                      <span>
                        {student.today_status ? (
                          <span
                            className={`cp-chip cp-chip-${String(student.today_status).toLowerCase()}`}
                          >
                            {student.today_status}
                          </span>
                        ) : (
                          <span className="cp-chip cp-chip-warn">Not marked</span>
                        )}
                      </span>
                    )}
                    <Link className="cp-view" to={`/students/${student.id}`}>
                      View
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="cp-foot">
            <label>
              Rows per page
              <select
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setCurrentPage(0);
                }}
                aria-label="Rows per page"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </label>
            <span>
              {shownFrom}–{shownTo} of {visibleStudents.length}
            </span>
            <div className="cp-pager">
              <button
                type="button"
                aria-label="Previous page"
                disabled={safePage === 0}
                onClick={() => setCurrentPage(safePage - 1)}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                aria-label="Next page"
                disabled={safePage >= pageCount - 1}
                onClick={() => setCurrentPage(safePage + 1)}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </section>

        {/* Side cards */}
        <div className="cp-side">
          <section className="cp-panel cp-pad" aria-label="Class teacher">
            <div className="cp-title-row cp-between">
              <h2>Class teacher</h2>
              {classTeacher && (
                <a className="cp-link" href={editUrl} target="_blank" rel="noreferrer">
                  Change
                </a>
              )}
            </div>

            {classTeacher ? (
              <>
                <div className="cp-teacher">
                  <Avatar name={classTeacher.name} large />
                  <div>
                    <strong>{classTeacher.name}</strong>
                    <span>Class teacher, {schoolClass.name}</span>
                  </div>
                </div>
                <div className="cp-lines">
                  {classTeacher.email && (
                    <div>
                      <Mail size={15} aria-hidden="true" />
                      {classTeacher.email}
                    </div>
                  )}
                  {classTeacher.phone_number && (
                    <div>
                      <Phone size={15} aria-hidden="true" />
                      {classTeacher.phone_number}
                    </div>
                  )}
                  {!classTeacher.email && !classTeacher.phone_number && (
                    <div className="cp-faint">No contact added</div>
                  )}
                </div>
                <Link className="cp-link cp-link-block" to={`/teachers/${classTeacher.id}`}>
                  View teacher profile
                </Link>
              </>
            ) : (
              <div className="cp-unassigned">
                <CircleAlert size={18} aria-hidden="true" />
                <div>
                  <strong>No class teacher</strong>
                  <span>This class does not have a class teacher yet.</span>
                  <a className="cp-btn cp-btn-dark" href={editUrl} target="_blank" rel="noreferrer">
                    Assign teacher
                  </a>
                </div>
              </div>
            )}
          </section>

          <section className="cp-panel cp-pad" aria-label="Attendance, last 7 days">
            <h2>Attendance, last 7 days</h2>
            {week ? (
              <>
                <div className="cp-bars">
                  {week.map((day, index) => {
                    const rate = Number(day.rate);
                    const height = Math.max(6, ((rate - barFloor) / (100 - barFloor)) * 100);
                    const low = weekMin < weekMax && rate === weekMin;
                    return (
                      <div key={day.date} title={`${fullDayOf(day.date)}: ${rate}%`}>
                        <i
                          className={low ? "is-low" : ""}
                          style={{
                            height: `${height}%`,
                            animationDelay: `${index * 32}ms`,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="cp-days">
                  {week.map((day) => (
                    <span key={day.date}>{weekdayOf(day.date)}</span>
                  ))}
                </div>
              </>
            ) : (
              <p className="cp-note">Attendance for this class isn’t available yet.</p>
            )}
          </section>

          <section className="cp-panel cp-pad" aria-label="Subjects">
            <div className="cp-title-row cp-between">
              <h2>Subjects</h2>
              {subjects && subjects.length > 0 && (
                <span className="cp-count">{subjects.length}</span>
              )}
            </div>
            {subjects && subjects.length > 0 ? (
              <ul className="cp-subjects">
                {subjects.map((subject) => (
                  <li key={subject.name}>
                    {subject.name}
                    <span>{subject.teacher || "No teacher"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cp-note">
                {subjects ? "No subjects added to this class yet." : "Subjects aren’t available yet."}
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default ClassProfile;