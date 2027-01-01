import { useEffect, useMemo, useState } from "react";
import { ChevronRight, LayoutGrid, List, Plus } from "lucide-react";
import { Link, useOutletContext } from "react-router-dom";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import CustomDropdown from "../../components/CustomDropdown";
import PageSkeleton from "../../components/PageSkeleton";
import Pager from "../../components/Pager";
import SearchField from "../../components/SearchField";
import Segments from "../../components/Segments";
import { plural } from "../../utils/format";
import "./Students.css";

const PAGE_SIZE = 12;

const VIEWS = [
  { value: "list", label: "List view", Icon: List },
  { value: "cards", label: "Card view", Icon: LayoutGrid },
];

const countGender = (students, gender) =>
  students.filter((student) => student.gender?.toLowerCase() === gender).length;

function StudentTable({ students, canOpen }) {
  return (
    <div className="ui-table-wrap">
      <table className={`ui-table st-table ${canOpen ? "has-links" : ""}`}>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Admission number</th>
            <th scope="col">Class</th>
            <th scope="col">Gender</th>
            <th scope="col">Phone</th>
            {canOpen && (
              <th scope="col">
                <span className="ui-hidden">Open</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {students.map((student) => (
            <tr key={student.id}>
              <th scope="row">
                <span className="ui-person">
                  <Avatar name={student.name} photo={student.photo} />
                  {canOpen ? (
                    <Link className="ui-open" to={`/students/${student.id}`}>
                      {student.name}
                    </Link>
                  ) : (
                    student.name
                  )}
                </span>
              </th>
              <td>{student.admission_number || "–"}</td>
              <td>{student.class_name || <span className="ui-soft">No class</span>}</td>
              <td>{student.gender || "–"}</td>
              <td>{student.phone_number || "–"}</td>
              {canOpen && (
                <td className="is-arrow">
                  <ChevronRight size={16} aria-hidden="true" />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StudentCards({ students, canOpen }) {
  return (
    <div className="ui-tiles">
      {students.map((student) => {
        const Card = canOpen ? Link : "div";
        return (
          <Card
            className="ui-card st-card"
            key={student.id}
            to={canOpen ? `/students/${student.id}` : undefined}
          >
            <Avatar name={student.name} photo={student.photo} size="large" />
            <h2>{student.name}</h2>
            <p>{student.class_name || "No class"}</p>
            <p>{student.admission_number}</p>
          </Card>
        );
      })}
    </div>
  );
}

function Students() {
  const { user } = useOutletContext();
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
            "Could not load the students. Please try again.",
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
      [...new Set(students.map((student) => student.class_name).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, undefined, { numeric: true }),
      ),
    [students],
  );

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

  if (loading) {
    return (
      <div className="ui-page">
        <PageSkeleton label="Loading students" cards={[720]} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="ui-page">
        <div className="ui-message" role="alert">
          <h2>Students didn’t load</h2>
          <p>{error}</p>
          <button type="button" className="ui-button" onClick={retryLoading}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  // Only an admin can open a student's profile.
  const canOpen = user?.role === "ADMIN";
  const visibleStudents = filteredStudents.slice(
    page * PAGE_SIZE,
    (page + 1) * PAGE_SIZE,
  );
  const pager = filteredStudents.length > PAGE_SIZE && (
    <Pager
      page={page}
      pageSize={PAGE_SIZE}
      total={filteredStudents.length}
      onChange={setPage}
    />
  );

  return (
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">Students</h1>
          <p className="ui-sub">
            {[
              plural(students.length, "student"),
              plural(countGender(students, "male"), "boy"),
              plural(countGender(students, "female"), "girl"),
            ].join(", ")}
          </p>
        </div>
        {canOpen && (
          <div className="ui-actions">
            <Link className="ui-button is-beside-new" to="/students/enroll">
              Enroll students
            </Link>
            <Link className="ui-button is-primary is-new" to="/new-student">
              <Plus size={17} strokeWidth={2} aria-hidden="true" />
              New student
            </Link>
          </div>
        )}
      </header>

      {students.length === 0 ? (
        <div className="ui-message">
          <h2>No students yet</h2>
        </div>
      ) : (
        <>
          <div className="ui-toolbar">
            <SearchField
              label="Search students"
              placeholder="Name, admission number or phone"
              value={query}
              onChange={updateQuery}
            />
            <CustomDropdown
              fits
              label="Class"
              value={classFilter}
              onChange={updateClassFilter}
              options={[
                { value: "all", label: "All classes" },
                ...classes.map((name) => ({ value: name, label: name })),
                { value: "unassigned", label: "No class" },
              ]}
            />
            <Segments label="View" options={VIEWS} value={view} onChange={setView} />
          </div>

          {filteredStudents.length === 0 ? (
            <div className="ui-message" role="status">
              <h2>No students found</h2>
              <button
                type="button"
                className="ui-button"
                onClick={() => {
                  updateQuery("");
                  updateClassFilter("all");
                }}
              >
                Clear search
              </button>
            </div>
          ) : view === "list" ? (
            <section className="ui-card has-rows" aria-label="Students">
              <StudentTable students={visibleStudents} canOpen={canOpen} />
              {pager}
            </section>
          ) : (
            <section aria-label="Students">
              <StudentCards students={visibleStudents} canOpen={canOpen} />
              {pager && <div className="st-pager">{pager}</div>}
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default Students;
