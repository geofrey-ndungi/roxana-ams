import { useEffect, useState } from "react";
import { ChevronLeft, SquarePen } from "lucide-react";
import { Link, Navigate, useOutletContext, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import ContactRow from "../../components/ContactRow";
import LoadProblem from "../../components/LoadProblem";
import PageSkeleton from "../../components/PageSkeleton";
import ResetPassword from "../../components/ResetPassword";
import { retryPause } from "../../utils/retry";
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

function TeacherProfile() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const { teacherId } = useParams();
  const isAdmin = user?.role === "ADMIN";
  // Kept with its id, so another teacher's facts never show while one loads
  const [loaded, setLoaded] = useState({ id: null, teacher: null, problem: "" });
  const [retryKey, setRetryKey] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    const pause = retryPause(retryKey);

    api
      .get(`/teachers/${teacherId}/`)
      .then(({ data }) => {
        if (!active) return;
        setLoaded({ id: teacherId, teacher: data, problem: "" });
        setRetrying(false);
      })
      .catch(async (requestError) => {
        await pause;
        if (!active) return;
        setLoaded({
          id: teacherId,
          teacher: null,
          problem: requestError.response?.status === 404 ? "missing" : "offline",
        });
        setRetrying(false);
      });

    return () => {
      active = false;
    };
  }, [isAdmin, retryKey, teacherId]);

  if (!isAdmin) return <Navigate to="/" replace />;

  const { teacher, problem } = loaded.id === teacherId ? loaded : {};

  const backLink = (
    <Link className="ui-link ui-back" to="/teachers">
      <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
      {t("nav.teachers")}
    </Link>
  );

  if (!teacher) {
    return (
      <div className={`ui-page is-compact ${problem ? "is-message" : ""}`}>
        {backLink}
        {problem ? (
          <LoadProblem
            problem={problem}
            name="teacher"
            listPath="/teachers"
            retrying={retrying}
            onRetry={() => {
              setRetrying(true);
              setRetryKey((current) => current + 1);
            }}
          />
        ) : (
          <PageSkeleton label={t("teachers.loadingOne")} cards={[[240, 320]]} />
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
            {ownClasses.length
              ? t("profile.classTeacher", { classes: ownClasses.join(", ") })
              : t("common.teacher")}
          </p>
        </div>
        <div className="ui-identity-actions">
          <ResetPassword userId={teacher.id} name={teacher.name} />
          <button
            type="button"
            className="ui-button is-white is-small"
            onClick={() => setEditing(true)}
          >
            <SquarePen size={17} strokeWidth={1.8} aria-hidden="true" />
            {t("teachers.edit")}
          </button>
        </div>
      </header>

      <div className="ui-row tp-columns">
        <section className="ui-card has-rows tp-contact">
          <h2 className="ui-heading">{t("teachers.contact")}</h2>
          <ul className="contact-rows">
            <ContactRow way="phone" value={teacher.phone_number} />
            <ContactRow way="email" value={teacher.email} />
          </ul>
        </section>

        <section className="ui-card has-rows tp-lessons">
          <h2 className="ui-heading">{t("profile.teaches")}</h2>
          {teaching.length === 0 ? (
            <p className="ui-empty">{t("teachers.noSubjects")}</p>
          ) : (
            <ul className="tp-list">
              {teaching.map((schoolClass) => (
                <li key={schoolClass.id} className="tp-class">
                  <Link className="ui-link" to={`/classes/${schoolClass.id}`}>
                    {schoolClass.name}
                  </Link>
                  <ul
                    className="tp-subjects"
                    aria-label={t("teachers.subjectsIn", { name: schoolClass.name })}
                  >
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
            setLoaded({ id: teacherId, teacher: saved, problem: "" });
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

export default TeacherProfile;
