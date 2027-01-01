import { useEffect, useMemo, useState } from "react";
import { ChevronRight, LayoutGrid, List, Plus } from "lucide-react";
import { Link, Navigate, useOutletContext } from "react-router-dom";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import PageSkeleton from "../../components/PageSkeleton";
import SearchField from "../../components/SearchField";
import Segments from "../../components/Segments";
import { plural } from "../../utils/format";
import "./Teachers.css";

const VIEWS = [
  { value: "list", label: "List view", Icon: List },
  { value: "cards", label: "Card view", Icon: LayoutGrid },
];

// "grade 5" -> "Grade 5", so every class name looks the same.
const formatClass = (name) => name.charAt(0).toUpperCase() + name.slice(1);

const classesOf = (teacher) =>
  (teacher.class_teacher_classes || []).map(formatClass).join(", ");

function TeacherTable({ teachers }) {
  return (
    <div className="ui-table-wrap">
      <table className="ui-table tc-table has-links">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Class teacher of</th>
            <th scope="col">Email</th>
            <th scope="col">Phone</th>
            <th scope="col">
              <span className="ui-hidden">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {teachers.map((teacher) => (
            <tr key={teacher.id}>
              <th scope="row">
                <span className="ui-person">
                  <Avatar name={teacher.name} photo={teacher.photo} />
                  <Link className="ui-open" to={`/teachers/${teacher.id}`}>
                    {teacher.name}
                  </Link>
                </span>
              </th>
              <td>{classesOf(teacher) || "–"}</td>
              <td>{teacher.email || "–"}</td>
              <td>{teacher.phone_number || "–"}</td>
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

function TeacherCards({ teachers }) {
  return (
    <div className="ui-tiles">
      {teachers.map((teacher) => (
        <Link className="ui-card tc-card" key={teacher.id} to={`/teachers/${teacher.id}`}>
          <Avatar name={teacher.name} photo={teacher.photo} size="large" />
          <h2>{teacher.name}</h2>
          {classesOf(teacher) && <p>Class teacher, {classesOf(teacher)}</p>}
          <p>{teacher.phone_number || teacher.email}</p>
        </Link>
      ))}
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

  const retryLoading = () => {
    setError("");
    setLoading(true);
    setRetryKey((current) => current + 1);
  };

  if (!isAdmin) return <Navigate to="/" replace />;

  if (loading) {
    return (
      <div className="ui-page">
        <PageSkeleton label="Loading teachers" cards={[420]} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="ui-page">
        <div className="ui-message" role="alert">
          <h2>Teachers didn’t load</h2>
          <p>{error}</p>
          <button type="button" className="ui-button" onClick={retryLoading}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  const classTeacherCount = teachers.filter(
    (teacher) => teacher.is_class_teacher,
  ).length;

  return (
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">Teachers</h1>
          <p className="ui-sub">
            {plural(teachers.length, "teacher")},{" "}
            {plural(classTeacherCount, "class teacher")}
          </p>
        </div>
        <Link className="ui-button is-primary is-new" to="/teachers/new">
          <Plus size={17} strokeWidth={2} aria-hidden="true" />
          New teacher
        </Link>
      </header>

      {teachers.length === 0 ? (
        <div className="ui-message">
          <h2>No teachers yet</h2>
        </div>
      ) : (
        <>
          <div className="ui-toolbar">
            <SearchField
              label="Search teachers"
              placeholder="Name, email, phone or class"
              value={query}
              onChange={setQuery}
            />
            <Segments label="View" options={VIEWS} value={view} onChange={setView} />
          </div>

          {visibleTeachers.length === 0 ? (
            <div className="ui-message" role="status">
              <h2>No teachers found</h2>
              <button type="button" className="ui-button" onClick={() => setQuery("")}>
                Clear search
              </button>
            </div>
          ) : view === "list" ? (
            <section className="ui-card has-rows" aria-label="Teachers">
              <TeacherTable teachers={visibleTeachers} />
            </section>
          ) : (
            <TeacherCards teachers={visibleTeachers} />
          )}
        </>
      )}
    </div>
  );
}

export default Teachers;
