import { useEffect, useState } from "react";
import { ChevronLeft, Mail, Phone } from "lucide-react";
import { Link, Navigate, useOutletContext, useParams } from "react-router-dom";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import PageSkeleton from "../../components/PageSkeleton";
import { subjectColor } from "../timetable/timetable";
import EditTeacherDialog from "./EditTeacherDialog";
import "./Teachers.css";

// One line per class, with every subject taught there.
const groupByClass = (assignments) => {
  const groups = new Map();
  assignments.forEach(({ class_id, class_name, subject_id, subject_name }) => {
    if (!groups.has(class_id)) {
      groups.set(class_id, { id: class_id, name: class_name, subjects: [] });
    }
    groups.get(class_id).subjects.push({ id: subject_id, name: subject_name });
  });
  return [...groups.values()].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
};

// A way to reach the teacher. Without a value there is nothing to open.
function ContactRow({ label, value, scheme, Icon }) {
  const Row = value ? "a" : "div";
  return (
    <li>
      <Row className="tp-way" href={value ? `${scheme}${value}` : undefined}>
        <Icon strokeWidth={1.8} aria-hidden="true" />
        <div>
          <span>{label}</span>
          <strong>{value || "Not given"}</strong>
        </div>
      </Row>
    </li>
  );
}

function TeacherProfile() {
  const { user } = useOutletContext();
  const { teacherId } = useParams();
  const isAdmin = user?.role === "ADMIN";
  const [teacher, setTeacher] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;

    api
      .get(`/teachers/${teacherId}/`)
      .then(({ data }) => {
        if (active) setTeacher(data);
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
  }, [isAdmin, retryKey, teacherId]);

  const retryLoading = () => {
    setError("");
    setLoading(true);
    setRetryKey((current) => current + 1);
  };

  if (!isAdmin) return <Navigate to="/" replace />;

  const backLink = (
    <Link className="ui-link ui-back" to="/teachers">
      <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
      Teachers
    </Link>
  );

  if (loading || error || !teacher) {
    return (
      <div className="ui-page is-compact">
        {backLink}
        {loading ? (
          <PageSkeleton label="Loading teacher" cards={[[240, 320]]} />
        ) : (
          <div className="ui-message" role="alert">
            <h2>This teacher didn’t load</h2>
            <p>{error}</p>
            <button type="button" className="ui-button" onClick={retryLoading}>
              Try again
            </button>
          </div>
        )}
      </div>
    );
  }

  const ownClasses = teacher.class_teacher_classes || [];
  const teaching = groupByClass(teacher.teaching_assignments || []);

  return (
    <div className="ui-page is-compact ui-enter">
      {backLink}
      <header className="ui-header ui-identity tp-head">
        <Avatar name={teacher.name} photo={teacher.photo} size="huge" />
        <div>
          <h1 className="ui-title">{teacher.name}</h1>
          <p className="ui-sub">
            {ownClasses.length ? `Class teacher, ${ownClasses.join(", ")}` : "Teacher"}
          </p>
        </div>
        <button type="button" className="ui-button" onClick={() => setEditing(true)}>
          Edit
        </button>
      </header>

      <div className="ui-row tp-columns">
        <section className="ui-card has-rows tp-contact">
          <h2 className="ui-heading">Contact</h2>
          <ul className="tp-list">
            <ContactRow
              label="Phone"
              value={teacher.phone_number}
              scheme="tel:"
              Icon={Phone}
            />
            <ContactRow
              label="Email"
              value={teacher.email}
              scheme="mailto:"
              Icon={Mail}
            />
          </ul>
        </section>

        <section className="ui-card has-rows tp-lessons">
          <h2 className="ui-heading">Teaches</h2>
          {teaching.length === 0 ? (
            <p className="ui-empty">No subjects yet.</p>
          ) : (
            <ul className="tp-list">
              {teaching.map((schoolClass) => (
                <li key={schoolClass.id} className="tp-class">
                  <Link className="ui-link" to={`/classes/${schoolClass.id}`}>
                    {schoolClass.name}
                  </Link>
                  <ul className="tp-subjects" aria-label={`Subjects in ${schoolClass.name}`}>
                    {schoolClass.subjects.map((subject) => (
                      <li
                        key={subject.id}
                        style={{ "--subject": subjectColor(subject.id) }}
                      >
                        {subject.name}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {editing && (
        <EditTeacherDialog
          teacher={teacher}
          onSaved={(saved) => {
            setTeacher(saved);
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

export default TeacherProfile;
