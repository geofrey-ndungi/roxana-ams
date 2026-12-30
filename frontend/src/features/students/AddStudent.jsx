import { useEffect, useState } from "react";
import { Link, Navigate, useOutletContext } from "react-router-dom";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import PageSkeleton from "../../components/PageSkeleton";
import { startingYears } from "../../utils/years";
import AddStudentForm from "./AddStudentForm";
import "./AddStudent.css";

// What the office gives to the student. The server can't show the password again.
function NewStudent({ student, note, onAddAnother }) {
  return (
    <section className="ui-card as-done" role="status">
      <Avatar name={student.name} photo={student.photo} size="large" />
      <h2>{student.name} was added</h2>
      <p className="ui-soft">
        {student.class_name
          ? `${student.class_name}, ${student.academic_year}`
          : "Not in a class yet"}
      </p>
      {note && <p className="as-note">{note}</p>}
      <dl className="ui-facts as-login">
        <div>
          <dt>Username</dt>
          <dd>{student.username}</dd>
        </div>
        <div>
          <dt>Password</dt>
          <dd>{student.password}</dd>
        </div>
      </dl>
      <p>Write the password down. It won’t be shown again.</p>
      <div className="ui-actions">
        <Link className="ui-button" to={`/students/${student.id}`}>
          Open profile
        </Link>
        <button type="button" className="ui-button is-primary" onClick={onAddAnother}>
          Add another student
        </button>
      </div>
    </section>
  );
}

function AddStudent() {
  const { user } = useOutletContext();
  const isAdmin = user?.role === "ADMIN";
  const [options, setOptions] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [created, setCreated] = useState(null);
  // Kept for the next student, since a class is often added in one go
  const [chosen, setChosen] = useState({ classId: "", yearId: "" });

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    Promise.all([api.get("/school-classes/"), api.get("/academic-years/")])
      .then(([classes, years]) => {
        if (!active) return;
        const starting = years.data.length ? startingYears(years.data) : [];
        setOptions({ classes: classes.data, years: starting });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, retryKey]);

  if (!isAdmin) return <Navigate to="/" replace />;

  // Every student goes into a class for a year, so both have to exist first
  const canAdd = options?.years.length > 0 && options.classes.length > 0;
  const showsForm = canAdd && !created && !failed;
  let content = <PageSkeleton label="Loading the form" cards={[[560, 300]]} hasTitle={false} />;
  if (failed) {
    content = (
      <div className="ui-message" role="alert">
        <h2>The form didn’t load</h2>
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
    );
  } else if (created) {
    content = (
      <NewStudent
        student={created}
        note={options.years.find(({ value }) => value === chosen.yearId)?.note}
        onAddAnother={() => setCreated(null)}
      />
    );
  } else if (showsForm) {
    content = (
      <AddStudentForm
        classes={options.classes}
        years={options.years}
        classId={chosen.classId}
        yearId={chosen.yearId || options.years[0].value}
        onCreated={(student, choices) => {
          setChosen(choices);
          setCreated(student);
          window.scrollTo(0, 0);
        }}
      />
    );
  } else if (options) {
    content = (
      <div className="ui-message">
        <h2>{options.years.length ? "No classes yet" : "No academic year yet"}</h2>
      </div>
    );
  }

  return (
    <div className="ui-page ui-enter">
      {/* The form has this title in its own bar, beside its buttons */}
      {!showsForm && (
        <header className="ui-header">
          <h1 className="ui-title">New student</h1>
        </header>
      )}
      {content}
    </div>
  );
}

export default AddStudent;
