import { useEffect, useMemo, useState } from "react";
import {
  Grid2X2,
  List,
  X,
} from "lucide-react";
import { Link, Navigate, useOutletContext } from "react-router-dom";
import api from "../api/axios";
import Breadcrumbs from "../components/Breadcrumbs";
import peopleIcon from "../assets/teachers/people.svg";
import classesIcon from "../assets/teachers/classes.svg";
import searchIcon from "../assets/teachers/search.svg";
import chevronIcon from "../assets/teachers/chevron-right.svg";
import warningIcon from "../assets/teachers/warning.svg";
import refreshIcon from "../assets/teachers/refresh.svg";
import loadingRefreshIcon from "../assets/teachers/refresh-loading.svg";
import "./Teachers.css";

function TeacherClassNames({ teacher }) {
  const classes = teacher.class_teacher_classes || [];
  if (!classes.length) {
    return <span className="teacher-unassigned">Not assigned</span>;
  }

  return (
    <span className="teacher-class-tags">
      {classes.map((className) => (
        <span className="teacher-class-tag" key={className}>
          {className}
        </span>
      ))}
    </span>
  );
}

function TeacherCard({ teacher }) {
  return (
    <Link
      className="teacher-card"
      to={`/teachers/${teacher.id}`}
    >
      <span className="teacher-card-top">
        <span className="teacher-card-name">{teacher.name}</span>
        <span className="teacher-card-open" aria-hidden="true">
          <img src={chevronIcon} alt="" />
        </span>
      </span>
      <span className="teacher-card-contact">
        {teacher.email && <span>{teacher.email}</span>}
        {teacher.phone_number && <span>{teacher.phone_number}</span>}
        {!teacher.email && !teacher.phone_number && (
          <span>Contact details not added</span>
        )}
      </span>
      <span className="teacher-card-assignment">
        <span className="teacher-card-assignment-label">
          Class-teacher assignment
        </span>
        <TeacherClassNames teacher={teacher} />
      </span>
    </Link>
  );
}

function TeacherSkeleton() {
  return (
    <section
      className="teachers-directory teachers-directory-loading"
      aria-label="Teacher directory"
      role="status"
      aria-live="polite"
    >
      <div className="teachers-loading-intro">
        <img src={loadingRefreshIcon} alt="" />
        <strong>Loading teachers</strong>
        <span>Fetching the latest directory records.</span>
      </div>
      <div className="teachers-skeleton-list" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="teachers-skeleton-row" key={index}>
            <span />
            <span />
            <span />
          </div>
        ))}
      </div>
    </section>
  );
}

function TeacherStatus({ error, query, onRetry, onClearSearch }) {
  if (error) {
    return (
      <div className="teachers-status" role="alert">
        <span className="teachers-status-icon is-error">
          <img src={warningIcon} alt="" />
        </span>
        <h2>Couldn’t load teachers</h2>
        <p>{error}</p>
        <button className="teachers-primary-button" type="button" onClick={onRetry}>
          <img src={refreshIcon} alt="" />
          Try again
        </button>
      </div>
    );
  }

  if (!query) {
    return (
      <div className="teachers-status">
        <span className="teachers-status-icon">
          <img src={peopleIcon} alt="" />
        </span>
        <h2>No teachers yet</h2>
        <p>Teacher records will appear here once they’re added to Roxana AMS.</p>
      </div>
    );
  }

  return (
    <div className="teachers-status">
      <span className="teachers-status-icon">
        <img src={searchIcon} alt="" />
      </span>
      <h2>No teachers match “{query}”</h2>
      <p>Try a different name, email, phone number, or class.</p>
      <button
        className="teachers-primary-button"
        type="button"
        onClick={onClearSearch}
      >
        Clear search
      </button>
    </div>
  );
}

function Teachers() {
  const { user } = useOutletContext();
  const isAdmin = user?.role === "ADMIN";
  const [teachers, setTeachers] = useState([]);
  const [query, setQuery] = useState("");
  const [view, setView] = useState("list");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;

    api
      .get("/teachers/")
      .then(({ data }) => {
        if (!active) return;
        if (!Array.isArray(data)) {
          setError("The teacher directory returned an unexpected response.");
          return;
        }
        setTeachers(data);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(
          requestError.response?.data?.detail ||
            "Check your connection and try again.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAdmin, retryKey]);

  const visibleTeachers = useMemo(() => {
    const searchTerm = query.trim().toLocaleLowerCase();
    if (!searchTerm) return teachers;
    return teachers.filter((teacher) =>
      [
        teacher.name,
        teacher.email,
        teacher.phone_number,
        ...(teacher.class_teacher_classes || []),
      ]
        .filter(Boolean)
        .some((value) => value.toLocaleLowerCase().includes(searchTerm)),
    );
  }, [query, teachers]);

  const classTeacherCount = teachers.filter(
    (teacher) => teacher.is_class_teacher,
  ).length;

  const retryLoading = () => {
    setError("");
    setLoading(true);
    setRetryKey((current) => current + 1);
  };

  if (!isAdmin) return <Navigate to="/" replace />;

  return (
    <main className="teachers-page">
      <Breadcrumbs items={[{ label: "Teachers", current: true }]} />

      <header className="teachers-heading">
        <div className="teachers-heading-copy">
          <h1>Teachers</h1>
        </div>
      </header>

      <div className="teachers-summary" aria-label="Teacher counts">
        <div className="teachers-stat">
          <span className="teachers-stat-icon">
            <img src={peopleIcon} alt="" />
          </span>
          <span className="teachers-stat-copy">
            <strong>{loading ? "—" : teachers.length}</strong>
            <span>Teachers</span>
          </span>
        </div>
        <div className="teachers-stat">
          <span className="teachers-stat-icon">
            <img src={classesIcon} alt="" />
          </span>
          <span className="teachers-stat-copy">
            <strong>{loading ? "—" : classTeacherCount}</strong>
            <span>Class teachers</span>
          </span>
        </div>
      </div>

      <section className="teachers-search-area" aria-label="Search teachers">
        <label className="teachers-search">
          <span className="teachers-search-label">Search teachers</span>
          <span className="teachers-search-control">
            <img src={searchIcon} alt="" />
            <span className="teachers-sr-only">Search by name, email, phone, or class</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by name, email, phone, or class"
            />
            {query && (
              <button
                type="button"
                className="teachers-clear-search"
                aria-label="Clear search"
                onClick={() => setQuery("")}
              >
                <X size={18} aria-hidden="true" />
              </button>
            )}
          </span>
        </label>
      </section>

      {loading ? (
        <TeacherSkeleton />
      ) : (
        <section
          className="teachers-directory"
          aria-label="Teacher directory"
          aria-live="polite"
        >
          {error || !teachers.length || !visibleTeachers.length ? (
            <TeacherStatus
              error={error}
              query={teachers.length ? query.trim() : ""}
              onRetry={retryLoading}
              onClearSearch={() => setQuery("")}
            />
          ) : (
            <>
              <div className="teachers-directory-heading">
                <h2>Teacher directory</h2>
                <span>
                  {visibleTeachers.length}{" "}
                  {visibleTeachers.length === 1 ? "teacher" : "teachers"}
                </span>
                <div
                  className="teachers-view-toggle"
                  role="group"
                  aria-label="Directory view"
                >
                  <button
                    type="button"
                    className={view === "list" ? "is-active" : ""}
                    aria-label="List view"
                    aria-pressed={view === "list"}
                    onClick={() => setView("list")}
                  >
                    <List size={17} aria-hidden="true" />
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
              </div>
              <div className={`teachers-results teachers-results-${view}`}>
                <div className="teachers-card-grid">
                  {visibleTeachers.map((teacher) => (
                    <TeacherCard key={teacher.id} teacher={teacher} />
                  ))}
                </div>
                <div className="teachers-table">
                  <div className="teachers-table-header">
                    <span>Teacher</span>
                    <span>Contact</span>
                    <span>Class-teacher assignment</span>
                    <span className="teachers-table-open" aria-hidden="true" />
                  </div>
                  {visibleTeachers.map((teacher) => (
                    <Link
                      className="teachers-table-row"
                      key={teacher.id}
                      to={`/teachers/${teacher.id}`}
                    >
                      <span className="teachers-table-name">{teacher.name}</span>
                      <span className="teachers-table-contact">
                        <span>{teacher.email || "—"}</span>
                        <span>{teacher.phone_number || "—"}</span>
                      </span>
                      <span className="teachers-table-classes">
                        <TeacherClassNames teacher={teacher} />
                      </span>
                      <span className="teachers-table-open" aria-hidden="true">
                        <img src={chevronIcon} alt="" />
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>
      )}
    </main>
  );
}

export default Teachers;
