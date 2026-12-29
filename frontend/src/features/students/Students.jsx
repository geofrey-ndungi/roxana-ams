import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Grid2X2,
  List,
  Mars,
  Search,
  SlidersHorizontal,
  Users,
  Venus,
} from "lucide-react";
import api from "../../api/axios";
import Breadcrumbs from "../../components/Breadcrumbs";
import StudentCard, { StudentAvatar } from "../../components/StudentCard";
import "./Students.css";

const pageSize = 12;

function Students() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [view, setView] = useState("list");
  const [page, setPage] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .get("/students/")
      .then(({ data }) => {
        if (!active) return;
        if (!Array.isArray(data.students)) {
          setError("The student directory returned an unexpected response.");
          return;
        }
        setStudents(data.students);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(
          requestError.response?.data?.detail ||
            "Could not load the student directory. Please try again.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [retryKey]);

  const classes = useMemo(
    () =>
      [...new Set(students.map((student) => student.class_name).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b)),
    [students],
  );
  const boysCount = students.filter(
    (student) => student.gender?.toLocaleLowerCase() === "male",
  ).length;
  const girlsCount = students.filter(
    (student) => student.gender?.toLocaleLowerCase() === "female",
  ).length;

  const filteredStudents = useMemo(() => {
    const searchTerm = query.trim().toLocaleLowerCase();
    return students.filter((student) => {
      const matchesSearch =
        !searchTerm ||
        [
          student.name,
          student.admission_number,
          student.class_name,
          student.phone_number,
        ]
          .filter(Boolean)
          .some((value) => value.toLocaleLowerCase().includes(searchTerm));
      const matchesClass =
        classFilter === "all" ||
        (classFilter === "unassigned"
          ? !student.class_name
          : student.class_name === classFilter);
      return matchesSearch && matchesClass;
    });
  }, [students, query, classFilter]);

  const pageCount = Math.ceil(filteredStudents.length / pageSize);
  const visibleStudents = filteredStudents.slice(
    page * pageSize,
    (page + 1) * pageSize,
  );
  const shownFrom = filteredStudents.length ? page * pageSize + 1 : 0;
  const shownTo = Math.min((page + 1) * pageSize, filteredStudents.length);

  const updateQuery = (value) => {
    setQuery(value);
    setPage(0);
  };

  const updateClassFilter = (value) => {
    setClassFilter(value);
    setPage(0);
  };

  const retryLoading = () => {
    setLoading(true);
    setError("");
    setRetryKey((current) => current + 1);
  };

  return (
    <main className="students-page">
      <header className="students-heading">
        <div className="students-heading-copy">
          <Breadcrumbs items={[{ label: "Students", current: true }]} />
          <h1>Students</h1>
        </div>
        <div className="students-summary" aria-label="Student counts">
          <div className="students-stat">
            <Users size={18} aria-hidden="true" />
            <strong>{loading ? "—" : students.length}</strong>
            <span>Total students</span>
          </div>
          <div className="students-stat students-stat-boys">
            <Mars size={18} aria-hidden="true" />
            <strong>{loading ? "—" : boysCount}</strong>
            <span>Boys</span>
          </div>
          <div className="students-stat students-stat-girls">
            <Venus size={18} aria-hidden="true" />
            <strong>{loading ? "—" : girlsCount}</strong>
            <span>Girls</span>
          </div>
        </div>
      </header>

      <section className="students-toolbar" aria-label="Student directory controls">
        <label className="students-search">
          <Search size={17} aria-hidden="true" />
          <span className="students-sr-only">Search students</span>
          <input
            type="search"
            value={query}
            placeholder="Search by name, admission number, or phone"
            onChange={(event) => updateQuery(event.target.value)}
          />
        </label>

        <label className="students-class-filter">
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span className="students-sr-only">Filter by class</span>
          <select
            value={classFilter}
            onChange={(event) => updateClassFilter(event.target.value)}
          >
            <option value="all">All classes</option>
            <option value="unassigned">Unassigned</option>
            {classes.map((schoolClass) => (
              <option key={schoolClass} value={schoolClass}>
                {schoolClass}
              </option>
            ))}
          </select>
        </label>

        <div className="students-view-toggle" role="group" aria-label="View mode">
          <button
            type="button"
            className={view === "list" ? "is-active" : ""}
            aria-label="List view"
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
          >
            <List size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={view === "cards" ? "is-active" : ""}
            aria-label="Card view"
            aria-pressed={view === "cards"}
            onClick={() => setView("cards")}
          >
            <Grid2X2 size={17} aria-hidden="true" />
          </button>
        </div>
      </section>

      <section
        className={`students-results students-results-${view}`}
        aria-label="Student records"
        aria-live="polite"
      >
        {loading ? (
          <div className="students-loading" role="status">
            <span className="students-loading-spinner" aria-hidden="true" />
            Loading student records…
          </div>
        ) : error ? (
          <div className="students-empty">
            <h2>Student records unavailable</h2>
            <p>{error}</p>
            <button
              type="button"
              className="students-retry"
              onClick={retryLoading}
            >
              Try again
            </button>
          </div>
        ) : students.length === 0 ? (
          <div className="students-empty">
            <span className="students-empty-icon">
              <Users size={24} aria-hidden="true" />
            </span>
            <h2>No students yet</h2>
            <p>Student accounts will appear here once they have been added.</p>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="students-empty">
            <span className="students-empty-icon">
              <Search size={22} aria-hidden="true" />
            </span>
            <h2>No students match these filters</h2>
            <p>Try a different search or select another class.</p>
            <button
              type="button"
              className="students-retry"
              onClick={() => {
                updateQuery("");
                updateClassFilter("all");
              }}
            >
              Clear filters
            </button>
          </div>
        ) : view === "list" ? (
          <div className="students-table-wrap">
            <table className="students-table">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Admission number</th>
                  <th scope="col">Class</th>
                  <th scope="col">Gender</th>
                  <th scope="col">Contact</th>
                </tr>
              </thead>
              <tbody>
                {visibleStudents.map((student) => (
                  <tr key={student.id}>
                    <td>
                      <div className="students-person">
                        <StudentAvatar
                          name={student.name}
                          photo={student.photo}
                        />
                        <span>{student.name}</span>
                      </div>
                    </td>
                    <td>{student.admission_number || "—"}</td>
                    <td>
                      <span
                        className={`students-class-tag ${
                          student.class_name ? "" : "is-unassigned"
                        }`}
                      >
                        {student.class_name || "Unassigned"}
                      </span>
                    </td>
                    <td>{student.gender || "—"}</td>
                    <td>{student.phone_number || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="students-card-grid">
            {visibleStudents.map((student) => (
              <StudentCard key={student.id} student={student} />
            ))}
          </div>
        )}
      </section>

      {!loading && !error && filteredStudents.length > 0 && (
        <footer className="students-pagination">
          <span>
             {shownFrom}–{shownTo} of {filteredStudents.length} students
          </span>
          <div>
            <button
              type="button"
              aria-label="Previous page"
              disabled={page === 0}
              onClick={() => setPage((current) => Math.max(0, current - 1))}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <span>
              Page {page + 1} of {pageCount}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={page >= pageCount - 1}
              onClick={() =>
                setPage((current) => Math.min(pageCount - 1, current + 1))
              }
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        </footer>
      )}
    </main>
  );
}

export default Students;
