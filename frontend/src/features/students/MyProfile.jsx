import { useState, useEffect } from "react";
import { Phone, Mail } from "lucide-react";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import AttendanceRing from "../../components/AttendanceRing";
import Avatar from "../../components/Avatar";
import PageSkeleton from "../../components/PageSkeleton";
import { localeFor } from "../../utils/format";
import "./MyProfile.css";

const NO_ATTENDANCE = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 };

// Turns "2012-03-05" into "5 March 2012". UTC is set so the day
// can't shift by one depending on the browser's time zone.
const formatDate = (isoDate) =>
  isoDate &&
  new Date(isoDate).toLocaleDateString(localeFor("en-GB"), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

// "Class teacher, Grade 7", "Administrator", or the class of a student
const roleLine = (profile, t) => {
  if (profile.role === "ADMIN") return t("account.administrator");
  if (profile.role === "TEACHER") {
    const classes = profile.class_teacher_of;
    return classes.length
      ? t("profile.classTeacher", { classes: classes.join(", ") })
      : t("account.teacher");
  }
  return profile.school_class
    ? [profile.school_class, profile.academic_year].filter(Boolean).join(", ")
    : t("profile.notInClass");
};

const genderOf = (gender, t) =>
  gender && t(`profile.genders.${gender.toLowerCase()}`, { defaultValue: gender });

// The office types it in, so anything but the common ones stays as it is
const relationshipOf = ({ relationship }, t) =>
  t(`profile.relationships.${relationship.toLowerCase()}`, { defaultValue: relationship });

function Teaches({ rows }) {
  const { t } = useTranslation();
  return (
    <section className="ui-card has-rows sp-half">
      <h2 className="ui-heading">{t("profile.teaches")}</h2>
      {rows.length === 0 ? (
        <p className="ui-empty">{t("profile.noClasses")}</p>
      ) : (
        <dl className="ui-facts">
          {rows.map((row) => (
            <div key={`${row.class_id}-${row.subject_id}`}>
              <dt>{row.class_name}</dt>
              <dd>{row.subject_name}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function MyProfile() {
  const { t } = useTranslation();
  const [profile, setProfile] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;

    api
      .get("/profile/me/")
      .then((response) => {
        if (active) setProfile(response.data);
      })
      .catch((err) => {
        if (active) setFailed(true);
        console.error(err);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!profile) {
    return (
      <div className="ui-page is-narrow">
        {failed ? (
          <div className="ui-message" role="alert">
            <h2>{t("profile.failed")}</h2>
          </div>
        ) : (
          <PageSkeleton label={t("profile.loading")} cards={[[300, 300], 160]} />
        )}
      </div>
    );
  }

  const counts = { ...NO_ATTENDANCE, ...profile.attendance };
  const totalRecorded = Object.values(counts).reduce((sum, n) => sum + n, 0);
  // We count Late as "attended", since the student did come to school.
  const attended = counts.PRESENT + counts.LATE;
  const guardians = profile.guardians || [];

  const isStudent = profile.role === "STUDENT";

  const details = [
    isStudent && [t("profile.admissionNumber"), profile.admission_number],
    [t("signIn.username"), profile.username],
    ...(profile.role === "TEACHER"
      ? [
          [t("profile.email"), profile.email],
          [t("profile.phone"), profile.phone_number],
        ]
      : []),
    [t("profile.gender"), genderOf(profile.gender, t)],
    [t("profile.dateOfBirth"), formatDate(profile.date_of_birth)],
    [t("profile.residence"), profile.residence],
  ].filter(Boolean);

  return (
    <div className="ui-page is-narrow ui-enter">
      <header className="ui-header ui-identity">
        <Avatar name={profile.full_name} photo={profile.photo} size="huge" />
        <div>
          <h1 className="ui-title">{profile.full_name}</h1>
          <p className="ui-sub">{roleLine(profile, t)}</p>
        </div>
      </header>

      <div className="ui-stack">
        <div className="ui-row">
          <section className="ui-card has-rows sp-half">
            <h2 className="ui-heading">{t("profile.details")}</h2>
            <dl className="ui-facts">
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value || <span className="sp-missing">{t("profile.notGiven")}</span>}</dd>
                </div>
              ))}
            </dl>
          </section>

          {profile.role === "TEACHER" && <Teaches rows={profile.teaches} />}

          {isStudent && (
            <section className="ui-card sp-half sp-attendance">
              <h2 className="ui-heading">
                {t("nav.attendance")}
                {totalRecorded > 0 && <span>{t("common.day", { count: totalRecorded })}</span>}
              </h2>
              {totalRecorded === 0 ? (
                <p className="ui-empty">{t("profile.noAttendance")}</p>
              ) : (
                <AttendanceRing
                  counts={counts}
                  total={totalRecorded}
                  value={`${Math.round((attended / totalRecorded) * 100)}%`}
                  caption={t("attendance.inSchool")}
                />
              )}
            </section>
          )}
        </div>

        {isStudent && (
          <section className="ui-card has-rows">
            <h2 className="ui-heading">{t("profile.guardians")}</h2>
            {guardians.length === 0 ? (
              <p className="ui-empty">{t("profile.noGuardians")}</p>
            ) : (
              <ul className="ui-list">
                {guardians.map((guardian, index) => (
                  <li key={index}>
                    <Avatar name={guardian.name} />
                    <div className="ui-list-line sp-guardian">
                      <p>
                        <b>{guardian.name}</b>
                        <span className="ui-soft">
                          {[relationshipOf(guardian, t), guardian.phone_number, guardian.email]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      </p>
                      <span className="sp-contact">
                        {guardian.phone_number && (
                          <a
                            className="ui-icon-button"
                            href={`tel:${guardian.phone_number}`}
                            aria-label={t("profile.call", { name: guardian.name })}
                          >
                            <Phone size={18} aria-hidden="true" />
                          </a>
                        )}
                        {guardian.email && (
                          <a
                            className="ui-icon-button"
                            href={`mailto:${guardian.email}`}
                            aria-label={t("profile.emailTo", { name: guardian.name })}
                          >
                            <Mail size={18} aria-hidden="true" />
                          </a>
                        )}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

export default MyProfile;
