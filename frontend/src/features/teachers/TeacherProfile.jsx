import { useEffect, useState } from "react";
import { Navigate, useOutletContext, useParams } from "react-router-dom";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import Breadcrumbs from "../../components/Breadcrumbs";
import PageSkeleton from "../../components/PageSkeleton";
import "./Teachers.css";

// One line per class, with every subject taught there.
const groupByClass = (assignments) => {
  const groups = new Map();
  assignments.forEach(({ class_name, subject_name }) => {
    groups.set(class_name, [...(groups.get(class_name) || []), subject_name]);
  });
  return [...groups].sort(([a], [b]) =>
    a.localeCompare(b, undefined, { numeric: true }),
  );
};

function TeacherProfile() {
  const { user } = useOutletContext();
  const { teacherId } = useParams();
  const isAdmin = user?.role === "ADMIN";
  const [teacher, setTeacher] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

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

  const breadcrumbs = (
    <Breadcrumbs
      items={[
        { label: "Teachers", to: "/teachers" },
        { label: teacher?.name || "Teacher", current: true },
      ]}
    />
  );

  if (loading || error || !teacher) {
    return (
      <div className="ui-page is-narrow">
        {breadcrumbs}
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
    <div className="ui-page is-narrow ui-enter">
      {breadcrumbs}
      <header className="ui-header ui-identity">
        <Avatar name={teacher.name} photo={teacher.photo} size="huge" />
        <div>
          <h1 className="ui-title">{teacher.name}</h1>
          <p className="ui-sub">
            {ownClasses.length ? `Class teacher, ${ownClasses.join(", ")}` : "Teacher"}
          </p>
        </div>
      </header>

      <div className="ui-row tp-columns">
        <section className="ui-card has-rows tp-contact">
          <h2 className="ui-heading">Contact</h2>
          <dl className="ui-facts">
            {[
              ["Phone", teacher.phone_number, "tel:"],
              ["Email", teacher.email, "mailto:"],
            ].map(([label, value, scheme]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {value ? (
                    <a className="ui-link" href={`${scheme}${value}`}>
                      {value}
                    </a>
                  ) : (
                    <span className="tp-missing">Not given</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="ui-card has-rows tp-lessons">
          <h2 className="ui-heading">Teaches</h2>
          {teaching.length === 0 ? (
            <p className="ui-empty">No subjects yet.</p>
          ) : (
            <dl className="ui-facts">
              {teaching.map(([className, subjects]) => (
                <div key={className}>
                  <dt>{className}</dt>
                  <dd>{subjects.join(", ")}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>
    </div>
  );
}

export default TeacherProfile;
