import { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  CircleAlert,
  DoorOpen,
  Grid2X2,
  List,
  Search,
  Users,
} from "lucide-react";
import { Link, Navigate, useOutletContext } from "react-router-dom";
import api from "../../api/axios";
import Breadcrumbs from "../../components/Breadcrumbs";
import classroomIcon from "../../assets/teachers/class.svg";
import studentsIcon from "../../assets/teachers/people.svg";
import "./Classes.css";

const classOrder = (left, right) =>
  left.name.localeCompare(right.name, undefined, {
    numeric: true,
    sensitivity: "base",
  });

const gradeOf = (className) => {
  const match = className.match(/^grade\s*(\d+)/i);
  return match ? `Grade ${Number(match[1])}` : "Other";
};

const emptyCounts = () => ({ students: 0, boys: 0, girls: 0 });
const hasClassTeacher = (schoolClass) =>
  schoolClass.class_teacher !== null && schoolClass.class_teacher !== undefined;

// Where a class opens when you click it. The route in your router is:
//   <Route path="classes/:id" element={<ClassProfile />} />   - this is a route App.jsx


const classPath = (schoolClass) => `/classes/${schoolClass.id}`;

function SummaryCard({ icon: Icon, image, tone = "blue", label, value }) {
  return (
    <article className={`classes-summary-card classes-summary-${tone}`}>
      <span className="classes-summary-icon">
        {image ? (
          <img src={image} alt="" aria-hidden="true" />
        ) : (
          <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
        )}
      </span>
      <span className="classes-summary-copy">
        <strong>{value}</strong>
        <span>{label}</span>
      </span>
    </article>
  );
}

function TeacherAssignment({ teacherName }) {
  return teacherName ? (
    <span className="classes-teacher-name">{teacherName}</span>
  ) : (
    <span className="classes-unassigned">
      <CircleAlert size={14} strokeWidth={1.8} aria-hidden="true" />
      Unassigned
    </span>
  );
}

function ClassCard({ schoolClass }) {
  const { counts } = schoolClass;
  const room =
    typeof schoolClass.room === "string" ? schoolClass.room.trim() : "";

  return (
    <Link className="classes-card" to={classPath(schoolClass)}>
      <div className="classes-card-heading">
        <span className="classes-class-icon">
          <img src={classroomIcon} alt="" aria-hidden="true" />
        </span>
        <h3>{schoolClass.name}</h3>
        <ChevronRight size={16} className="classes-open" aria-hidden="true" />
      </div>

      <div className="classes-card-teacher">
        <span>Class teacher</span>
        <TeacherAssignment teacherName={schoolClass.teacherName} />
      </div>

      <div className="classes-card-footer">
        <span>
          <Users size={15} strokeWidth={1.75} aria-hidden="true" />
          {counts.students} {counts.students === 1 ? "student" : "students"}
        </span>
        <span>
          <DoorOpen size={15} strokeWidth={1.75} aria-hidden="true" />
          {room ? `Room ${room}` : "Room unavailable"}
        </span>
      </div>
    </Link>
  );
}

function Classes() {
  const { user } = useOutletContext();
  const isAdmin = user?.role === "ADMIN";
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [query, setQuery] = useState("");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [teacherFilter, setTeacherFilter] = useState("all");
  const [view, setView] = useState("list");

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;

    const loadClasses = async () => {
      setLoading(true);
      setError("");

      try {
        const [classResponse, studentResponse, teacherResponse] =
          await Promise.all([
            api.get("/school-classes/"),
            api.get("/students/"),
            api.get("/teachers/"),
          ]);

        if (
          !Array.isArray(classResponse.data) ||
          !Array.isArray(studentResponse.data?.students) ||
          !Array.isArray(teacherResponse.data)
        ) {
          throw new Error("The class directory returned unexpected data.");
        }

        if (active) {
          setClasses(classResponse.data);
          setStudents(studentResponse.data.students);
          setTeachers(teacherResponse.data);
        }
      } catch (requestError) {
        if (active) {
          const responseMessage = requestError.response?.data?.detail;
          setError(
            (typeof responseMessage === "string" && responseMessage) ||
              requestError.message ||
              "Could not load the class directory. Please try again.",
          );
          console.error(requestError);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadClasses();
    return () => {
      active = false;
    };
  }, [isAdmin, retryKey]);

  const studentsByClass = useMemo(() => {
    const grouped = new Map();

    students.forEach((student) => {
      if (!student.class_name) return;
      const counts = grouped.get(student.class_name) || emptyCounts();
      counts.students += 1;
      const gender = String(student.gender || "").toLowerCase();
      if (gender === "male") counts.boys += 1;
      if (gender === "female") counts.girls += 1;
      grouped.set(student.class_name, counts);
    });

    return grouped;
  }, [students]);

  const teacherById = useMemo(
    () => new Map(teachers.map((teacher) => [String(teacher.id), teacher.name])),
    [teachers],
  );

  const classRows = useMemo(
    () =>
      classes
        .map((schoolClass) => ({
          ...schoolClass,
          teacherName:
            !hasClassTeacher(schoolClass)
              ? ""
              : teacherById.get(String(schoolClass.class_teacher)) ||
                "Teacher unavailable",
          counts: studentsByClass.get(schoolClass.name) || emptyCounts(),
        }))
        .sort(classOrder),
    [classes, studentsByClass, teacherById],
  );

  const grades = useMemo(
    () =>
      [...new Set(classRows.map((schoolClass) => gradeOf(schoolClass.name)))].sort(
        (left, right) =>
          left === "Other"
            ? 1
            : right === "Other"
              ? -1
              : left.localeCompare(right, undefined, { numeric: true }),
      ),
    [classRows],
  );

  const searchTerm = query.trim().toLocaleLowerCase();
  const visibleClasses = classRows.filter((schoolClass) => {
    const matchesSearch =
      !searchTerm ||
      [schoolClass.name, schoolClass.teacherName, schoolClass.room]
        .filter(Boolean)
        .some((value) =>
          String(value).toLocaleLowerCase().includes(searchTerm),
        );
    const matchesGrade =
      gradeFilter === "all" || gradeOf(schoolClass.name) === gradeFilter;
    const matchesTeacher =
      teacherFilter === "all" ||
      hasClassTeacher(schoolClass) === (teacherFilter === "assigned");

    return matchesSearch && matchesGrade && matchesTeacher;
  });

  const enrolledStudents = classRows.reduce(
    (total, schoolClass) => total + schoolClass.counts.students,
    0,
  );
  const unassignedClasses = classRows.filter(
    (schoolClass) => !hasClassTeacher(schoolClass),
  ).length;

  if (!isAdmin) return <Navigate to="/" replace />;

  return (
    <div className="classes-page">
      <Breadcrumbs items={[{ label: "Classes", current: true }]} />
      <header className="classes-heading">
        <h1>Classes</h1>
      </header>

      <section className="classes-summary" aria-label="Class summary">
        <SummaryCard
          image={classroomIcon}
          label="Classes"
          value={loading ? "—" : classRows.length}
        />
        <SummaryCard
          image={studentsIcon}
          label="Enrolled students"
          value={loading ? "—" : enrolledStudents}
        />
        <SummaryCard
          icon={CircleAlert}
          tone="amber"
          label="No class teacher"
          value={loading ? "—" : unassignedClasses}
        />
      </section>

      <section className="classes-filters" aria-label="Class filters">
        <label className="classes-search">
          <span>Search classes</span>
          <span className="classes-search-control">
            <Search size={18} strokeWidth={1.75} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by class, teacher, or room"
              aria-label="Search by class, teacher, or room"
            />
          </span>
        </label>

        <label className="classes-filter">
          <span>Grade</span>
          <span className="classes-select-control">
            <select
              value={gradeFilter}
              onChange={(event) => setGradeFilter(event.target.value)}
              aria-label="Filter by grade"
            >
              <option value="all">All grades</option>
              {grades.map((grade) => (
                <option key={grade} value={grade}>
                  {grade}
                </option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </span>
        </label>

        <label className="classes-filter">
          <span>Class teacher</span>
          <span className="classes-select-control">
            <select
              value={teacherFilter}
              onChange={(event) => setTeacherFilter(event.target.value)}
              aria-label="Filter by class teacher"
            >
              <option value="all">All assignments</option>
              <option value="assigned">Assigned</option>
              <option value="unassigned">Unassigned</option>
            </select>
            <ChevronDown size={16} aria-hidden="true" />
          </span>
        </label>
      </section>

      <section className="classes-results" aria-label="Class directory" aria-live="polite">
        <div className="classes-results-heading">
          <div>
            <h2>
              {query || gradeFilter !== "all" || teacherFilter !== "all"
                ? "Filtered classes"
                : "All classes"}
            </h2>
            <p>
              {loading
                ? "Loading classes..."
                : `${visibleClasses.length} ${
                    visibleClasses.length === 1 ? "class" : "classes"
                  } · sorted by grade and section`}
            </p>
          </div>
          <div
            className="classes-view-toggle"
            role="group"
            aria-label="Class directory view"
          >
            <button
              type="button"
              className={view === "list" ? "is-active" : ""}
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              <List size={17} aria-hidden="true" />
              List
            </button>
            <button
              type="button"
              className={view === "cards" ? "is-active" : ""}
              aria-pressed={view === "cards"}
              onClick={() => setView("cards")}
            >
              <Grid2X2 size={17} aria-hidden="true" />
              Cards
            </button>
          </div>
        </div>

        {loading ? (
          <div className="classes-loading" role="status">
            <span className="classes-spinner" aria-hidden="true" />
            Loading school classes...
          </div>
        ) : error ? (
          <div className="classes-empty" role="alert">
            <h3>Classes unavailable</h3>
            <p>{error}</p>
            <button
              type="button"
              className="classes-retry"
              onClick={() => setRetryKey((current) => current + 1)}
            >
              Try again
            </button>
          </div>
        ) : classRows.length === 0 ? (
          <div className="classes-empty">
            <img src={classroomIcon} alt="" aria-hidden="true" />
            <h3>No classes yet</h3>
            <p>Classes will appear here once they have been added to the school.</p>
          </div>
        ) : visibleClasses.length === 0 ? (
          <div className="classes-empty">
            <Search size={22} aria-hidden="true" />
            <h3>No classes match these filters</h3>
            <p>Try a different search or update the selected filters.</p>
            <button
              type="button"
              className="classes-retry"
              onClick={() => {
                setQuery("");
                setGradeFilter("all");
                setTeacherFilter("all");
              }}
            >
              Clear filters
            </button>
          </div>
        ) : view === "list" ? (
          <div className="classes-table-wrap">
            <table className="classes-table">
              <thead>
                <tr>
                  <th scope="col">Class</th>
                  <th scope="col">Class teacher</th>
                  <th scope="col">Students</th>
                  <th scope="col">Boys</th>
                  <th scope="col">Girls</th>
                  <th scope="col">
                    <span className="classes-sr-only">Open class</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleClasses.map((schoolClass) => (
                  <tr key={schoolClass.id}>
                    <td className="classes-table-name">
                      <span className="classes-class-icon">
                        <img src={classroomIcon} alt="" aria-hidden="true" />
                      </span>
                      {/* The link covers the whole row (see .classes-table-link::after) */}
                      <Link
                        className="classes-table-link"
                        to={classPath(schoolClass)}
                      >
                        <strong>{schoolClass.name}</strong>
                      </Link>
                    </td>
                    <td>
                      <TeacherAssignment teacherName={schoolClass.teacherName} />
                    </td>
                    <td>{schoolClass.counts.students}</td>
                    <td>{schoolClass.counts.boys}</td>
                    <td>{schoolClass.counts.girls}</td>
                    <td className="classes-table-open" aria-hidden="true">
                      <ChevronRight size={16} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="classes-card-grid">
            {visibleClasses.map((schoolClass) => (
              <ClassCard key={schoolClass.id} schoolClass={schoolClass} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default Classes;