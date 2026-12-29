import { useEffect, useMemo, useState } from "react";
import {
  Grid2X2,
  List,
  Mars,
  Search,
  UserCheck,
  Users,
  Venus,
  X,
} from "lucide-react";
import { Link, Navigate, useOutletContext } from "react-router-dom";
import api from "../../api/axios";
import Breadcrumbs from "../../components/Breadcrumbs";
import peopleIcon from "../../assets/teachers/people.svg";
import searchIcon from "../../assets/teachers/search.svg";
import chevronIcon from "../../assets/teachers/chevron-right.svg";
import warningIcon from "../../assets/teachers/warning.svg";
import refreshIcon from "../../assets/teachers/refresh.svg";
import loadingRefreshIcon from "../../assets/teachers/refresh-loading.svg";
import "./Teachers.css";
import "./TeachersDirectory.css";

// "grade 5" -> "Grade 5", so every class tag looks the same.
const formatClass = (name) => name.charAt(0).toUpperCase() + name.slice(1);

const initialsOf = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

// The same name always gets the same colour.
const toneOf = (name) =>
  [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 4;

// Reads teacher.gender ("MALE", "male", "M", "FEMALE", "F"...). If your API
// uses another field or other values, change only this function.
const genderOf = (teacher) => {
  const value = String(teacher.gender || "").trim().toLowerCase();
  if (value === "male" || value === "m") return "male";
  if (value === "female" || value === "f") return "female";
  return null;
};

function Avatar({ name, large = false }) {
  return (
    <span
      className={`teachers-avatar teachers-tone-${toneOf(name)} ${large ? "is-large" : ""}`}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  );
}

function StatCard({ icon: Icon, tone, label, value }) {
  return (
    <div className="teachers-stat">
      <span className={`teachers-stat-icon teachers-tone-${tone}`}>
        <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="teachers-stat-copy">
        <strong>{value}</strong>
        <span>{label}</span>
      </span>
    </div>
  );
}

function TeacherClassNames({ teacher }) {
  const classes = teacher.class_teacher_classes || [];
  if (!classes.length) {
    return <span className="teacher-unassigned">Not assigned</span>;
  }

  return (
    <span className="teacher-class-tags">
      {classes.map((className) => (
        <span className="teacher-class-tag" key={className}>
          {formatClass(className)}
        </span>
      ))}
    </span>
  );
}

function TeacherContact({ teacher }) {
  if (!teacher.email && !teacher.phone_number) {
    return <span className="teachers-faint">No contact added</span>;
  }
  return (
    <>
      {teacher.email && <span>{teacher.email}</span>}
      {teacher.phone_number && <span>{teacher.phone_number}</span>}
    </>
  );
}

function TeacherCard({ teacher }) {
  return (
    <Link className="teacher-card" to={`/teachers/${teacher.id}`}>
      <span className="teacher-card-top">
        <span className="teacher-card-who">
          <Avatar name={teacher.name} large />
          <span className="teacher-card-name">{teacher.name}</span>
        </span>
        <span className="teacher-card-open" aria-hidden="true">
          <img src={chevronIcon} alt="" />
        </span>
      </span>
      <span className="teacher-card-contact">
        <TeacherContact teacher={teacher} />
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
  const maleCount = teachers.filter((t) => genderOf(t) === "male").length;
  const femaleCount = teachers.filter((t) => genderOf(t) === "female").length;
  // Only show the gender cards when the API really sends a gender.
  const hasGender = teachers.some((t) => genderOf(t));

  const retryLoading = () => {
    setError("");
    setLoading(true);
    setRetryKey((current) => current + 1);
  };

  if (!isAdmin) return <Navigate to="/" replace />;

  const showTools = !error && teachers.length > 0;
  const showStatus = error || !teachers.length || !visibleTeachers.length;
  const stat = (value) => (loading ? "—" : value);

  return (
    <main className="teachers-page teachers-list-page">
      <Breadcrumbs items={[{ label: "Teachers", current: true }]} />

      <header className="teachers-heading">
        <div className="teachers-heading-copy">
          <h1>Teachers</h1>
        </div>
      </header>

      <div className="teachers-summary" aria-label="Teacher counts">
        <StatCard icon={Users} tone="0" label="Teachers" value={stat(teachers.length)} />
        <StatCard icon={UserCheck} tone="1" label="Class teachers" value={stat(classTeacherCount)} />
        {(loading || hasGender) && (
          <>
            <StatCard icon={Mars} tone="3" label="Male teachers" value={stat(maleCount)} />
            <StatCard icon={Venus} tone="2" label="Female teachers" value={stat(femaleCount)} />
          </>
        )}
      </div>

      {loading ? (
        <TeacherSkeleton />
      ) : (
        <section
          className="teachers-directory"
          aria-label="Teacher directory"
          aria-live="polite"
        >
          <div className="teachers-directory-heading">
            <h2>Teacher directory</h2>
            {!error && (
              <span>
                {visibleTeachers.length}{" "}
                {visibleTeachers.length === 1 ? "teacher" : "teachers"}
              </span>
            )}

            {showTools && (
              <>
                <label className="teachers-find">
                  <Search size={16} aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search name, email, phone or class"
                    aria-label="Search by name, email, phone, or class"
                  />
                  {query && (
                    <button
                      type="button"
                      className="teachers-find-clear"
                      aria-label="Clear search"
                      onClick={() => setQuery("")}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  )}
                </label>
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
              </>
            )}
          </div>

          {showStatus ? (
            <TeacherStatus
              error={error}
              query={teachers.length ? query.trim() : ""}
              onRetry={retryLoading}
              onClearSearch={() => setQuery("")}
            />
          ) : (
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
                    <span className="teachers-table-name">
                      <Avatar name={teacher.name} />
                      <span>{teacher.name}</span>
                    </span>
                    <span className="teachers-table-contact">
                      <TeacherContact teacher={teacher} />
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
          )}
        </section>
      )}
    </main>
  );
}

export default Teachers;