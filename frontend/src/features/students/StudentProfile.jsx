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
import { formatDate } from "../../utils/format";
import { genderWord, relationshipWord } from "../../utils/person";
import { retryPause } from "../../utils/retry";
import { shortTitle } from "../exams/results/examHelpers";
import EditStudentDialog from "./EditStudentDialog";
import TranscriptCard from "./TranscriptCard";
import "./StudentProfile.css";

const EXAMS_SHOWN = 5;

const STATUSES = [
  { key: "PRESENT", label: "attendance.PRESENT", tone: "is-present" },
  { key: "ABSENT", label: "attendance.ABSENT", tone: "is-absent" },
  { key: "LATE", label: "attendance.LATE", tone: "is-late" },
  { key: "EXCUSED", label: "attendance.EXCUSED", tone: "is-excused" },
];

const examLink = (exam) =>
  `/examinations/analytics?exam=${exam.id}&student=${exam.enrollment}`;

function Attendance({ counts }) {
  const { t } = useTranslation();
  const total = STATUSES.reduce((sum, { key }) => sum + counts[key], 0);
  // Late counts as here, since the student did come to school.
  const here = counts.PRESENT + counts.LATE;

  return (
    <section className="ui-card has-rows">
      <h2 className="ui-heading st-heading">
        {t("nav.attendance")}
        {total > 0 && <span>{t("common.day", { count: total })}</span>}
      </h2>
      {total === 0 ? (
        <p className="ui-empty">{t("profile.noAttendance")}</p>
      ) : (
        <>
          <p className="st-rate">{Math.round((here / total) * 100)}%</p>
          <div className="st-bar" aria-hidden="true">
            {STATUSES.filter(({ key }) => counts[key] > 0).map(({ key, tone }) => (
              <span key={key} className={tone} style={{ flexGrow: counts[key] }} />
            ))}
          </div>
          <dl className="st-counts">
            {STATUSES.map(({ key, label, tone }) => (
              <div key={key}>
                <dt>{t(label)}</dt>
                <dd className={counts[key] > 0 ? tone : undefined}>{counts[key]}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}

function ExamResults({ exams }) {
  const { t } = useTranslation();
  return (
    <section className="ui-card has-rows st-last">
      <h2 className="ui-heading st-heading">
        {t("students.examResults")}
        {exams.length > 0 && (
          <Link className="ui-link" to={examLink(exams[0])}>
            {t("common.seeAll")}
          </Link>
        )}
      </h2>
      {exams.length === 0 ? (
        <p className="ui-empty">{t("students.noResultsReleased")}</p>
      ) : (
        <table className="ui-table has-links st-exams">
          <thead>
            <tr>
              <th scope="col">{t("exams.exam")}</th>
              <th scope="col">{t("attendance.term")}</th>
              <th scope="col">{t("exams.mean")}</th>
              <th scope="col">{t("exams.level")}</th>
            </tr>
          </thead>
          <tbody>
            {exams.slice(0, EXAMS_SHOWN).map((exam) => (
              <tr key={exam.id}>
                <th scope="row">
                  <Link className="ui-open" to={examLink(exam)}>
                    {shortTitle({ title: exam.title, term: exam.term_label })}
                  </Link>
                </th>
                <td>{exam.term_label}</td>
                <td>
                  <b>{exam.mean.toFixed(1)}</b>
                </td>
                <td>
                  <b>{exam.level || "–"}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function StudentProfile() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const { studentId } = useParams();
  const isAdmin = user?.role === "ADMIN";
  // Kept with its id, so another student's facts never show while one loads
  const [loaded, setLoaded] = useState({ id: null, student: null, problem: "" });
  const [retryKey, setRetryKey] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    const pause = retryPause(retryKey);

    api
      .get(`/students/${studentId}/profile/`)
      .then(({ data }) => {
        if (!active) return;
        setLoaded({ id: studentId, student: data, problem: "" });
        setRetrying(false);
      })
      .catch(async (requestError) => {
        await pause;
        if (!active) return;
        setLoaded({
          id: studentId,
          student: null,
          problem: requestError.response?.status === 404 ? "missing" : "offline",
        });
        setRetrying(false);
      });

    return () => {
      active = false;
    };
  }, [isAdmin, retryKey, studentId]);

  if (!isAdmin) return <Navigate to="/" replace />;

  const { student, problem } = loaded.id === studentId ? loaded : {};

  const backLink = (
    <Link className="ui-link ui-back" to="/students">
      <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
      {t("nav.students")}
    </Link>
  );

  if (!student) {
    return (
      <div className={`ui-page is-compact ${problem ? "is-message" : ""}`}>
        {backLink}
        {problem && (
          <LoadProblem
            problem={problem}
            name="student"
            listPath="/students"
            retrying={retrying}
            onRetry={() => {
              setRetrying(true);
              setRetryKey((current) => current + 1);
            }}
          />
        )}
        {!problem && (
          <PageSkeleton
            label={t("analytics.loadingStudent")}
            cards={[
              [300, 230],
              [250, 320],
            ]}
          />
        )}
      </div>
    );
  }

  const birth = student.date_of_birth;
  const details = [
    [t("profile.admissionNumber"), student.admission_number],
    [t("signIn.username"), student.username],
    [t("profile.gender"), genderWord(student.gender)],
    [t("profile.dateOfBirth"), birth && `${formatDate(birth)} ${birth.slice(0, 4)}`],
    [t("profile.residence"), student.residence],
    // Most students have no phone of their own
    ...(student.phone_number ? [[t("profile.phone"), student.phone_number]] : []),
  ];

  return (
    <div className="ui-page is-compact ui-enter">
      {backLink}
      <header className="ui-header ui-identity st-head">
        <Avatar name={student.full_name} photo={student.photo} size="huge" />
        <div>
          <h1 className="ui-title">{student.full_name}</h1>
          <p className="ui-sub">
            {student.school_class ? (
              <>
                <Link className="ui-link" to={`/classes/${student.school_class_id}`}>
                  {student.school_class}
                </Link>
                {!student.is_current_class &&
                  ` ${t("students.inYear", { year: student.academic_year })}`}
              </>
            ) : (
              t("students.notInClass")
            )}
          </p>
        </div>
        <div className="ui-identity-actions">
          <ResetPassword userId={student.id} name={student.full_name} />
          <button
            type="button"
            className="ui-button is-white is-small"
            onClick={() => setEditing(true)}
          >
            <SquarePen size={17} strokeWidth={1.8} aria-hidden="true" />
            {t("students.edit")}
          </button>
        </div>
      </header>

      <div className="ui-row">
        <div className="st-column">
          <section className="ui-card has-rows">
            <h2 className="ui-heading">{t("profile.details")}</h2>
            <dl className="ui-facts">
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value || <span className="st-missing">{t("profile.notGiven")}</span>}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="ui-card has-rows st-last">
            <h2 className="ui-heading">
              {student.guardians.length > 1
                ? t("profile.guardians")
                : t("profile.relationships.guardian")}
            </h2>
            {student.guardians.length === 0 && (
              <p className="ui-empty">{t("students.noGuardian")}</p>
            )}
            {student.guardians.map((guardian, index) => (
              <div className="st-guardian" key={index}>
                <div className="st-guardian-name">
                  <Avatar name={guardian.name} />
                  <div>
                    <strong>{guardian.name}</strong>
                    <span>{relationshipWord(guardian.relationship)}</span>
                  </div>
                </div>
                <ul className="contact-rows">
                  <ContactRow way="phone" value={guardian.phone_number} />
                  <ContactRow way="email" value={guardian.email} />
                </ul>
              </div>
            ))}
          </section>
        </div>

        <div className="st-column is-wide">
          <Attendance counts={student.attendance} />
          <ExamResults exams={student.exams} />
          <TranscriptCard
            student={student}
            onChange={(transcript) =>
              setLoaded((current) =>
                current.id === studentId && current.student
                  ? { ...current, student: { ...current.student, transcript } }
                  : current,
              )
            }
          />
        </div>
      </div>

      {editing && (
        <EditStudentDialog
          student={student}
          onSaved={(saved) => {
            setLoaded({ id: studentId, student: saved, problem: "" });
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

export default StudentProfile;
