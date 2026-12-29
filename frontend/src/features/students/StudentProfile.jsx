import { useState, useEffect } from "react";
import { Phone, Mail } from "lucide-react";
import { Navigate, useOutletContext, useParams } from "react-router-dom";
import api from "../../api/axios";
import AttendanceRing from "../../components/AttendanceRing";
import Avatar from "../../components/Avatar";
import Breadcrumbs from "../../components/Breadcrumbs";
import PageSkeleton from "../../components/PageSkeleton";
import { plural } from "../../utils/format";
import "./StudentProfile.css";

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

function StudentProfile() {
  const { studentId } = useParams();
  const { user } = useOutletContext();
  const [profileResult, setProfileResult] = useState({
    key: null,
    profile: null,
    error: "",
  });
  const profileKey = studentId || "self";
  const isCurrent = profileResult.key === profileKey;
  const profile = isCurrent ? profileResult.profile : null;
  const error = isCurrent ? profileResult.error : "";

  useEffect(() => {
    if (studentId && user?.role !== "ADMIN") return undefined;

    let active = true;

    const loadProfile = async () => {
      try {
        const endpoint = studentId
          ? `/students/${studentId}/profile/`
          : "/profile/me/";
        const response = await api.get(endpoint);
        if (active) {
          setProfileResult({ key: profileKey, profile: response.data, error: "" });
        }
      } catch (err) {
        if (active) {
          setProfileResult({
            key: profileKey,
            profile: null,
            error: studentId
              ? "This student’s profile didn’t load"
              : "Your profile didn’t load",
          });
          console.error(err);
        }
      }
    };

    loadProfile();
    return () => {
      active = false;
    };
  }, [studentId, user?.role, profileKey]);

  if (studentId && user?.role !== "ADMIN") {
    return <Navigate to="/" replace />;
  }

  const breadcrumbs = studentId && (
    <Breadcrumbs
      items={[
        { label: "Students", to: "/students" },
        { label: profile?.full_name || "Student", current: true },
      ]}
    />
  );

  if (!profile) {
    return (
      <div className="ui-page is-narrow">
        {breadcrumbs}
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

  const details = [
    ["Admission number", profile.admission_number],
    ["Username", profile.username],
    ["Gender", profile.gender],
    ["Date of birth", formatDate(profile.date_of_birth)],
    ["Residence", profile.residence],
  ];

  return (
    <div className="ui-page is-narrow ui-enter">
      {breadcrumbs}
      <header className="ui-header ui-identity">
        <Avatar name={profile.full_name} photo={profile.photo} size="huge" />
        <div>
          <h1 className="ui-title">{profile.full_name}</h1>
          <p className="ui-sub">
            {profile.school_class
              ? [profile.school_class, profile.academic_year].filter(Boolean).join(", ")
              : "Not in a class yet"}
          </p>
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
        </div>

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
      </div>
    </div>
  );
}

export default StudentProfile;
