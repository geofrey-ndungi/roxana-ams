import { useState, useEffect } from "react";
import { Phone, Mail } from "lucide-react";
import api from "../../api/axios";
import AttendanceRing from "../../components/AttendanceRing";
import Avatar from "../../components/Avatar";
import PageSkeleton from "../../components/PageSkeleton";
import { plural } from "../../utils/format";
import "./MyProfile.css";

const NO_ATTENDANCE = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 };

// Turns "2012-03-05" into "5 March 2012". UTC is set so the day
// can't shift by one depending on the browser's time zone.
const formatDate = (isoDate) =>
  isoDate &&
  new Date(isoDate).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

// "Class teacher, Grade 7", "Administrator", or the class of a student
const roleLine = (profile) => {
  if (profile.role === "ADMIN") return "Administrator";
  if (profile.role === "TEACHER") {
    const classes = profile.class_teacher_of;
    return classes.length ? `Class teacher, ${classes.join(", ")}` : "Teacher";
  }
  return profile.school_class
    ? [profile.school_class, profile.academic_year].filter(Boolean).join(", ")
    : "Not in a class yet";
};

function Teaches({ rows }) {
  return (
    <section className="ui-card has-rows sp-half">
      <h2 className="ui-heading">Teaches</h2>
      {rows.length === 0 ? (
        <p className="ui-empty">No classes yet.</p>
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
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    api
      .get("/profile/me/")
      .then((response) => {
        if (active) setProfile(response.data);
      })
      .catch((err) => {
        if (active) setError("Your profile didn’t load");
        console.error(err);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!profile) {
    return (
      <div className="ui-page is-narrow">
        {error ? (
          <div className="ui-message" role="alert">
            <h2>{error}</h2>
          </div>
        ) : (
          <PageSkeleton label="Loading profile" cards={[[300, 300], 160]} />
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
    isStudent && ["Admission number", profile.admission_number],
    ["Username", profile.username],
    ...(profile.role === "TEACHER"
      ? [
          ["Email", profile.email],
          ["Phone", profile.phone_number],
        ]
      : []),
    ["Gender", profile.gender],
    ["Date of birth", formatDate(profile.date_of_birth)],
    ["Residence", profile.residence],
  ].filter(Boolean);

  return (
    <div className="ui-page is-narrow ui-enter">
      <header className="ui-header ui-identity">
        <Avatar name={profile.full_name} photo={profile.photo} size="huge" />
        <div>
          <h1 className="ui-title">{profile.full_name}</h1>
          <p className="ui-sub">{roleLine(profile)}</p>
        </div>
      </header>

      <div className="ui-stack">
        <div className="ui-row">
          <section className="ui-card has-rows sp-half">
            <h2 className="ui-heading">Details</h2>
            <dl className="ui-facts">
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value || <span className="sp-missing">Not given</span>}</dd>
                </div>
              ))}
            </dl>
          </section>

          {profile.role === "TEACHER" && <Teaches rows={profile.teaches} />}

          {isStudent && (
            <section className="ui-card sp-half sp-attendance">
              <h2 className="ui-heading">
                Attendance
                {totalRecorded > 0 && <span>{plural(totalRecorded, "day")}</span>}
              </h2>
              {totalRecorded === 0 ? (
                <p className="ui-empty">No attendance recorded yet.</p>
              ) : (
                <AttendanceRing
                  counts={counts}
                  total={totalRecorded}
                  value={`${Math.round((attended / totalRecorded) * 100)}%`}
                  caption="in school"
                />
              )}
            </section>
          )}
        </div>

        {isStudent && (
          <section className="ui-card has-rows">
            <h2 className="ui-heading">Guardians</h2>
            {guardians.length === 0 ? (
              <p className="ui-empty">No guardians added yet.</p>
            ) : (
              <ul className="ui-list">
                {guardians.map((guardian, index) => (
                  <li key={index}>
                    <Avatar name={guardian.name} />
                    <div className="ui-list-line sp-guardian">
                      <p>
                        <b>{guardian.name}</b>
                        <span className="ui-soft">
                          {[guardian.relationship, guardian.phone_number, guardian.email]
                            .filter(Boolean)
                            .join(", ")}
                        </span>
                      </p>
                      <span className="sp-contact">
                        {guardian.phone_number && (
                          <a
                            className="ui-icon-button"
                            href={`tel:${guardian.phone_number}`}
                            aria-label={`Call ${guardian.name}`}
                          >
                            <Phone size={18} aria-hidden="true" />
                          </a>
                        )}
                        {guardian.email && (
                          <a
                            className="ui-icon-button"
                            href={`mailto:${guardian.email}`}
                            aria-label={`Email ${guardian.name}`}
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
