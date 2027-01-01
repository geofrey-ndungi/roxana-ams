import { useEffect, useState } from "react";
import { Navigate, useOutletContext } from "react-router-dom";
import api from "../../api/axios";
import AccountAdded from "../students/AccountAdded";
import { sortSubjects } from "../subjects/subject";
import NewTeacherForm from "./NewTeacherForm";
import "./NewTeacher.css";

const lineOf = ({ class_teacher_of: classes }) =>
  classes.length ? `Class teacher, ${classes.join(", ")}` : "Teacher";

function Skeleton() {
  const bones = (width) =>
    [1, 2, 3, 4, 5, 6, 7].map((row) => (
      <span key={row} className="ui-bone" style={{ width, height: 12 }} />
    ));
  return (
    <div className="nt-columns" role="status" aria-label="Loading the form">
      <div className="nt-bones">{bones("70%")}</div>
      <div className="nt-bones">{bones("90%")}</div>
    </div>
  );
}

function NewTeacher() {
  const { user } = useOutletContext();
  const isAdmin = user?.role === "ADMIN";
  const [options, setOptions] = useState(null);
  const [failed, setFailed] = useState(false);
  // Goes up to load it again, also for the next teacher: this one took some classes
  const [asked, setAsked] = useState(0);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    Promise.all([
      api.get("/school-classes/"),
      api.get("/subjects/"),
      api.get("/teachers/"),
    ])
      .then(([classes, subjects, teachers]) => {
        if (!active) return;
        const names = new Map(teachers.data.map(({ id, name }) => [id, name]));
        setOptions({
          classes: classes.data.map(({ id, name, class_teacher: teacher }) => ({
            id,
            name,
            teacher: names.get(teacher),
          })),
          subjects: sortSubjects(subjects.data),
        });
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [isAdmin, asked]);

  if (!isAdmin) return <Navigate to="/" replace />;

  const load = () => {
    setFailed(false);
    setOptions(null);
    setAsked(asked + 1);
  };

  if (options && !created && !failed) {
    return (
      <NewTeacherForm
        classes={options.classes}
        subjects={options.subjects}
        onCreated={setCreated}
      />
    );
  }

  let content = <Skeleton />;
  if (failed) {
    content = (
      <div className="ui-message nt-message" role="alert">
        <h2>The form didn’t load</h2>
        <button type="button" className="ui-button is-small" onClick={load}>
          Try again
        </button>
      </div>
    );
  } else if (created) {
    content = (
      <AccountAdded
        person={created}
        line={lineOf(created)}
        profile={`/teachers/${created.id}`}
        addLabel="Add another teacher"
        onAddAnother={() => {
          setCreated(null);
          load();
        }}
      />
    );
  }

  return (
    <div className="ui-panes nt-page">
      <header className="nt-head">
        <h1>New teacher</h1>
      </header>
      {content}
    </div>
  );
}

export default NewTeacher;
