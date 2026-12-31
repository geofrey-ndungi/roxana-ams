import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useOutletContext } from "react-router-dom";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import Breadcrumbs from "../../components/Breadcrumbs";
import CustomDropdown from "../../components/CustomDropdown";
import Dialog from "../../components/Dialog";
import PageSkeleton from "../../components/PageSkeleton";
import Pager from "../../components/Pager";
import SearchField from "../../components/SearchField";
import { listNames, plural } from "../../utils/format";
import { enrollmentYear, yearOptions } from "../../utils/years";
import "./EnrollStudents.css";

const PAGE_SIZE = 25;

// Splits the students for one year: who has a class already, and who doesn't,
// with the class they were last in before that year.
const sortStudents = ({ students, enrollments, classes, years }, yearId) => {
  const classNames = new Map(classes.map(({ id, name }) => [id, name]));
  const yearNumbers = new Map(years.map(({ id, year }) => [id, year]));
  const chosen = yearNumbers.get(Number(yearId));
  const placed = new Map();
  const last = new Map();

  enrollments.forEach((enrollment) => {
    const year = yearNumbers.get(enrollment.academic_year);
    const name = classNames.get(enrollment.school_class);
    if (year === chosen) placed.set(enrollment.student, name);
    else if (year < chosen && !(last.get(enrollment.student)?.year > year)) {
      last.set(enrollment.student, { year, name });
    }
  });

  return {
    waiting: students
      .filter((student) => !placed.has(student.id))
      .map((student) => ({ ...student, lastClass: last.get(student.id)?.name || "" })),
    placed: students
      .filter((student) => placed.has(student.id))
      .map((student) => ({ ...student, className: placed.get(student.id) })),
  };
};

const matches = (student, text) =>
  [student.name, student.admission_number].some((value) =>
    value?.toLocaleLowerCase().includes(text),
  );

// choice: "all", "none" for new students, or the name of a class
const wasIn = (student, choice) =>
  choice === "all" || student.lastClass === (choice === "none" ? "" : choice);

function StudentTable({ students, selected, allSelected, someSelected, onToggle, onToggleAll }) {
  return (
    <div className="ui-table-wrap">
      <table className="ui-table en-table">
        <thead>
          <tr>
            <th scope="col">
              <label className="ui-check">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(box) => {
                    if (box) box.indeterminate = someSelected && !allSelected;
                  }}
                  onChange={(event) => onToggleAll(event.target.checked)}
                />
                Select all
              </label>
            </th>
            <th scope="col">Admission number</th>
            <th scope="col">Last class</th>
          </tr>
        </thead>
        <tbody>
          {students.map((student) => (
            <tr key={student.id}>
              <th scope="row">
                <label className="ui-check">
                  <input
                    type="checkbox"
                    checked={selected.has(student.id)}
                    onChange={(event) => onToggle(student.id, event.target.checked)}
                  />
                  <Avatar name={student.name} photo={student.photo} />
                  {student.name}
                </label>
              </th>
              <td>{student.admission_number || "–"}</td>
              <td>{student.lastClass || "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const loadLists = async () => {
  const [students, enrollments, classes, years] = await Promise.all([
    api.get("/students/"),
    api.get("/enrollments/"),
    api.get("/school-classes/"),
    api.get("/academic-years/"),
  ]);
  return {
    students: students.data.students,
    enrollments: enrollments.data,
    classes: classes.data,
    years: years.data,
  };
};

function EnrollStudents() {
  const { user } = useOutletContext();
  const isAdmin = user?.role === "ADMIN";

  const [lists, setLists] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const [yearId, setYearId] = useState("");
  const [classId, setClassId] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [query, setQuery] = useState("");
  const [lastClass, setLastClass] = useState("all");
  const [page, setPage] = useState(0);

  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    loadLists()
      .then((loaded) => {
        if (!active) return;
        setLists(loaded);
        setYearId(String(enrollmentYear(loaded.years)?.id ?? ""));
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, retryKey]);

  const { waiting, placed } = useMemo(
    () => (lists ? sortStudents(lists, yearId) : { waiting: [], placed: [] }),
    [lists, yearId],
  );

  if (!isAdmin) return <Navigate to="/" replace />;

  const breadcrumbs = (
    <Breadcrumbs
      items={[
        { label: "Students", to: "/students" },
        { label: "Enroll students", current: true },
      ]}
    />
  );

  if (!lists) {
    return (
      <div className="ui-page">
        {breadcrumbs}
        {failed ? (
          <div className="ui-message" role="alert">
            <h2>Students didn’t load</h2>
            <button
              type="button"
              className="ui-button"
              onClick={() => {
                setFailed(false);
                setRetryKey((current) => current + 1);
              }}
            >
              Try again
            </button>
          </div>
        ) : (
          <PageSkeleton label="Loading students" cards={[110, 560]} />
        )}
      </div>
    );
  }

  const year = lists.years.find(({ id }) => String(id) === yearId);
  const schoolClass = lists.classes.find(({ id }) => String(id) === classId);
  const text = query.trim().toLocaleLowerCase();

  const found = waiting.filter(
    (student) => matches(student, text) && wasIn(student, lastClass),
  );
  const chosen = waiting.filter((student) => selected.has(student.id));
  // Someone you search for may be missing because they have a class already
  const alreadyPlaced = text ? placed.filter((student) => matches(student, text)) : [];
  const lastClasses = [
    ...new Set(waiting.map((student) => student.lastClass).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const toggle = (ids, isOn) => {
    setNotice("");
    setSelected((current) => {
      const next = new Set(current);
      ids.forEach((id) => (isOn ? next.add(id) : next.delete(id)));
      return next;
    });
  };

  const showAllStudents = () => {
    setQuery("");
    setLastClass("all");
    setPage(0);
  };

  // Unticks everyone the new choice hides, so that they aren't enrolled unseen
  const changeLastClass = (value) => {
    setLastClass(value);
    setPage(0);
    setSelected(
      new Set(chosen.filter((student) => wasIn(student, value)).map(({ id }) => id)),
    );
  };

  const changeYear = (value) => {
    setYearId(value);
    setSelected(new Set());
    setNotice("");
    setError("");
    showAllStudents();
  };

  const enroll = async () => {
    setBusy(true);
    setNotice("");
    setError("");
    let saved = false;
    try {
      const { data } = await api.post("/enrollments/bulk/", {
        students: chosen.map((student) => student.id),
        school_class: schoolClass.id,
        academic_year: year.id,
      });
      saved = true;
      setSelected(new Set());
      showAllStudents();
      setNotice(
        `${plural(data.enrolled, "student")} enrolled in ${schoolClass.name} for ${year.year}.`,
      );
    } catch (requestError) {
      const detail = requestError.response?.data?.detail;
      setError(
        typeof detail === "string"
          ? detail
          : "Couldn’t confirm the enrollment. Check the list before you try again.",
      );
    }

    // Fresh lists either way: after an error, someone else may have changed them
    try {
      setLists(await loadLists());
    } catch {
      // Without a new list, the old one would still offer the students just enrolled
      if (saved) setLists(null);
      if (saved) setFailed(true);
    }
    setBusy(false);
    setConfirming(false);
  };

  return (
    <div className="ui-page ui-enter">
      {breadcrumbs}
      <header className="ui-header en-header">
        <div>
          <h1 className="ui-title">Enroll students</h1>
          {year && (
            <p className="ui-sub">
              {waiting.length === 1
                ? `1 student has no class for ${year.year}`
                : `${waiting.length} students have no class for ${year.year}`}
            </p>
          )}
        </div>
      </header>

      {notice && (
        <p className="ui-notice" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="ui-notice is-error" role="alert">
          {error}
        </p>
      )}

      {!year || lists.classes.length === 0 ? (
        <div className="ui-message">
          <h2>{year ? "No classes yet" : "No academic year yet"}</h2>
        </div>
      ) : (
        <div className="ui-stack">
          <section className="ui-card en-place" aria-label="Where to enroll">
            <div className="ui-label">
              <span aria-hidden="true">Year</span>
              <CustomDropdown
                label="Year"
                options={yearOptions(lists.years)}
                value={yearId}
                onChange={changeYear}
              />
            </div>
            <div className="ui-label">
              <span aria-hidden="true">Class</span>
              <CustomDropdown
                label="Class"
                placeholder="Choose a class"
                options={lists.classes.map(({ id, name }) => ({ value: id, label: name }))}
                value={classId}
                onChange={setClassId}
              />
            </div>
            <button
              type="button"
              className="ui-button is-primary"
              disabled={!schoolClass || chosen.length === 0}
              onClick={() => setConfirming(true)}
            >
              {chosen.length ? `Enroll ${plural(chosen.length, "student")}` : "Enroll"}
            </button>
          </section>

          {waiting.length === 0 ? (
            <div className="ui-message">
              <h2>Every student has a class for {year.year}</h2>
              <Link className="ui-button" to="/students">
                All students
              </Link>
            </div>
          ) : (
            <section className="ui-card has-rows" aria-label="Students without a class">
              <div className="ui-toolbar en-toolbar">
                <SearchField
                  label="Search students"
                  placeholder="Name or admission number"
                  value={query}
                  onChange={(value) => {
                    setQuery(value);
                    setPage(0);
                  }}
                />
                <CustomDropdown
                  fits
                  label="Last class"
                  value={lastClass}
                  onChange={changeLastClass}
                  options={[
                    { value: "all", label: "Any last class" },
                    ...lastClasses.map((name) => ({ value: name, label: name })),
                    { value: "none", label: "New students" },
                  ]}
                />
                {chosen.length > 0 && (
                  <span className="en-count">
                    {chosen.length} selected
                    <button
                      type="button"
                      className="ui-link"
                      onClick={() => setSelected(new Set())}
                    >
                      Clear
                    </button>
                  </span>
                )}
              </div>

              {found.length === 0 ? (
                <p className="ui-empty" role="status">
                  {alreadyPlaced.length
                    ? `${alreadyPlaced[0].name} is already in ${alreadyPlaced[0].className} for ${year.year}.`
                    : "No students found."}
                </p>
              ) : (
                <>
                  <StudentTable
                    students={found.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)}
                    selected={selected}
                    allSelected={found.every((student) => selected.has(student.id))}
                    someSelected={found.some((student) => selected.has(student.id))}
                    onToggle={(id, isOn) => toggle([id], isOn)}
                    onToggleAll={(isOn) =>
                      toggle(
                        found.map((student) => student.id),
                        isOn,
                      )
                    }
                  />
                  {found.length > PAGE_SIZE && (
                    <Pager
                      page={page}
                      pageSize={PAGE_SIZE}
                      total={found.length}
                      onChange={setPage}
                    />
                  )}
                </>
              )}
            </section>
          )}
        </div>
      )}

      {confirming && (
        <Dialog
          title={`Enroll ${plural(chosen.length, "student")}?`}
          subtitle={`${schoolClass.name}, ${year.year}`}
          canClose={!busy}
          onClose={() => setConfirming(false)}
          footer={
            <>
              <button
                type="button"
                className="ui-button"
                disabled={busy}
                onClick={() => setConfirming(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ui-button is-primary"
                disabled={busy}
                aria-busy={busy}
                onClick={enroll}
              >
                {busy ? "Enrolling…" : "Enroll"}
              </button>
            </>
          }
        >
          <p>{listNames(chosen.map((student) => student.name))}</p>
        </Dialog>
      )}
    </div>
  );
}

export default EnrollStudents;
