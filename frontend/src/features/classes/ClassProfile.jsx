import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useOutletContext, useParams } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import Breadcrumbs from "../../components/Breadcrumbs";
import DayChart from "../../components/DayChart";
import CustomDropdown from "../../components/CustomDropdown";
import PageSkeleton from "../../components/PageSkeleton";
import Pager from "../../components/Pager";
import SearchField from "../../components/SearchField";
import Segments from "../../components/Segments";
import {
  downloadCsv,
  formatMonthDay,
  formatWeekdayShort,
  plural,
} from "../../utils/format";
import "./ClassProfile.css";

// Django's own admin site, where classes and teachers are edited for now.
const ADMIN_URL = `http://${window.location.hostname}:8000/admin/`;

// Below this, a student's attendance is shown in red.
const LOW_ATTENDANCE = 88;

const GENDERS = [
  { value: "all", label: "All" },
  { value: "boys", label: "Boys" },
  { value: "girls", label: "Girls" },
];

const STATUS_TONES = {
  present: "is-green",
  late: "is-orange",
  excused: "is-blue",
  absent: "is-red",
};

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

function StudentTable({ students, hasAttendance }) {
  return (
    <div className="ui-table-wrap">
      <table className={`ui-table has-links ${hasAttendance ? "cp-table" : ""}`}>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Gender</th>
            {hasAttendance && (
              <>
                <th scope="col">Today</th>
                <th scope="col" className="is-number">
                  This term
                </th>
              </>
            )}
            <th scope="col">
              <span className="ui-hidden">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {students.map((student) => {
            const rate = student.attendance_rate;
            const status = student.today_status;
            return (
              <tr key={student.id}>
                <th scope="row">
                  <span className="ui-person">
                    <Avatar name={studentName(student)} photo={student.photo} />
                    <Link className="ui-open" to={`/students/${student.id}`}>
                      {studentName(student)}
                    </Link>
                  </span>
                </th>
                <td>{genderOf(student) || "–"}</td>
                {hasAttendance && (
                  <>
                    <td>
                      <span
                        className={`ui-status ${STATUS_TONES[String(status).toLowerCase()] || ""}`}
                      >
                        {status || "Not marked"}
                      </span>
                    </td>
                    <td
                      className={`is-number ${rate < LOW_ATTENDANCE && typeof rate === "number" ? "cp-low" : ""}`}
                    >
                      {typeof rate === "number" ? `${rate}%` : "–"}
                    </td>
                  </>
                )}
                <td className="is-arrow">
                  <ChevronRight size={16} aria-hidden="true" />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const PAGE_SIZES = [10, 25, 50].map((size) => ({ value: size, label: size }));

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
              "Check your connection and try again.",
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

  const breadcrumbs = (
    <Breadcrumbs
      items={[
        { label: "Classes", to: "/classes" },
        { label: schoolClass?.name || "Class", current: true },
      ]}
    />
  );

  if (loading) {
    return (
      <div className="ui-page">
        {breadcrumbs}
        <PageSkeleton label="Loading class" cards={[260, [640, 420]]} />
      </div>
    );
  }

  if (error || !schoolClass) {
    return (
      <div className="ui-page">
        {breadcrumbs}
        <div className="ui-message" role="alert">
          <h2>{error ? "This class didn’t load" : "Class not found"}</h2>
          {error && <p>{error}</p>}
          {error ? (
            <button
              type="button"
              className="ui-button"
              onClick={() => setRetryKey((current) => current + 1)}
            >
              Try again
            </button>
          ) : (
            <Link to="/classes" className="ui-button">
              All classes
            </Link>
          )}
        </div>
      </div>
    );
  }

  // ----- Extra numbers from /school-classes/<id>/profile/ -----
  // attendance_week: [{ date: "2026-12-18", rate: 91.9 }, ...]  (last 7 days with attendance)
  // subjects:        [{ name: "Mathematics", teacher: "Ian Mwangi" }, ...]
  const week = extras?.attendance_week || [];
  const subjects = extras?.subjects || [];

  const pageCount = Math.max(1, Math.ceil(visibleStudents.length / pageSize));
  const safePage = Math.min(currentPage, pageCount - 1);
  const pageStudents = visibleStudents.slice(
    safePage * pageSize,
    (safePage + 1) * pageSize,
  );

  const room = typeof schoolClass.room === "string" ? schoolClass.room.trim() : "";
  const editUrl = `${ADMIN_URL}academics/schoolclass/${schoolClass.id}/change/`;

  const exportList = () => {
    downloadCsv(`${schoolClass.name}-students.csv`, [
      ["Student", "Gender"],
      ...classStudents.map((student) => [studentName(student), genderOf(student)]),
    ]);
  };

  return (
    <div className="ui-page ui-enter">
      {breadcrumbs}
      <header className="ui-header">
        <div>
          <h1 className="ui-title">{schoolClass.name}</h1>
          <p className="ui-sub">
            {[
              plural(classStudents.length, "student"),
              plural(boys, "boy"),
              plural(girls, "girl"),
              room && `Room ${room}`,
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
        </div>
        <div className="ui-actions">
          <button type="button" className="ui-button" onClick={exportList}>
            Export list
          </button>
          <a className="ui-button" href={editUrl} target="_blank" rel="noreferrer">
            Edit class
          </a>
        </div>
      </header>

      <div className="ui-row cp-columns">
        <section className="ui-card has-rows cp-students">
          <div className="ui-card-head">
            <h2 className="ui-heading">Students</h2>
            <div className="ui-actions">
              <SearchField
                label="Search students"
                value={query}
                onChange={(value) => {
                  setQuery(value);
                  setCurrentPage(0);
                }}
              />
              <Segments
                label="Gender"
                options={GENDERS}
                value={genderFilter}
                onChange={(value) => {
                  setGenderFilter(value);
                  setCurrentPage(0);
                }}
              />
            </div>
          </div>

          {visibleStudents.length === 0 ? (
            <p className="ui-empty" role="status">
              {classStudents.length ? "No students found." : "No students in this class yet."}
            </p>
          ) : (
            <>
              <StudentTable students={pageStudents} hasAttendance={extras !== null} />
              {visibleStudents.length > 10 && (
                <Pager
                  page={safePage}
                  pageSize={pageSize}
                  total={visibleStudents.length}
                  onChange={setCurrentPage}
                >
                  <div className="pager-rows">
                    Rows
                    <CustomDropdown
                      isSmall
                      fits
                      label="Rows on each page"
                      value={pageSize}
                      onChange={(size) => {
                        setPageSize(Number(size));
                        setCurrentPage(0);
                      }}
                      options={PAGE_SIZES}
                    />
                  </div>
                </Pager>
              )}
            </>
          )}
        </section>

        <div className="ui-stack cp-side">
          <section className="ui-card">
            <h2 className="ui-heading">Class teacher</h2>
            <div className="cp-teacher">
              {classTeacher ? (
                <>
                  <Avatar name={classTeacher.name} photo={classTeacher.photo} size="medium" />
                  <div>
                    <Link className="ui-open" to={`/teachers/${classTeacher.id}`}>
                      {classTeacher.name}
                    </Link>
                    <p>{classTeacher.phone_number || classTeacher.email}</p>
                  </div>
                </>
              ) : (
                <div className="ui-status is-orange">No class teacher</div>
              )}
              <a
                className="ui-button is-small"
                href={editUrl}
                target="_blank"
                rel="noreferrer"
              >
                {classTeacher ? "Change" : "Choose"}
              </a>
            </div>
          </section>

          <section className="ui-card">
            <h2 className="ui-heading">
              Attendance{week.length > 0 && <span>last {plural(week.length, "day")}</span>}
            </h2>
            {week.length > 0 ? (
              <DayChart
                items={week.map((day) => ({
                  key: day.date,
                  label: formatWeekdayShort(day.date),
                  detail: formatMonthDay(day.date),
                  value: Number(day.rate),
                }))}
                max={100}
                unit={5}
                format={(rate) => `${Math.round(rate)}%`}
              />
            ) : (
              <p className="ui-empty">No attendance recorded yet.</p>
            )}
          </section>

          <section className="ui-card has-rows">
            <h2 className="ui-heading">Subjects</h2>
            {subjects.length > 0 ? (
              <dl className="ui-facts cp-subjects">
                {subjects.map((subject) => (
                  <div key={subject.name}>
                    <dt>{subject.name}</dt>
                    <dd>{subject.teacher || "No teacher"}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="ui-empty">No subjects yet.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default ClassProfile;
