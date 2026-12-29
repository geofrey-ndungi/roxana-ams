import { useEffect, useMemo, useState } from "react";
import { ChevronRight, LayoutGrid, List } from "lucide-react";
import { Link, Navigate, useOutletContext } from "react-router-dom";
import api from "../../api/axios";
import PageSkeleton from "../../components/PageSkeleton";
import SearchField from "../../components/SearchField";
import Segments from "../../components/Segments";
import { plural } from "../../utils/format";
import "./Classes.css";

const VIEWS = [
  { value: "list", label: "List view", Icon: List },
  { value: "cards", label: "Card view", Icon: LayoutGrid },
];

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

const classPath = (schoolClass) => `/classes/${schoolClass.id}`;

function TeacherName({ name }) {
  return name || <span className="ui-status is-orange">No class teacher</span>;
}

function ClassTable({ classes }) {
  return (
    <div className="ui-table-wrap">
      <table className="ui-table cl-table has-links">
        <thead>
          <tr>
            <th scope="col">Class</th>
            <th scope="col">Class teacher</th>
            <th scope="col" className="is-number">
              Students
            </th>
            <th scope="col" className="is-number">
              Boys
            </th>
            <th scope="col" className="is-number">
              Girls
            </th>
            <th scope="col">
              <span className="ui-hidden">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {classes.map((schoolClass) => (
            <tr key={schoolClass.id}>
              <th scope="row">
                <Link className="ui-open" to={classPath(schoolClass)}>
                  {schoolClass.name}
                </Link>
              </th>
              <td>
                <TeacherName name={schoolClass.teacherName} />
              </td>
              <td className="is-number">{schoolClass.counts.students}</td>
              <td className="is-number">{schoolClass.counts.boys}</td>
              <td className="is-number">{schoolClass.counts.girls}</td>
              <td className="is-arrow">
                <ChevronRight size={16} aria-hidden="true" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ClassCards({ classes }) {
  return (
    <div className="ui-tiles">
      {classes.map((schoolClass) => (
        <Link className="ui-card cl-card" key={schoolClass.id} to={classPath(schoolClass)}>
          <h2>{schoolClass.name}</h2>
          <p>
            <TeacherName name={schoolClass.teacherName} />
          </p>
          <p className="ui-soft">{plural(schoolClass.counts.students, "student")}</p>
        </Link>
      ))}
    </div>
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
              "Check your connection and try again.",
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

  if (!isAdmin) return <Navigate to="/" replace />;

  if (loading) {
    return (
      <div className="ui-page">
        <PageSkeleton label="Loading classes" cards={[420]} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="ui-page">
        <div className="ui-message" role="alert">
          <h2>Classes didn’t load</h2>
          <p>{error}</p>
          <button
            type="button"
            className="ui-button"
            onClick={() => setRetryKey((current) => current + 1)}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  const enrolledStudents = classRows.reduce(
    (total, schoolClass) => total + schoolClass.counts.students,
    0,
  );

  const clearFilters = () => {
    setQuery("");
    setGradeFilter("all");
    setTeacherFilter("all");
  };

  return (
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">Classes</h1>
          <p className="ui-sub">
            {plural(classRows.length, "class", "classes")},{" "}
            {plural(enrolledStudents, "student")}
          </p>
        </div>
      </header>

      {classRows.length === 0 ? (
        <div className="ui-message">
          <h2>No classes yet</h2>
        </div>
      ) : (
        <>
          <div className="ui-toolbar">
            <SearchField
              label="Search classes"
              placeholder="Class, teacher or room"
              value={query}
              onChange={setQuery}
            />
            <select
              className="ui-field"
              aria-label="Grade"
              value={gradeFilter}
              onChange={(event) => setGradeFilter(event.target.value)}
            >
              <option value="all">All grades</option>
              {grades.map((grade) => (
                <option key={grade} value={grade}>
                  {grade}
                </option>
              ))}
            </select>
            <select
              className="ui-field"
              aria-label="Class teacher"
              value={teacherFilter}
              onChange={(event) => setTeacherFilter(event.target.value)}
            >
              <option value="all">Any class teacher</option>
              <option value="assigned">Has a class teacher</option>
              <option value="unassigned">No class teacher</option>
            </select>
            <Segments label="View" options={VIEWS} value={view} onChange={setView} />
          </div>

          {visibleClasses.length === 0 ? (
            <div className="ui-message" role="status">
              <h2>No classes found</h2>
              <button type="button" className="ui-button" onClick={clearFilters}>
                Clear search
              </button>
            </div>
          ) : view === "list" ? (
            <section className="ui-card has-rows" aria-label="Classes">
              <ClassTable classes={visibleClasses} />
            </section>
          ) : (
            <ClassCards classes={visibleClasses} />
          )}
        </>
      )}
    </div>
  );
}

export default Classes;
