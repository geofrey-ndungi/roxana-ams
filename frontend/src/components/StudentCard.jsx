import { Phone } from "lucide-react";
import "./StudentCard.css";

const getInitials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "?";

export function StudentAvatar({ name, photo, size = "small" }) {
  const className = `student-avatar student-avatar-${size}`;

  return photo ? (
    <img className={className} src={photo} alt="" loading="lazy" />
  ) : (
    <span className={`${className} student-avatar-fallback`} aria-hidden="true">
      {getInitials(name)}
    </span>
  );
}

function StudentCard({ student }) {
  return (
    <article className="student-card">
      <div className="student-card-heading">
        <StudentAvatar
          name={student.name}
          photo={student.photo}
          size="large"
        />
        <div className="student-card-identity">
          <h2>{student.name}</h2>
          <p>{student.admission_number || "Admission number not set"}</p>
        </div>
      </div>
      <div className="student-card-details">
        <div>
          <span>Class</span>
          <strong>{student.class_name || "Unassigned"}</strong>
        </div>
        <div>
          <span>Gender</span>
          <strong>{student.gender || "—"}</strong>
        </div>
        <div className="student-card-contact">
          <Phone size={15} aria-hidden="true" />
          <span>{student.phone_number || "No phone number"}</span>
        </div>
      </div>
    </article>
  );
}

export default StudentCard;
