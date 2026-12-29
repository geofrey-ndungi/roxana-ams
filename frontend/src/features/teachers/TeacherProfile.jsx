import { useEffect, useState } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useOutletContext,
  useParams,
} from "react-router-dom";
import api from "../../api/axios";
import Breadcrumbs from "../../components/Breadcrumbs";
import backIcon from "../../assets/teachers/arrow-left.svg";
import userIcon from "../../assets/teachers/user.svg";
import mailIcon from "../../assets/teachers/mail.svg";
import phoneIcon from "../../assets/teachers/phone.svg";
import classIcon from "../../assets/teachers/class.svg";
import "./Teachers.css";

function ProfileSectionHeader({ title, description }) {
  return (
    <header className="teacher-section-header">
      <h2>{title}</h2>
      <p>{description}</p>
    </header>
  );
}

function TeacherProfile() {
  const { user } = useOutletContext();
  const { teacherId } = useParams();
  const navigate = useNavigate();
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

  if (loading) {
    return (
      <main className="teachers-page teacher-profile-page">
        <div className="teachers-profile-loading" role="status">
          Loading teacher profile…
        </div>
      </main>
    );
  }

  if (error || !teacher) {
    return (
      <main className="teachers-page teacher-profile-page">
        <Breadcrumbs
          items={[
            { label: "Teachers", onClick: () => navigate("/teachers") },
            { label: "Profile", current: true },
          ]}
        />
        <section className="teachers-directory">
          <div className="teachers-status" role={error ? "alert" : "status"}>
            <h2>{error ? "Couldn’t load teacher profile" : "Teacher not found"}</h2>
            <p>{error || "This teacher may no longer be active."}</p>
            {error && (
              <button
                className="teachers-primary-button"
                type="button"
                onClick={retryLoading}
              >
                Try again
              </button>
            )}
            <Link className="teacher-back-link" to="/teachers">
              <img src={backIcon} alt="" />
              Back to teachers
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const classTeacherClasses = teacher.class_teacher_classes || [];
  const teachingAssignments = teacher.teaching_assignments || [];

  return (
    <main className="teachers-page teacher-profile-page">
      <Breadcrumbs
        items={[
          { label: "Teachers", onClick: () => navigate("/teachers") },
          { label: teacher.name, current: true },
        ]}
      />

      <div className="teacher-profile-intro">
        <Link className="teacher-back-link" to="/teachers">
          <img src={backIcon} alt="" />
          Back to teachers
        </Link>
        <section className="teacher-identity">
          <span>Teacher profile</span>
          <h1>{teacher.name}</h1>
        </section>
      </div>

      <div className="teacher-profile-layout">
        <section className="teacher-profile-section teacher-personal-details">
          <ProfileSectionHeader
            title="Personal details"
            description="Basic information and contact details."
          />
          <dl className="teacher-contact-list">
            <div className="teacher-contact-row">
              <img src={userIcon} alt="" />
              <span>
                <dt>Full name</dt>
                <dd>{teacher.name}</dd>
              </span>
            </div>
            <div className="teacher-contact-row">
              <img src={mailIcon} alt="" />
              <span>
                <dt>Email</dt>
                <dd>{teacher.email || "Not provided"}</dd>
              </span>
            </div>
            <div className="teacher-contact-row">
              <img src={phoneIcon} alt="" />
              <span>
                <dt>Work phone</dt>
                <dd>{teacher.phone_number || "Not provided"}</dd>
              </span>
            </div>
          </dl>
        </section>

        <div className="teacher-assignment-column">
          <section className="teacher-profile-section">
            <ProfileSectionHeader
              title="Class-teacher assignments"
            />
            <div className="teacher-class-assignment-content">
              {classTeacherClasses.length ? (
                <div className="teacher-chip-list">
                  {classTeacherClasses.map((className) => (
                    <span className="teacher-class-tag" key={className}>
                      {className}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="teacher-no-assignments">
                  No class-teacher assignment
                </p>
              )}
            </div>
          </section>

          <section className="teacher-profile-section teacher-teaching-section">
            <ProfileSectionHeader
              title="Teaching assignments"
            />
            {teachingAssignments.length ? (
              <div className="teacher-teaching-table">
                <div className="teacher-teaching-header">
                  <span>Subject</span>
                  <span>Class</span>
                </div>
                <ul>
                  {teachingAssignments.map((assignment) => (
                    <li
                      className="teacher-teaching-row"
                      key={`${assignment.class_name}-${assignment.subject_name}`}
                    >
                      <span className="teacher-teaching-icon" aria-hidden="true">
                        <img src={classIcon} alt="" />
                      </span>
                      <span className="teacher-teaching-subject">
                        {assignment.subject_name}
                      </span>
                      <span className="teacher-teaching-class">
                        {assignment.class_name}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="teacher-no-assignments teacher-no-teaching">
                No teaching assignments are recorded yet.
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

export default TeacherProfile;
